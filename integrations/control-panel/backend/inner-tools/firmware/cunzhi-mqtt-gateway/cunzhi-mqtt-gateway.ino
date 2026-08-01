// CUNZHI01 BLE ↔ MQTT 网关固件
// 适用硬件：ESP32 系列（ESP32, ESP32-S3, ESP32-C3）
// 功能：扫描并连接 CUNZHI01 BLE 设备，将传感器数据通过 MQTT 上报，
//       接收 MQTT 命令并写入 BLE 特征值。
//
// 接线：不需要外部电路，ESP32 内置 BLE + WiFi
//
// 使用前配置：
//   1. 复制 cunzhi-mqtt-gateway/config.h.example 为 config.h
//   2. 修改 WiFi SSID/密码、MQTT Broker IP
//   3. 用 Arduino IDE 或 PlatformIO 编译上传

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEClient.h>
#include <BLEAdvertisedDevice.h>
#include <ArduinoJson.h>

// ===== 用户配置（从 config.h 覆盖） =====
#define WIFI_SSID "your-ssid"
#define WIFI_PASS "your-password"
#define MQTT_BROKER "192.168.1.100"
#define MQTT_PORT 1883
#define SCAN_TIMEOUT_SECONDS 8
#define REPORT_INTERVAL_MS 5000

// ===== BLE 协议常量（CUNZHI01） =====
static const char* SERVICE_UUID = "000000ff-0000-1000-8000-00805f9b34fb";
static const char* MODE_UUID = "0000ff02-0000-1000-8000-00805f9b34fb";
static const char* DEVICE_ID_UUID = "0000ff10-0000-1000-8000-00805f9b34fb";
static const char* REPORT_DELAY_UUID = "0000ff1a-0000-1000-8000-00805f9b34fb";

// 可读写的 BLE 属性特征值 UUID（按名称索引）
static const char* PROP_UUIDS[] = {
  "0000ff11-0000-1000-8000-00805f9b34fb", // sleep_time
  "0000ff12-0000-1000-8000-00805f9b34fb", // battery
  "0000ff13-0000-1000-8000-00805f9b34fb", // power
  "0000ff14-0000-1000-8000-00805f9b34fb", // voltage
  "0000ff15-0000-1000-8000-00805f9b34fb", // shock
  "0000ff16-0000-1000-8000-00805f9b34fb", // delay
  "0000ff17-0000-1000-8000-00805f9b34fb", // safe
  "0000ff18-0000-1000-8000-00805f9b34fb", // pressure
  "0000ff19-0000-1000-8000-00805f9b34fb", // pressure1
  "0000ff1a-0000-1000-8000-00805f9b34fb", // report_delay_ms
  "0000ff1b-0000-1000-8000-00805f9b34fb", // game_mode
  "0000ff1c-0000-1000-8000-00805f9b34fb", // game_duration
  "0000ff1d-0000-1000-8000-00805f9b34fb", // game_fly_dur
  "0000ff1e-0000-1000-8000-00805f9b34fb", // game_e_vol
  "0000ff1f-0000-1000-8000-00805f9b34fb", // game_e_dur
  "0000ff20-0000-1000-8000-00805f9b34fb", // game_p1_thresh
  "0000ff21-0000-1000-8000-00805f9b34fb", // game_p2_thresh
  "0000ff22-0000-1000-8000-00805f9b34fb", // game_m_dur
  "0000ff23-0000-1000-8000-00805f9b34fb", // game_m_power
  "0000ff24-0000-1000-8000-00805f9b34fb", // game_m_step
  "0000ff25-0000-1000-8000-00805f9b34fb", // game_cooldown
  "0000ff26-0000-1000-8000-00805f9b34fb", // game_kegel_t
};
static const char* PROP_NAMES[] = {
  "sleep_time", "battery", "power", "voltage", "shock", "delay", "safe",
  "pressure", "pressure1", "report_delay_ms", "game_mode", "game_duration",
  "game_fly_dur", "game_e_vol", "game_e_dur", "game_p1_thresh", "game_p2_thresh",
  "game_m_dur", "game_m_power", "game_m_step", "game_cooldown", "game_kegel_t",
};
static const int PROP_COUNT = sizeof(PROP_UUIDS) / sizeof(PROP_UUIDS[0]);

// ===== 全局状态 =====
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
BLEClient* bleClient = nullptr;
BLERemoteService* bleService = nullptr;
String deviceId = "";
unsigned long lastReportMs = 0;
unsigned long lastReconnectAttemptMs = 0;
bool bleConnected = false;

// ===== 回调：发现 BLE 设备 =====
class AdvertisedDeviceCallbacks : public BLEAdvertisedDeviceCallbacks {
public:
  AdvertisedDeviceCallbacks(bool* found) : foundFlag(found) {}
  void onResult(BLEAdvertisedDevice advertisedDevice) override {
    String name = advertisedDevice.getName();
    name.toUpperCase();
    if (name.indexOf("CUNZHI") >= 0 || name.indexOf("BLUFI") >= 0) {
      if (advertisedDevice.haveServiceUUID() &&
          advertisedDevice.getServiceUUID().toString().equalsIgnoreCase(SERVICE_UUID)) {
        deviceAddress = new BLEAddress(advertisedDevice.getAddress());
        *foundFlag = true;
        advertisedDevice.getScan()->stop();
      }
    }
  }
  BLEAddress* deviceAddress = nullptr;
private:
  bool* foundFlag;
};

// ===== BLE 扫描与连接 =====
bool scanAndConnect() {
  BLEScan* scanner = BLEDevice::getScan();
  scanner->setActiveScan(true);
  scanner->setInterval(100);
  scanner->setWindow(99);

  bool found = false;
  auto* callbacks = new AdvertisedDeviceCallbacks(&found);
  scanner->setAdvertisedDeviceCallbacks(callbacks, false);

  Serial.println("[BLE] 开始扫描 CUNZHI01 设备...");
  BLEScanResults results = scanner->start(SCAN_TIMEOUT_SECONDS, false);

  if (!found || !callbacks->deviceAddress) {
    Serial.println("[BLE] 未找到 CUNZHI01 设备");
    delete callbacks;
    return false;
  }

  BLEAddress address(*callbacks->deviceAddress);
  delete callbacks;

  Serial.printf("[BLE] 正在连接 %s ...\n", address.toString().c_str());
  bleClient = BLEDevice::createClient();
  bleClient->setClientCallbacks(new BLEClientCallbacks());
  if (!bleClient->connect(address)) {
    Serial.println("[BLE] 连接失败");
    bleClient = nullptr;
    return false;
  }

  bleService = bleClient->getService(SERVICE_UUID);
  if (!bleService) {
    Serial.println("[BLE] 未找到服务 UUID");
    bleClient->disconnect();
    bleClient = nullptr;
    return false;
  }

  // 读取设备 ID
  BLERemoteCharacteristic* idChar = bleService->getCharacteristic(DEVICE_ID_UUID);
  if (idChar) {
    String raw = idChar->readValue();
    deviceId = raw;
    deviceId.trim();
    Serial.printf("[BLE] 设备 ID: %s\n", deviceId.c_str());
  }

  // 启用 BLE 模式（写 0x01 到 MODE_UUID）
  BLERemoteCharacteristic* modeChar = bleService->getCharacteristic(MODE_UUID);
  if (modeChar) {
    uint8_t mode = 1;
    modeChar->writeValue(&mode, 1, true);
    Serial.println("[BLE] BLE 模式已启用");
  }

  bleConnected = true;
  Serial.printf("[BLE] CUNZHI01 已连接 (%s)\n", deviceId.c_str());
  return true;
}

// ===== BLE 读取所有特征值 =====
JsonDocument readAllCharacteristics() {
  JsonDocument doc;
  if (!bleService) return doc;

  for (int i = 0; i < PROP_COUNT; i++) {
    BLERemoteCharacteristic* chr = bleService->getCharacteristic(PROP_UUIDS[i]);
    if (!chr) continue;
    String value = chr->readValue();
    if (value.length() == 0) continue;
    // 转十六进制
    String hex;
    for (size_t j = 0; j < value.length(); j++) {
      char buf[3];
      snprintf(buf, sizeof(buf), "%02x", (uint8_t)value[j]);
      hex += buf;
    }
    doc[PROP_NAMES[i]] = hex;
  }
  return doc;
}

// ===== BLE 写入 u32 属性 =====
bool writeProperty(const char* name, uint32_t value) {
  if (!bleService) return false;

  // 查找属性 UUID
  const char* targetUuid = nullptr;
  for (int i = 0; i < PROP_COUNT; i++) {
    if (strcmp(PROP_NAMES[i], name) == 0) {
      targetUuid = PROP_UUIDS[i];
      break;
    }
  }
  if (!targetUuid) {
    Serial.printf("[BLE] 未知属性: %s\n", name);
    return false;
  }

  BLERemoteCharacteristic* chr = bleService->getCharacteristic(targetUuid);
  if (!chr) {
    Serial.printf("[BLE] 特征值未找到: %s\n", targetUuid);
    return false;
  }

  uint8_t data[4];
  data[0] = value & 0xFF;
  data[1] = (value >> 8) & 0xFF;
  data[2] = (value >> 16) & 0xFF;
  data[3] = (value >> 24) & 0xFF;
  chr->writeValue(data, 4, true);
  Serial.printf("[BLE] 写入 %s = %u\n", name, value);
  return true;
}

// ===== MQTT 回调 =====
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String topicStr = topic;
  String payloadStr;
  for (unsigned int i = 0; i < length; i++) {
    payloadStr += (char)payload[i];
  }

  Serial.printf("[MQTT] 收到命令: %s -> %s\n", topicStr.c_str(), payloadStr.c_str());

  // 解析 JSON 命令
  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, payloadStr);
  if (error) {
    Serial.printf("[MQTT] JSON 解析失败: %s\n", error.c_str());
    return;
  }

  // 写入每个属性
  for (JsonPair kv : doc.as<JsonObject>()) {
    const char* key = kv.key().c_str();
    uint32_t value = kv.value().as<uint32_t>();
    writeProperty(key, value);
  }
}

// ===== MQTT 连接 =====
bool connectMqtt() {
  String clientId = "cunzhi-gw-" + String((uint32_t)ESP.getEfuseMac(), HEX);
  if (mqtt.connect(clientId.c_str())) {
    Serial.printf("[MQTT] 已连接 (clientId: %s)\n", clientId.c_str());
    // 订阅设备命令主题
    String cmdTopic = "/drecv/" + deviceId;
    mqtt.subscribe(cmdTopic.c_str());
    Serial.printf("[MQTT] 已订阅: %s\n", cmdTopic.c_str());
    return true;
  }
  Serial.printf("[MQTT] 连接失败, rc=%d\n", mqtt.state());
  return false;
}

// ===== 发布设备数据 =====
void publishReport() {
  if (!mqtt.connected() || deviceId.length() == 0) return;

  JsonDocument doc = readAllCharacteristics();
  if (doc.size() == 0) return;

  String topic = "/dpub/" + deviceId;
  String output;
  serializeJson(doc, output);
  mqtt.publish(topic.c_str(), output.c_str());
  Serial.printf("[MQTT] 已上报: %s (%d bytes)\n", topic.c_str(), output.length());
}

// ===== setup =====
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n=== CUNZHI01 BLE ↔ MQTT 网关 ===");

  // WiFi
  Serial.printf("[WiFi] 连接 %s ...\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 40) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n[WiFi] 已连接, IP: %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("\n[WiFi] 连接失败，将定期重试");
  }

  // MQTT
  mqtt.setServer(MQTT_BROKER, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setKeepAlive(30);

  // BLE
  BLEDevice::init("CUNZHI-Gateway");
  Serial.println("[BLE] 初始化完成");
}

// ===== loop =====
void loop() {
  // MQTT 保活
  if (WiFi.status() == WL_CONNECTED) {
    if (!mqtt.connected()) {
      unsigned long now = millis();
      if (now - lastReconnectAttemptMs > 5000) {
        lastReconnectAttemptMs = now;
        connectMqtt();
      }
    } else {
      mqtt.loop();
    }
  }

  // BLE 连接管理
  if (!bleConnected || (bleClient && !bleClient->isConnected())) {
    if (bleClient) {
      bleConnected = false;
      bleService = nullptr;
      bleClient = nullptr;
      Serial.println("[BLE] 断开连接，准备重连");
    }
    if (millis() > 10000) { // 启动后等 10 秒再扫
      if (scanAndConnect()) {
        if (mqtt.connected()) {
          String cmdTopic = "/drecv/" + deviceId;
          mqtt.subscribe(cmdTopic.c_str());
          Serial.printf("[MQTT] 已订阅: %s\n", cmdTopic.c_str());
        }
      } else {
        delay(5000);
      }
    }
    delay(100);
    return;
  }

  // 定时上报
  unsigned long now = millis();
  if (now - lastReportMs >= REPORT_INTERVAL_MS) {
    lastReportMs = now;
    publishReport();
  }

  delay(10);
}

# CUNZHI01 BLE ↔ MQTT 网关固件

将 CUNZHI01（寸止玩法设备）通过 ESP32 桥接到 MQTT，**无需电脑本机蓝牙权限**。

## 原理

```
CUNZHI01 设备
   ↕ BLE
ESP32（本固件）
   ↕ WiFi + MQTT
电脑（st-iot-bridge 后端）
   ↕ 现有 MQTT 设备处理链路
SillyTavern / HUD
```

ESP32 通过 BLE 连接 CUNZHI01，读取传感器数据并发布到 MQTT 主题 `/dpub/<deviceId>`；同时订阅 MQTT 主题 `/drecv/<deviceId>`，收到命令后写入 BLE 特征值。后端通过 `mqttClientService.js` → `deviceService.handleDeviceMessage()` 处理上报数据，通过 `deviceService.publishViaMqtt()` 下发命令。

**不需要在电脑上安装 Python / bleak / 蓝牙驱动，所有平台（macOS / Windows / Linux）都开箱即用。**

## 硬件要求

- ESP32 开发板（ESP32、ESP32-S3、ESP32-C3 均可，建议 ESP32 经典款）
- MicroUSB 数据线
- 2.4GHz WiFi 网络

## 开发环境

### 方式一：Arduino IDE

1. 安装 [Arduino IDE](https://www.arduino.cc/en/software)
2. 安装 ESP32 开发板支持：
   - 文件 → 首选项 → 附加开发板管理器网址，添加：
     `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
   - 工具 → 开发板 → 开发板管理器，搜索 "esp32" 并安装
3. 安装依赖库（工具 → 管理库）：
   - `PubSubClient` by Nick O'Leary
   - `ArduinoJson` by Benoit Blanchon
4. 复制 `config.h.example` 为 `config.h`，修改 WiFi 和 MQTT 配置
5. 打开 `cunzhi-mqtt-gateway.ino`，选择开发板（ESP32 Dev Module），上传

### 方式二：PlatformIO

1. 安装 [VS Code](https://code.visualstudio.com/) + [PlatformIO 插件](https://platformio.org/)
2. 在此目录创建 `platformio.ini`：

```ini
[env:esp32dev]
platform = espressif32
board = esp32dev
framework = arduino
lib_deps =
    bblanchon/ArduinoJson@^7
    knolleary/PubSubClient@^2.8
monitor_speed = 115200
```

3. 复制 `config.h.example` 为 `config.h`，修改配置
4. 编译上传

## 配置

编辑 `config.h`：

| 配置项 | 说明 |
|--------|------|
| `WIFI_SSID` | WiFi 名称（仅 2.4GHz） |
| `WIFI_PASS` | WiFi 密码 |
| `MQTT_BROKER` | 运行 st-iot-bridge 的电脑 IP |
| `MQTT_PORT` | MQTT 端口（默认 1883） |
| `SCAN_TIMEOUT_SECONDS` | BLE 扫描超时（默认 8 秒） |
| `REPORT_INTERVAL_MS` | 数据上报间隔（默认 5000 毫秒） |

## 首次使用

1. ESP32 上电后自动连接 WiFi 和 MQTT Broker
2. 扫描附近 BLE 设备，找到 CUNZHI01 后自动连接
3. 读取设备 ID，订阅 MQTT 命令主题
4. 每 5 秒上报一次传感器数据到 `/dpub/<deviceId>`
5. 后端收到数据后，设备会出现在控制面板设备列表中

## 调试

用串口监视器查看运行日志（波特率 115200）：

```
=== CUNZHI01 BLE ↔ MQTT 网关 ===
[WiFi] 连接 your-wifi-ssid ...
[WiFi] 已连接, IP: 192.168.1.42
[MQTT] 已连接 (clientId: cunzhi-gw-xxx)
[BLE] 开始扫描 CUNZHI01 设备...
[BLE] 正在连接 xx:xx:xx:xx:xx:xx ...
[BLE] 设备 ID: CUNZHI01
[BLE] BLE 模式已启用
[BLE] CUNZHI01 已连接 (CUNZHI01)
[MQTT] 已订阅: /drecv/CUNZHI01
```

## 常见问题

**ESP32 连不上 WiFi？**
- 确认 WiFi 是 2.4GHz（ESP32 不支持 5GHz）
- 检查 SSID 和密码是否正确

**找不到 CUNZHI01 设备？**
- 确认 CUNZHI01 已开机且在 BLE 广播状态
- 缩短距离（建议 5 米内）
- 增大 `SCAN_TIMEOUT_SECONDS`

**MQTT 连不上？**
- 确认电脑防火墙允许 1883 端口
- macOS 上 mosquitto 默认监听 `0.0.0.0:1883`，无需额外配置
- 用 `nc -vz <电脑IP> 1883` 测试连通性

**控制面板看不到设备？**
- 确认 MQTT 消息到达：后端日志应显示 `MQTT message` 或 `Device` 相关日志
- 确认发布主题是 `/dpub/<deviceId>`（deviceId 必须匹配后端注册的设备 ID）

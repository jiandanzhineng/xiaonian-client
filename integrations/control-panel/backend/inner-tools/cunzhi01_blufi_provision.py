#!/usr/bin/env python3
import argparse
import asyncio
import contextlib
import json
import sys
import time
from urllib.parse import urlsplit

from bleak import BleakClient


BLUFI_SERVICE_UUID = "0000ffff-0000-1000-8000-00805f9b34fb"
BLUFI_WRITE_UUID = "0000ff01-0000-1000-8000-00805f9b34fb"
BLUFI_NOTIFY_UUID = "0000ff02-0000-1000-8000-00805f9b34fb"

FRAME_TYPE_CONTROL = 0x00
FRAME_TYPE_DATA = 0x01

FRAME_CTRL_ENCRYPT = 0x01
FRAME_CTRL_CHECKSUM = 0x02
FRAME_CTRL_DIRECTION = 0x04
FRAME_CTRL_ACK = 0x08
FRAME_CTRL_FRAG = 0x10

CONTROL_SET_SEC_MODE = 0x01
CONTROL_SET_OP_MODE = 0x02
CONTROL_CONNECT_WIFI = 0x03
CONTROL_GET_WIFI_STATUS = 0x05

DATA_STA_SSID = 0x02
DATA_STA_PASSWORD = 0x03
DATA_WIFI_STATUS = 0x0F
DATA_VERSION = 0x10
DATA_ERROR = 0x12
DATA_CUSTOM = 0x13

WIFI_STATUS_SUCCESS = 0x00
WIFI_STATUS_FAIL = 0x01
WIFI_STATUS_CONNECTING = 0x02
WIFI_STATUS_NO_IP = 0x03

WIFI_REASON = 0x15
WIFI_RSSI = 0x16
WIFI_ENDPOINT = 0x17
WIFI_IP = 0x18

WIFI_STATE_NAMES = {
    WIFI_STATUS_SUCCESS: "connected",
    WIFI_STATUS_FAIL: "failed",
    WIFI_STATUS_CONNECTING: "connecting",
    WIFI_STATUS_NO_IP: "connected_no_ip",
}

ERROR_NAMES = {
    0x00: "sequence_error",
    0x01: "checksum_error",
    0x02: "decrypt_error",
    0x03: "encrypt_error",
    0x04: "init_security_error",
    0x05: "dh_malloc_error",
    0x06: "dh_param_error",
    0x07: "read_param_error",
    0x08: "make_public_error",
    0x09: "data_format_error",
    0x0A: "calculate_md5_error",
    0x0B: "wifi_scan_error",
}

MAX_CHUNK_SIZE = 12
MAX_BROKER_URI_BYTES = 127


def emit(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def short_error(code):
    if code is None:
        return "unknown"
    return ERROR_NAMES.get(code, f"error_{code}")


def build_error(message, code="BLUFI_PROVISION_FAILED", status=1, details=None):
    payload = {
        "type": "error",
        "code": code,
        "message": message,
        "status": status,
    }
    if details is not None:
        payload["details"] = details
    return payload


def normalize_broker_uri(value):
    uri = str(value or "").strip()
    if not uri or len(uri.encode("utf-8")) > MAX_BROKER_URI_BYTES:
        raise ValueError("MQTT 地址为空或过长")

    parsed = urlsplit(uri)
    if (
        parsed.scheme != "mqtt"
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.path
        or parsed.query
        or parsed.fragment
        or any(char.isspace() for char in uri)
    ):
        raise ValueError("MQTT 地址必须是无账号的 mqtt://主机:端口 格式")

    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("MQTT 端口无效") from exc

    if port is not None and not (1 <= port <= 65535):
        raise ValueError("MQTT 端口无效")
    return uri


def parse_ip(payload):
    if len(payload) != 4:
        return None
    return ".".join(str(part) for part in payload)


def parse_wifi_status(payload):
    if len(payload) < 3:
        return {
            "op_mode": None,
            "sta_state": None,
            "sta_state_name": "unknown",
            "softap_conn_count": None,
            "extras": {},
        }

    extras = {}
    offset = 3
    while offset + 1 < len(payload):
        item_type = payload[offset]
        item_len = payload[offset + 1]
        offset += 2
        item_value = payload[offset:offset + item_len]
        offset += item_len

        if item_type == WIFI_REASON and item_len >= 1:
            extras["reason"] = item_value[0]
            continue
        if item_type == WIFI_RSSI and item_len >= 1:
            extras["rssi"] = int.from_bytes(item_value[:1], "little", signed=True)
            continue
        if item_type == WIFI_ENDPOINT:
            extras["endpoint"] = item_value.decode("utf-8", errors="ignore")
            continue
        if item_type == WIFI_IP:
            extras["station_ip"] = parse_ip(item_value)
            continue

        extras[f"type_{item_type:02x}"] = item_value.hex()

    sta_state = payload[1]
    return {
        "op_mode": payload[0],
        "sta_state": sta_state,
        "sta_state_name": WIFI_STATE_NAMES.get(sta_state, f"state_{sta_state}"),
        "softap_conn_count": payload[2],
        "extras": extras,
    }


class NotificationParser:
    def __init__(self):
        self.pending = None

    def feed(self, data):
        if len(data) < 4:
            return []

        type_byte = data[0]
        frame_ctrl = data[1]
        seq = data[2]
        data_len = data[3]
        offset = 4
        total_len = None
        frag = bool(frame_ctrl & FRAME_CTRL_FRAG)

        if frag:
            if len(data) < 6:
                return []
            total_len = int.from_bytes(data[offset:offset + 2], "little", signed=False)
            offset += 2

        payload = bytes(data[offset:offset + data_len])
        frame_type = type_byte & 0x03
        subtype = type_byte >> 2

        if frag:
            if (
                self.pending is None
                or self.pending["frame_type"] != frame_type
                or self.pending["subtype"] != subtype
            ):
                self.pending = {
                    "frame_type": frame_type,
                    "subtype": subtype,
                    "total_len": total_len,
                    "payload": bytearray(),
                }
            self.pending["payload"].extend(payload)
            if total_len is not None and len(self.pending["payload"]) >= total_len:
                completed = [{
                    "frame_type": frame_type,
                    "subtype": subtype,
                    "seq": seq,
                    "frame_ctrl": frame_ctrl,
                    "payload": bytes(self.pending["payload"][:total_len]),
                }]
                self.pending = None
                return completed
            return []

        if (
            self.pending is not None
            and self.pending["frame_type"] == frame_type
            and self.pending["subtype"] == subtype
        ):
            payload = bytes(self.pending["payload"]) + payload
            total_len = self.pending.get("total_len")
            if total_len is not None:
                payload = payload[:total_len]
            self.pending = None

        return [{
            "frame_type": frame_type,
            "subtype": subtype,
            "seq": seq,
            "frame_ctrl": frame_ctrl,
            "payload": payload,
        }]


class BlufiProvisioner:
    def __init__(self, address, name, ssid, password, broker_uri, connect_timeout, poll_interval, verbose=False):
        self.address = address
        self.name = name or ""
        self.ssid = ssid
        self.password = password
        self.broker_uri = broker_uri
        self.connect_timeout = connect_timeout
        self.poll_interval = poll_interval
        self.verbose = verbose
        self.client = None
        self.write_char = None
        self.notify_char = None
        self.seq = 0
        self.parser = NotificationParser()
        self.queue = asyncio.Queue()
        self.loop = None

    async def connect(self):
        self.loop = asyncio.get_running_loop()
        self.client = BleakClient(self.address, timeout=15.0)
        await self.client.connect()

        blufi_service = None
        for service in self.client.services:
            if service.uuid.lower() == BLUFI_SERVICE_UUID:
                blufi_service = service
                break

        if blufi_service is None:
            raise RuntimeError("未找到标准 BLUFI 服务 FFFF")

        for char in blufi_service.characteristics:
            lower = char.uuid.lower()
            if lower == BLUFI_WRITE_UUID and "write" in char.properties:
                self.write_char = char
            elif lower == BLUFI_NOTIFY_UUID and ("notify" in char.properties or "indicate" in char.properties):
                self.notify_char = char

        if self.write_char is None or self.notify_char is None:
            raise RuntimeError("BLUFI 服务缺少 ff01/ff02 特征")

        await self.client.start_notify(self.notify_char, self._on_notify)
        emit({
            "type": "status",
            "state": "connected",
            "message": "BLUFI service connected",
            "ble_address": self.address,
            "ble_name": self.name,
        })

    async def close(self):
        if not self.client:
            return
        with contextlib.suppress(Exception):
            if self.notify_char is not None:
                await self.client.stop_notify(self.notify_char)
        with contextlib.suppress(Exception):
            await self.client.disconnect()
        self.client = None

    def _on_notify(self, _, data):
        payload = bytes(data)
        if self.verbose:
            emit({"type": "trace", "direction": "rx", "hex": payload.hex()})
        for frame in self.parser.feed(payload):
            self.loop.call_soon_threadsafe(self.queue.put_nowait, frame)

    async def _write_frame(self, frame):
        if self.verbose:
            emit({"type": "trace", "direction": "tx", "hex": frame.hex()})
        await self.client.write_gatt_char(self.write_char, frame, response=True)
        await asyncio.sleep(0.06)

    async def send_frame(self, frame_type, subtype, payload=b""):
        total_len = len(payload)
        chunks = [payload[i:i + MAX_CHUNK_SIZE] for i in range(0, total_len, MAX_CHUNK_SIZE)] or [b""]

        for index, chunk in enumerate(chunks):
            more_fragments = index < len(chunks) - 1
            frame_ctrl = FRAME_CTRL_FRAG if more_fragments else 0x00
            type_byte = (subtype << 2) | frame_type
            header = bytes([type_byte, frame_ctrl, self.seq & 0xFF, len(chunk) & 0xFF])
            if more_fragments:
                body = total_len.to_bytes(2, "little", signed=False) + chunk
            else:
                body = chunk
            await self._write_frame(header + body)
            self.seq = (self.seq + 1) % 256

    async def send_control(self, subtype, payload=b""):
        await self.send_frame(FRAME_TYPE_CONTROL, subtype, payload)

    async def send_data(self, subtype, payload=b""):
        await self.send_frame(FRAME_TYPE_DATA, subtype, payload)

    async def drain_queue(self):
        while not self.queue.empty():
            with contextlib.suppress(asyncio.QueueEmpty):
                self.queue.get_nowait()

    def decode_frame(self, frame):
        payload = frame["payload"]
        if frame["frame_type"] == FRAME_TYPE_DATA and frame["subtype"] == DATA_WIFI_STATUS:
            status = parse_wifi_status(payload)
            return {
                "kind": "wifi_status",
                "seq": frame["seq"],
                **status,
            }

        if frame["frame_type"] == FRAME_TYPE_DATA and frame["subtype"] == DATA_VERSION:
            return {
                "kind": "version",
                "seq": frame["seq"],
                "version_bytes": list(payload),
                "version": ".".join(str(part) for part in payload),
            }

        if frame["frame_type"] == FRAME_TYPE_DATA and frame["subtype"] == DATA_ERROR:
            code = payload[0] if payload else None
            return {
                "kind": "error",
                "seq": frame["seq"],
                "error_code": code,
                "error_name": short_error(code),
            }

        if frame["frame_type"] == FRAME_TYPE_DATA and frame["subtype"] == DATA_CUSTOM:
            text = payload.decode("utf-8", errors="replace")
            try:
                response = json.loads(text)
            except json.JSONDecodeError:
                response = None
            return {
                "kind": "custom_data",
                "seq": frame["seq"],
                "text": text,
                "response": response,
            }

        return {
            "kind": "frame",
            "seq": frame["seq"],
            "frame_type": frame["frame_type"],
            "subtype": frame["subtype"],
            "payload_hex": payload.hex(),
        }

    async def wait_for(self, predicate, timeout):
        deadline = self.loop.time() + timeout
        while True:
            remaining = deadline - self.loop.time()
            if remaining <= 0:
                raise asyncio.TimeoutError()
            frame = await asyncio.wait_for(self.queue.get(), timeout=remaining)
            decoded = self.decode_frame(frame)
            if predicate(decoded):
                return decoded

    async def safe_get_status(self):
        await self.drain_queue()
        await self.send_control(CONTROL_GET_WIFI_STATUS)
        try:
            decoded = await self.wait_for(lambda item: item["kind"] in {"wifi_status", "error"}, 5.0)
        except asyncio.TimeoutError:
            return None
        if decoded["kind"] == "error":
            return None
        return decoded

    async def get_status(self):
        await self.drain_queue()
        await self.send_control(CONTROL_GET_WIFI_STATUS)
        decoded = await self.wait_for(lambda item: item["kind"] in {"wifi_status", "error"}, 8.0)
        if decoded["kind"] == "error":
            raise RuntimeError(f"BLUFI status request failed: {decoded['error_name']}")
        return decoded

    async def send_broker_uri(self):
        if not self.broker_uri:
            return {"requested": False, "acknowledged": False}

        await self.drain_queue()
        await self.send_data(DATA_CUSTOM, self.broker_uri.encode("utf-8"))
        emit({
            "type": "status",
            "state": "mqtt_endpoint_sent",
            "message": "MQTT endpoint sent through BLUFI custom data",
        })

        try:
            response = await self.wait_for(
                lambda item: item["kind"] in {"custom_data", "error"},
                1.5,
            )
        except asyncio.TimeoutError:
            return {"requested": True, "acknowledged": False, "reason": "no_firmware_ack"}

        if response["kind"] == "error":
            return {"requested": True, "acknowledged": False, "reason": response["error_name"]}

        saved = response.get("response", {}).get("mqtt_config") == "saved"
        return {
            "requested": True,
            "acknowledged": saved,
            "reason": None if saved else "firmware_rejected_endpoint",
        }

    async def provision(self):
        baseline_status = await self.safe_get_status()
        if baseline_status:
            emit({"type": "wifi_status", "phase": "baseline", **baseline_status})

        await self.send_control(CONTROL_SET_SEC_MODE, b"\x00")
        await self.send_control(CONTROL_SET_OP_MODE, b"\x01")
        await self.send_data(DATA_STA_SSID, self.ssid.encode("utf-8"))
        await self.send_data(DATA_STA_PASSWORD, self.password.encode("utf-8"))
        broker_config = await self.send_broker_uri()
        await self.send_control(CONTROL_CONNECT_WIFI)

        emit({
            "type": "status",
            "state": "provisioning",
            "message": "Wi-Fi credentials sent, waiting for connect status",
            "ssid": self.ssid,
        })

        started_at = time.time()
        grace_fail_window = 6.0
        last_status = None
        baseline_signature = None
        if baseline_status:
            baseline_signature = (
                baseline_status.get("sta_state"),
                baseline_status.get("extras", {}).get("reason"),
            )

        while (time.time() - started_at) < self.connect_timeout:
            await asyncio.sleep(self.poll_interval)
            status = await self.get_status()
            last_status = status
            emit({"type": "wifi_status", "phase": "poll", **status})

            state = status.get("sta_state")
            extras = status.get("extras", {})
            signature = (state, extras.get("reason"))
            elapsed = time.time() - started_at

            if state == WIFI_STATUS_SUCCESS:
                return {
                    "baseline_status": baseline_status,
                    "wifi_status": status,
                    "broker_config": broker_config,
                }

            if state == WIFI_STATUS_FAIL:
                if baseline_signature is not None and signature == baseline_signature and elapsed < grace_fail_window:
                    continue
                reason = extras.get("reason")
                message = "设备连接 Wi-Fi 失败"
                if reason is not None:
                    message = f"{message}，reason={reason}"
                raise RuntimeError(message)

        raise asyncio.TimeoutError(
            f"Timed out waiting for Wi-Fi connect result: {json.dumps(last_status, ensure_ascii=False)}"
        )


async def run(args):
    password = args.password
    if args.password_stdin:
        password = sys.stdin.readline().rstrip("\r\n")

    provisioner = BlufiProvisioner(
        address=args.ble_address,
        name=args.ble_name,
        ssid=args.ssid,
        password=password,
        broker_uri=args.broker_uri,
        connect_timeout=args.connect_timeout,
        poll_interval=args.poll_interval,
        verbose=args.verbose,
    )

    try:
        await provisioner.connect()
        result = await provisioner.provision()
        emit({
            "type": "provision_result",
            "ok": True,
            "ble_address": args.ble_address,
            "ble_name": args.ble_name,
            **result,
        })
        return 0
    except asyncio.TimeoutError as exc:
        emit(build_error(
            "等待设备连上 Wi-Fi 超时",
            code="BLUFI_CONNECT_TIMEOUT",
            status=2,
            details={"reason": str(exc)},
        ))
        return 2
    except Exception as exc:
        emit(build_error(
            str(exc),
            code="BLUFI_PROVISION_FAILED",
            status=1,
        ))
        return 1
    finally:
        await provisioner.close()


def parse_args():
    parser = argparse.ArgumentParser(description="Provision CUNZHI01 Wi-Fi through standard BLUFI")
    parser.add_argument("--ble-address", required=True, help="BLE address/UUID on the current OS")
    parser.add_argument("--ble-name", default="", help="Human-readable BLE name")
    parser.add_argument("--ssid", required=True, help="Wi-Fi SSID")
    parser.add_argument("--password", default="", help="Wi-Fi password")
    parser.add_argument("--password-stdin", action="store_true", help="Read Wi-Fi password from stdin")
    parser.add_argument("--broker-uri", default="", help="Optional MQTT endpoint for firmware that supports BLUFI custom data")
    parser.add_argument("--connect-timeout", type=float, default=45.0, help="Seconds to wait for Wi-Fi success")
    parser.add_argument("--poll-interval", type=float, default=2.5, help="Polling interval for BLUFI status")
    parser.add_argument("--verbose", action="store_true", help="Emit tx/rx trace frames")
    return parser.parse_args()


def main():
    args = parse_args()
    if not args.ble_address:
        emit(build_error("缺少 BLE 地址，无法连接 BLUFI 设备", code="BLUFI_INVALID_INPUT"))
        return 1
    if not args.ssid:
        emit(build_error("缺少 Wi-Fi SSID", code="BLUFI_INVALID_INPUT"))
        return 1
    if args.broker_uri:
        try:
            args.broker_uri = normalize_broker_uri(args.broker_uri)
        except ValueError as exc:
            emit(build_error(str(exc), code="BLUFI_INVALID_INPUT"))
            return 1
    return asyncio.run(run(args))


if __name__ == "__main__":
    raise SystemExit(main())

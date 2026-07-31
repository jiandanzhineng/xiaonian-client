#!/usr/bin/env python3
import argparse
import asyncio
import contextlib
import json
import signal
import sys
import threading
import time
from dataclasses import dataclass, field

from bleak import BleakClient, BleakScanner


DEVICE_TYPE = "CUNZHI01"
SERVICE_UUID = "000000ff-0000-1000-8000-00805f9b34fb"
MODE_UUID = "0000ff02-0000-1000-8000-00805f9b34fb"
COMMAND_UUID = "0000ff03-0000-1000-8000-00805f9b34fb"
DEVICE_ID_UUID = "0000ff10-0000-1000-8000-00805f9b34fb"
REPORT_DELAY_UUID = "0000ff1a-0000-1000-8000-00805f9b34fb"
READ_UUID_BY_PROPERTY = {
    "device_id": "0000ff10-0000-1000-8000-00805f9b34fb",
    "sleep_time": "0000ff11-0000-1000-8000-00805f9b34fb",
    "battery": "0000ff12-0000-1000-8000-00805f9b34fb",
    "power": "0000ff13-0000-1000-8000-00805f9b34fb",
    "voltage": "0000ff14-0000-1000-8000-00805f9b34fb",
    "shock": "0000ff15-0000-1000-8000-00805f9b34fb",
    "delay": "0000ff16-0000-1000-8000-00805f9b34fb",
    "safe": "0000ff17-0000-1000-8000-00805f9b34fb",
    "pressure": "0000ff18-0000-1000-8000-00805f9b34fb",
    "pressure1": "0000ff19-0000-1000-8000-00805f9b34fb",
    "report_delay_ms": "0000ff1a-0000-1000-8000-00805f9b34fb",
    "game_mode": "0000ff1b-0000-1000-8000-00805f9b34fb",
    "game_duration": "0000ff1c-0000-1000-8000-00805f9b34fb",
    "game_fly_dur": "0000ff1d-0000-1000-8000-00805f9b34fb",
    "game_e_vol": "0000ff1e-0000-1000-8000-00805f9b34fb",
    "game_e_dur": "0000ff1f-0000-1000-8000-00805f9b34fb",
    "game_p1_thresh": "0000ff20-0000-1000-8000-00805f9b34fb",
    "game_p2_thresh": "0000ff21-0000-1000-8000-00805f9b34fb",
    "game_m_dur": "0000ff22-0000-1000-8000-00805f9b34fb",
    "game_m_power": "0000ff23-0000-1000-8000-00805f9b34fb",
    "game_m_step": "0000ff24-0000-1000-8000-00805f9b34fb",
    "game_cooldown": "0000ff25-0000-1000-8000-00805f9b34fb",
    "game_kegel_t": "0000ff26-0000-1000-8000-00805f9b34fb",
}
READ_UUIDS = list(READ_UUID_BY_PROPERTY.values())
FAST_REPORT_UUIDS = [
    READ_UUID_BY_PROPERTY[key]
    for key in (
        "power",
        "voltage",
        "shock",
        "pressure",
        "pressure1",
        "report_delay_ms",
        "game_mode",
    )
]
SENSOR_NOTIFY_UUIDS = [
    READ_UUID_BY_PROPERTY["pressure"],
    READ_UUID_BY_PROPERTY["pressure1"],
]
BASE_NOTIFY_UUIDS = list(dict.fromkeys([
    READ_UUID_BY_PROPERTY["battery"],
    *[
        uuid for uuid in FAST_REPORT_UUIDS
        if uuid not in SENSOR_NOTIFY_UUIDS
    ],
]))
NOTIFY_UUIDS = list(dict.fromkeys([*BASE_NOTIFY_UUIDS, *SENSOR_NOTIFY_UUIDS]))
FAST_NOTIFICATION_MAX_MS = 250
FULL_REPORT_INTERVAL_SECONDS = 5.0
MIN_REPORT_INTERVAL_SECONDS = 0.05
MIN_SENSOR_HEARTBEAT_SECONDS = 0.25
MAX_SENSOR_HEARTBEAT_SECONDS = 0.75
SENSOR_HEARTBEAT_MULTIPLIER = 3.0
WRITABLE_U32_PROPERTIES = frozenset({
    "sleep_time",
    "power",
    "voltage",
    "shock",
    "delay",
    "safe",
    "report_delay_ms",
    "game_mode",
    "game_duration",
    "game_fly_dur",
    "game_e_vol",
    "game_e_dur",
    "game_p1_thresh",
    "game_p2_thresh",
    "game_m_dur",
    "game_m_power",
    "game_m_step",
    "game_cooldown",
    "game_kegel_t",
})


def emit(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def parse_u32_le(hex_value):
    if not hex_value or len(hex_value) != 8:
        return None
    try:
        return int.from_bytes(bytes.fromhex(hex_value), "little", signed=False)
    except ValueError:
        return None


def short_uuid(uuid):
    return uuid[4:8].lower()


def decode_ascii(hex_value):
    if not hex_value:
        return ""
    try:
        return bytes.fromhex(hex_value).decode("utf-8", errors="ignore").strip("\x00").strip()
    except ValueError:
        return ""


@dataclass
class BridgeState:
    expected_device_id: str
    scan_timeout: float
    report_interval: float
    client: object = None
    device_id: str = None
    ble_name: str = ""
    ble_address: str = ""
    stopped: bool = False
    io_lock: object = field(default_factory=asyncio.Lock)
    report_schedule_changed: object = field(default_factory=asyncio.Event)
    last_full_report_at: float = 0.0
    notifying_uuids: set = field(default_factory=set)
    last_sensor_report_at: dict = field(default_factory=dict)
    last_sensor_probe_at: dict = field(default_factory=dict)


async def read_char_hex(client, uuid):
    try:
        data = await client.read_gatt_char(uuid)
        return bytes(data).hex()
    except Exception:
        return None


async def collect_report(client, uuids=None):
    characteristics = {}
    for uuid in uuids or READ_UUIDS:
        value = await read_char_hex(client, uuid)
        if value is not None:
            characteristics[short_uuid(uuid)] = value
    return characteristics


async def collect_report_interruptible(state, uuids=None):
    characteristics = {}
    for uuid in uuids or READ_UUIDS:
        async with state.io_lock:
            value = await read_char_hex(state.client, uuid)
        if value is not None:
            characteristics[short_uuid(uuid)] = value
        await asyncio.sleep(0)
    return characteristics


def report_interval_seconds(milliseconds):
    return max(MIN_REPORT_INTERVAL_SECONDS, min(99.999, milliseconds / 1000.0))


def sensor_heartbeat_interval_seconds(report_interval):
    interval = max(0.0, float(report_interval or 0.0)) * SENSOR_HEARTBEAT_MULTIPLIER
    return round(max(MIN_SENSOR_HEARTBEAT_SECONDS, min(MAX_SENSOR_HEARTBEAT_SECONDS, interval)), 3)


def record_sensor_report_times(state, characteristics, now=None):
    observed_at = time.monotonic() if now is None else float(now)
    for uuid in SENSOR_NOTIFY_UUIDS:
        if short_uuid(uuid) in characteristics:
            state.last_sensor_report_at[uuid] = observed_at


def due_sensor_heartbeat_uuids(state, now=None):
    if state.report_interval > report_interval_seconds(FAST_NOTIFICATION_MAX_MS):
        return []
    observed_at = time.monotonic() if now is None else float(now)
    interval = sensor_heartbeat_interval_seconds(state.report_interval)
    due = []
    for uuid in SENSOR_NOTIFY_UUIDS:
        if uuid not in state.notifying_uuids:
            continue
        last_activity = max(
            float(state.last_sensor_report_at.get(uuid, 0.0)),
            float(state.last_sensor_probe_at.get(uuid, 0.0)),
        )
        if last_activity <= 0.0 or observed_at - last_activity >= interval:
            due.append(uuid)
    return due


def next_sensor_heartbeat_wait_seconds(state, now=None):
    observed_at = time.monotonic() if now is None else float(now)
    interval = sensor_heartbeat_interval_seconds(state.report_interval)
    waits = []
    for uuid in SENSOR_NOTIFY_UUIDS:
        if uuid not in state.notifying_uuids:
            continue
        last_activity = max(
            float(state.last_sensor_report_at.get(uuid, 0.0)),
            float(state.last_sensor_probe_at.get(uuid, 0.0)),
        )
        waits.append(0.0 if last_activity <= 0.0 else max(0.0, interval - (observed_at - last_activity)))
    return min(waits) if waits else FULL_REPORT_INTERVAL_SECONDS


async def collect_due_sensor_heartbeats(state, now=None):
    observed_at = time.monotonic() if now is None else float(now)
    characteristics = {}
    for uuid in due_sensor_heartbeat_uuids(state, observed_at):
        state.last_sensor_probe_at[uuid] = observed_at
        async with state.io_lock:
            value = await read_char_hex(state.client, uuid)
        if value is not None:
            characteristics[short_uuid(uuid)] = value
        await asyncio.sleep(0)
    record_sensor_report_times(state, characteristics, observed_at)
    return characteristics


async def subscribe_property_notifications(state, uuids=None):
    for uuid in uuids or NOTIFY_UUIDS:
        if uuid in state.notifying_uuids:
            continue

        def on_notify(_, data, watched_uuid=uuid):
            if state.stopped or not state.client or not state.client.is_connected:
                return
            emit_report(state, {short_uuid(watched_uuid): bytes(data).hex()})

        try:
            await state.client.start_notify(uuid, on_notify)
            state.notifying_uuids.add(uuid)
        except Exception:
            continue
    return set(state.notifying_uuids)


async def configure_sensor_notifications(state, milliseconds):
    before = set(state.notifying_uuids)
    if milliseconds <= FAST_NOTIFICATION_MAX_MS:
        await subscribe_property_notifications(state, SENSOR_NOTIFY_UUIDS)
    else:
        for uuid in SENSOR_NOTIFY_UUIDS:
            if uuid not in state.notifying_uuids:
                continue
            try:
                await state.client.stop_notify(uuid)
                state.notifying_uuids.discard(uuid)
            except Exception:
                continue

    if state.notifying_uuids != before:
        emit({
            "type": "notification_status",
            "state": "connected",
            "device_id": state.device_id,
            "notification_uuids": [short_uuid(uuid) for uuid in state.notifying_uuids],
            "notification_count": len(state.notifying_uuids),
        })
    return set(state.notifying_uuids)


def find_writable_characteristic(client, uuid):
    """Resolve a writable characteristic object when a UUID exists more than once."""
    expected = uuid.lower()
    matches = [
        characteristic
        for service in client.services
        if service.uuid.lower() == SERVICE_UUID
        for characteristic in service.characteristics
        if characteristic.uuid.lower() == expected
        and ("write" in characteristic.properties or "write-without-response" in characteristic.properties)
    ]
    if not matches:
        raise RuntimeError(f"No writable characteristic found for {uuid}")

    # Prefer a response-capable endpoint for commands that need an ACK.
    return next((item for item in matches if "write" in item.properties), matches[0])


async def write_characteristic(client, uuid, payload):
    characteristic = find_writable_characteristic(client, uuid)
    await client.write_gatt_char(
        characteristic,
        payload,
        response="write" in characteristic.properties,
    )


async def enable_ble_mode(client):
    try:
        await write_characteristic(client, MODE_UUID, bytes([1]))
        return True
    except Exception:
        return False


async def write_json_command(client, payload):
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    await write_characteristic(client, COMMAND_UUID, encoded)


async def write_update_properties(client, message):
    written_uuids = []
    for key, raw_value in message.items():
        if key not in WRITABLE_U32_PROPERTIES:
            continue
        value = max(0, min(0xFFFFFFFF, int(raw_value)))
        uuid = READ_UUID_BY_PROPERTY[key]
        await write_characteristic(client, uuid, value.to_bytes(4, "little", signed=False))
        written_uuids.append(uuid)
    if not written_uuids:
        raise ValueError("update message does not contain a writable BLE property")
    return list(dict.fromkeys(written_uuids))


def build_candidate_payload(device, decoded_device_id):
    return {
        "device_id": decoded_device_id,
        "device_type": DEVICE_TYPE,
        "ble_name": getattr(device, "name", None) or "",
        "ble_address": getattr(device, "address", None) or "",
        "rssi": getattr(device, "rssi", None),
    }


def candidate_score(device):
    name = (getattr(device, "name", None) or "").upper()
    score = 0
    if "BLUFI" in name:
        score += 100
    if "CUNZHI" in name:
        score += 50
    rssi = getattr(device, "rssi", None)
    if isinstance(rssi, int):
        score += max(-120, rssi)
    return score


async def discover_candidates(expected_device_id, scan_timeout, emit_status=True, include_device_object=False):
    if emit_status:
        emit({"type": "status", "state": "scanning", "message": "Scanning for BLE devices"})
    devices = await BleakScanner.discover(timeout=scan_timeout)
    candidates = sorted(devices, key=candidate_score, reverse=True)
    matches = []

    for device in candidates:
        name = getattr(device, "name", None) or ""
        if "BLUFI" not in name.upper() and "CUNZHI" not in name.upper():
            continue

        try:
            async with BleakClient(device, timeout=12.0) as client:
                raw_device_id = await read_char_hex(client, DEVICE_ID_UUID)
                decoded_device_id = decode_ascii(raw_device_id)
                if not decoded_device_id:
                    continue
                if expected_device_id and decoded_device_id != expected_device_id:
                    continue
                payload = build_candidate_payload(device, decoded_device_id)
                if include_device_object:
                    payload["device"] = device
                matches.append(payload)
        except Exception:
            continue

    return matches


async def find_candidate(expected_device_id, scan_timeout):
    matches = await discover_candidates(
        expected_device_id,
        scan_timeout,
        emit_status=True,
        include_device_object=True,
    )
    if matches:
        return matches[0]
    return None


async def daemon_readline(stream):
    """Read one line on a daemon thread so a blocked readline() never keeps the process alive."""
    loop = asyncio.get_running_loop()
    future = loop.create_future()

    def worker():
        try:
            line = stream.readline()
        except Exception as exc:
            loop.call_soon_threadsafe(future.set_exception, exc)
            return
        loop.call_soon_threadsafe(future.set_result, line)

    threading.Thread(target=worker, daemon=True).start()
    return await future


async def command_loop(state):
    while not state.stopped:
        line = await daemon_readline(sys.stdin)
        if line == "":
            await asyncio.sleep(0.2)
            continue
        line = line.strip()
        if not line:
            continue

        try:
            command = json.loads(line)
        except json.JSONDecodeError:
            emit({"type": "write_error", "message": f"Invalid command JSON: {line}"})
            continue

        command_type = command.get("type")

        if command_type == "set_mode":
            if not state.client or not state.client.is_connected:
                emit({
                    "type": "write_error",
                    "device_id": command.get("device_id"),
                    "command": "set_mode",
                    "request_id": command.get("request_id"),
                    "message": "BLE device is offline",
                })
                continue

            try:
                mode = int(command.get("mode"))
                if mode not in (0, 1):
                    raise ValueError("mode must be 0 (Wi-Fi) or 1 (BLE)")
                await write_characteristic(state.client, MODE_UUID, bytes([mode]))
                emit({
                    "type": "write_ack",
                    "device_id": command.get("device_id") or state.device_id,
                    "command": "set_mode",
                    "request_id": command.get("request_id"),
                    "mode": mode,
                })
            except Exception as exc:
                emit({
                    "type": "write_error",
                    "device_id": command.get("device_id") or state.device_id,
                    "command": "set_mode",
                    "request_id": command.get("request_id"),
                    "message": str(exc),
                })
            continue

        if command_type == "set_report_delay":
            if not state.client or not state.client.is_connected:
                emit({
                    "type": "write_error",
                    "device_id": command.get("device_id"),
                    "command": "set_report_delay",
                    "request_id": command.get("request_id"),
                    "message": "BLE device is offline",
                })
                continue

            try:
                ms = max(0, min(99999, int(command.get("ms", 0))))
                payload = ms.to_bytes(4, "little", signed=False)
                async with state.io_lock:
                    await write_characteristic(state.client, REPORT_DELAY_UUID, payload)
                    await asyncio.sleep(0.04)
                    characteristics = await collect_report(state.client, [REPORT_DELAY_UUID])
                observed_ms = parse_u32_le(characteristics.get("ff1a"))
                if observed_ms != ms:
                    raise RuntimeError(f"Report delay readback mismatch: expected {ms}, got {observed_ms}")
                state.report_interval = report_interval_seconds(ms)
                await configure_sensor_notifications(state, ms)
                state.report_schedule_changed.set()
                emit_report(state, characteristics)
                emit({
                    "type": "write_ack",
                    "device_id": command.get("device_id") or state.device_id,
                    "command": "set_report_delay",
                    "request_id": command.get("request_id"),
                    "ms": ms,
                })
            except Exception as exc:
                emit({
                    "type": "write_error",
                    "device_id": command.get("device_id") or state.device_id,
                    "command": "set_report_delay",
                    "request_id": command.get("request_id"),
                    "message": str(exc),
                })
            continue

        if command_type != "device_message":
            emit({
                "type": "write_error",
                "device_id": command.get("device_id"),
                "command": command_type,
                "request_id": command.get("request_id"),
                "message": "Unsupported command",
            })
            continue

        if not state.client or not state.client.is_connected:
            emit({
                "type": "write_error",
                "device_id": command.get("device_id"),
                "command": command_type,
                "request_id": command.get("request_id"),
                "message": "BLE device is offline",
            })
            continue

        try:
            message = command.get("message")
            if not isinstance(message, dict) or not message.get("method"):
                raise ValueError("device_message requires a JSON message with method")
            async with state.io_lock:
                if message.get("method") == "update":
                    priority_uuids = await write_update_properties(state.client, message)
                else:
                    await write_json_command(state.client, message)
                    priority_uuids = []
                characteristics = {}
                if priority_uuids:
                    await asyncio.sleep(0.04)
                    characteristics = await collect_report(state.client, priority_uuids)
            if characteristics:
                emit_report(state, characteristics)
            emit({
                "type": "write_ack",
                "device_id": command.get("device_id") or state.device_id,
                "command": command_type,
                "request_id": command.get("request_id"),
                "message": message,
            })
        except Exception as exc:
            emit({
                "type": "write_error",
                "device_id": command.get("device_id") or state.device_id,
                "command": command_type,
                "request_id": command.get("request_id"),
                "message": str(exc),
            })


def emit_report(state, characteristics, rssi=None):
    record_sensor_report_times(state, characteristics)
    device_id = decode_ascii(characteristics.get("ff10")) or state.device_id or state.expected_device_id
    report_delay_ms = parse_u32_le(characteristics.get("ff1a"))
    emit({
        "type": "report",
        "state": "connected",
        "device_id": device_id,
        "device_type": DEVICE_TYPE,
        "ble_name": state.ble_name,
        "ble_address": state.ble_address,
        "connected": True,
        "rssi": rssi,
        "report_delay_ms": report_delay_ms,
        "characteristics": characteristics,
    })


async def stream_device(state, candidate):
    device = candidate["device"]
    expected_device_id = candidate["device_id"]

    emit({
        "type": "status",
        "state": "connecting",
        "message": f"Connecting to {expected_device_id}",
    })

    async with BleakClient(device, timeout=12.0) as client:
        state.client = client
        state.device_id = expected_device_id
        state.ble_name = getattr(device, "name", None) or ""
        state.ble_address = getattr(device, "address", None) or ""
        ble_mode_enabled = await enable_ble_mode(client)
        state.notifying_uuids.clear()
        state.last_sensor_report_at.clear()
        state.last_sensor_probe_at.clear()
        notifying_uuids = await subscribe_property_notifications(state, BASE_NOTIFY_UUIDS)

        emit({
            "type": "connected",
            "state": "connected",
            "device_id": state.device_id,
            "device_type": DEVICE_TYPE,
            "ble_name": state.ble_name,
            "ble_address": state.ble_address,
            "connected": True,
            "rssi": getattr(device, "rssi", None),
            "ble_mode_enabled": ble_mode_enabled,
            "notification_uuids": [short_uuid(uuid) for uuid in notifying_uuids],
            "notification_count": len(notifying_uuids),
        })

        state.last_full_report_at = 0.0
        loop = asyncio.get_running_loop()
        while not state.stopped and client.is_connected:
            state.report_schedule_changed.clear()
            cycle_started = loop.time()
            fallback_uuids = [
                uuid for uuid in FAST_REPORT_UUIDS
                if uuid not in state.notifying_uuids
            ]
            fast_notifications_active = (
                state.report_interval <= report_interval_seconds(FAST_NOTIFICATION_MAX_MS)
                and all(uuid in state.notifying_uuids for uuid in SENSOR_NOTIFY_UUIDS)
            )
            full_report_due = (
                not fast_notifications_active
                and (
                    state.last_full_report_at <= 0
                    or cycle_started - state.last_full_report_at >= FULL_REPORT_INTERVAL_SECONDS
                )
            )
            characteristics = {}
            if full_report_due or fallback_uuids:
                characteristics = await collect_report_interruptible(
                    state,
                    None if full_report_due else fallback_uuids,
                )
            if fast_notifications_active:
                characteristics.update(
                    await collect_due_sensor_heartbeats(state, now=time.monotonic())
                )
            report_completed = loop.time()
            if full_report_due:
                state.last_full_report_at = report_completed
            if characteristics:
                device_id = decode_ascii(characteristics.get("ff10")) or state.device_id or expected_device_id
                if state.expected_device_id and device_id != state.expected_device_id:
                    raise RuntimeError(f"Connected to unexpected device id: {device_id}")
                emit_report(state, characteristics, getattr(device, "rssi", None))
                observed_ms = parse_u32_le(characteristics.get("ff1a"))
                if observed_ms is not None:
                    state.report_interval = report_interval_seconds(observed_ms)
                    await configure_sensor_notifications(state, observed_ms)

            if fast_notifications_active and not fallback_uuids:
                target_wait = min(
                    FULL_REPORT_INTERVAL_SECONDS,
                    next_sensor_heartbeat_wait_seconds(state),
                )
                wait_seconds = target_wait
            elif fallback_uuids:
                target_wait = state.report_interval
                wait_seconds = max(0.0, target_wait - (loop.time() - cycle_started))
            else:
                target_wait = max(
                    MIN_REPORT_INTERVAL_SECONDS,
                    FULL_REPORT_INTERVAL_SECONDS - (loop.time() - state.last_full_report_at),
                )
                wait_seconds = max(0.0, target_wait - (loop.time() - cycle_started))
            if wait_seconds <= 0:
                await asyncio.sleep(0)
                continue
            try:
                await asyncio.wait_for(state.report_schedule_changed.wait(), timeout=wait_seconds)
            except asyncio.TimeoutError:
                pass


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--device-id", default=DEVICE_TYPE)
    parser.add_argument("--scan-timeout", type=float, default=4.0)
    parser.add_argument("--report-interval", type=float, default=5.0)
    parser.add_argument("--scan-once", action="store_true")
    parser.add_argument("--scan-all", action="store_true")
    args = parser.parse_args()

    expected_device_id = "" if args.scan_all else args.device_id

    state = BridgeState(
        expected_device_id=expected_device_id,
        scan_timeout=args.scan_timeout,
        report_interval=args.report_interval,
    )

    def request_shutdown():
        state.stopped = True
        state.report_schedule_changed.set()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        with contextlib.suppress(NotImplementedError):
            loop.add_signal_handler(sig, request_shutdown)

    if args.scan_once:
        try:
            devices = await discover_candidates(
                expected_device_id,
                args.scan_timeout,
                emit_status=False,
                include_device_object=False,
            )
            emit({
                "type": "scan_result",
                "state": "done",
                "device_id": expected_device_id or None,
                "scan_timeout": args.scan_timeout,
                "devices": devices,
            })
        except Exception as exc:
            emit({
                "type": "error",
                "state": "error",
                "device_id": expected_device_id or None,
                "message": str(exc),
            })
            raise
        return

    emit({
        "type": "ready",
        "state": "ready",
        "device_id": expected_device_id or None,
        "service_uuid": SERVICE_UUID,
    })

    command_task = asyncio.create_task(command_loop(state))

    try:
        while not state.stopped:
            try:
                candidate = await find_candidate(state.expected_device_id, state.scan_timeout)
                if not candidate:
                    emit({
                        "type": "status",
                        "state": "scanning",
                        "message": f"No matching {state.expected_device_id} found yet",
                    })
                    await asyncio.sleep(1.5)
                    continue

                await stream_device(state, candidate)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                emit({
                    "type": "error",
                    "state": "error",
                    "device_id": state.device_id or state.expected_device_id,
                    "message": str(exc),
                })
            finally:
                if state.device_id:
                    emit({
                        "type": "disconnected",
                        "state": "disconnected",
                        "device_id": state.device_id,
                        "ble_name": state.ble_name,
                        "ble_address": state.ble_address,
                        "message": "BLE device disconnected",
                    })
                state.client = None
                state.notifying_uuids.clear()
                state.device_id = None
                state.ble_name = ""
                state.ble_address = ""
                await asyncio.sleep(1.0)
    finally:
        state.stopped = True
        command_task.cancel()
        with contextlib.suppress(asyncio.CancelledError, asyncio.TimeoutError):
            await asyncio.wait_for(command_task, timeout=2.0)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass

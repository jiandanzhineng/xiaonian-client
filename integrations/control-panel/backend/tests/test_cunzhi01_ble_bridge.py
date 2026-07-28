#!/usr/bin/env python3
import asyncio
import importlib.util
import os
from pathlib import Path
import unittest


BRIDGE_PATH = Path(os.environ.get(
    "CUNZHI_BLE_BRIDGE_PATH",
    Path(__file__).resolve().parents[1] / "inner-tools" / "cunzhi01_ble_bridge.py",
))
SPEC = importlib.util.spec_from_file_location("cunzhi01_ble_bridge", BRIDGE_PATH)
bridge = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(bridge)


class FakeCharacteristic:
    def __init__(self, uuid):
        self.uuid = uuid
        self.properties = ["write"]


class FakeService:
    uuid = bridge.SERVICE_UUID

    def __init__(self, characteristics):
        self.characteristics = characteristics


class FakeClient:
    def __init__(self):
        uuids = [bridge.MODE_UUID, *bridge.READ_UUID_BY_PROPERTY.values()]
        self.services = [FakeService([FakeCharacteristic(uuid) for uuid in dict.fromkeys(uuids)])]
        self.writes = []

    async def write_gatt_char(self, characteristic, payload, response=False):
        self.writes.append((characteristic.uuid, bytes(payload), response))


class FakeReadClient:
    def __init__(self, values=None, failures=None):
        self.values = values or {}
        self.failures = set(failures or [])
        self.reads = []

    async def read_gatt_char(self, uuid):
        self.reads.append(uuid)
        if uuid in self.failures:
            raise RuntimeError("read failed")
        return self.values[uuid]


class CunzhiBleBridgeProtocolTest(unittest.TestCase):
    def test_live_connection_enables_ble_mode(self):
        client = FakeClient()
        self.assertTrue(asyncio.run(bridge.enable_ble_mode(client)))
        self.assertEqual(client.writes, [(bridge.MODE_UUID, b"\x01", True)])

    def test_update_writes_only_supported_gatt_properties(self):
        client = FakeClient()
        written = asyncio.run(bridge.write_update_properties(client, {
            "method": "update",
            "power": 1,
            "pressure": 80,
        }))
        self.assertEqual(written, [bridge.READ_UUID_BY_PROPERTY["power"]])
        self.assertEqual(client.writes, [(
            bridge.READ_UUID_BY_PROPERTY["power"],
            b"\x01\x00\x00\x00",
            True,
        )])

    def test_update_without_writable_properties_is_rejected(self):
        client = FakeClient()
        with self.assertRaisesRegex(ValueError, "writable BLE property"):
            asyncio.run(bridge.write_update_properties(client, {
                "method": "update",
                "pressure": 80,
            }))
        self.assertEqual(client.writes, [])

    def test_sensor_heartbeat_interval_stays_inside_the_guard_freshness_window(self):
        self.assertEqual(bridge.sensor_heartbeat_interval_seconds(0.1), 0.3)
        self.assertEqual(bridge.sensor_heartbeat_interval_seconds(0.25), 0.75)
        self.assertEqual(bridge.sensor_heartbeat_interval_seconds(0.01), 0.25)
        self.assertEqual(bridge.sensor_heartbeat_interval_seconds(1.0), 0.75)

    def test_silent_subscribed_sensor_is_read_without_polling_its_fresh_peer(self):
        pressure_uuid, tiptoe_uuid = bridge.SENSOR_NOTIFY_UUIDS
        state = bridge.BridgeState("CUNZHI01", 4.0, 0.1)
        state.notifying_uuids = set(bridge.SENSOR_NOTIFY_UUIDS)
        state.last_sensor_report_at = {
            pressure_uuid: 9.95,
            tiptoe_uuid: 9.0,
        }
        state.client = FakeReadClient({tiptoe_uuid: b"\x00\x00\x00\x00"})

        characteristics = asyncio.run(
            bridge.collect_due_sensor_heartbeats(state, now=10.0)
        )

        self.assertEqual(characteristics, {"ff19": "00000000"})
        self.assertEqual(state.client.reads, [tiptoe_uuid])
        self.assertEqual(state.last_sensor_report_at[tiptoe_uuid], 10.0)
        self.assertEqual(
            bridge.due_sensor_heartbeat_uuids(state, now=10.1),
            [],
        )

    def test_failed_heartbeat_probe_is_throttled_without_faking_freshness(self):
        _, tiptoe_uuid = bridge.SENSOR_NOTIFY_UUIDS
        state = bridge.BridgeState("CUNZHI01", 4.0, 0.1)
        state.notifying_uuids = set(bridge.SENSOR_NOTIFY_UUIDS)
        state.last_sensor_report_at = {tiptoe_uuid: 9.0}
        state.client = FakeReadClient(failures={tiptoe_uuid})

        characteristics = asyncio.run(
            bridge.collect_due_sensor_heartbeats(state, now=10.0)
        )

        self.assertEqual(characteristics, {})
        self.assertEqual(state.last_sensor_report_at[tiptoe_uuid], 9.0)
        self.assertEqual(state.last_sensor_probe_at[tiptoe_uuid], 10.0)
        self.assertNotIn(
            tiptoe_uuid,
            bridge.due_sensor_heartbeat_uuids(state, now=10.1),
        )
        self.assertIn(
            tiptoe_uuid,
            bridge.due_sensor_heartbeat_uuids(state, now=10.31),
        )


if __name__ == "__main__":
    unittest.main()

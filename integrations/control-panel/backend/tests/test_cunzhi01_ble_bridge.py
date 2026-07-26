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


if __name__ == "__main__":
    unittest.main()

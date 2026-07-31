jest.mock('../services/deviceService', () => ({
  handleDeviceMessage: jest.fn(),
  markDeviceOffline: jest.fn(),
}));

jest.mock('child_process', () => {
  const { PassThrough } = require('stream');
  let pidSeed = 41000;
  const children = [];

  function createChild() {
    const handlers = {};
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const child = {
      pid: pidSeed++,
      killed: false,
      stdin,
      stdout,
      stderr,
      on(event, cb) {
        handlers[event] = handlers[event] || [];
        handlers[event].push(cb);
      },
      once(event, cb) {
        const wrapped = (...args) => {
          handlers[event] = (handlers[event] || []).filter((fn) => fn !== wrapped);
          cb(...args);
        };
        handlers[event] = handlers[event] || [];
        handlers[event].push(wrapped);
      },
      kill() {
        this.killed = true;
        (handlers.exit || []).forEach((fn) => fn(0, 'SIGTERM'));
      },
    };
    children.push(child);
    return child;
  }

  return {
    spawn: jest.fn(() => createChild()),
    spawnSync: jest.fn(() => ({ status: 0, stdout: '', stderr: '' })),
    __mockChildren: children,
  };
});

jest.mock('../services/logService', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const fs = require('fs');

describe('cunzhiBleService', () => {
  const originalJestWorker = process.env.JEST_WORKER_ID;
  const originalPlatform = process.platform;
  const realExistsSync = fs.existsSync.bind(fs);
  let bleService;
  let cp;
  let deviceService;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    Object.defineProperty(process, 'platform', { value: 'linux' });
    if (originalJestWorker === undefined) {
      delete process.env.JEST_WORKER_ID;
    } else {
      process.env.JEST_WORKER_ID = '';
    }
    jest.spyOn(fs, 'existsSync').mockImplementation((target) => {
      if (String(target).endsWith('cunzhi01_ble_bridge.py')) return true;
      return realExistsSync(target);
    });
    cp = require('child_process');
    deviceService = require('../services/deviceService');
    bleService = require('../services/cunzhiBleService');
  });

  afterEach(() => {
    try { bleService.stop(); } catch (_) {}
    jest.restoreAllMocks();
    Object.defineProperty(process, 'platform', { value: originalPlatform });
    if (originalJestWorker === undefined) {
      delete process.env.JEST_WORKER_ID;
    } else {
      process.env.JEST_WORKER_ID = originalJestWorker;
    }
  });

  it('keeps native Windows BLE disabled until its runtime is delivered', () => {
    bleService.stop();
    Object.defineProperty(process, 'platform', { value: 'win32' });
    jest.resetModules();
    cp = require('child_process');
    bleService = require('../services/cunzhiBleService');

    expect(bleService.start()).toMatchObject({
      enabled: false,
      running: false,
      state: 'disabled',
    });
    expect(cp.spawn).not.toHaveBeenCalled();
  });

  it('injects BLE reports into deviceService', async () => {
    const res = bleService.start();
    expect(res.enabled).toBe(true);
    expect(cp.spawn).toHaveBeenCalledTimes(1);

    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'report',
      device_id: 'CUNZHI01',
      device_type: 'CUNZHI01',
      ble_name: 'BLUFI_DEVICE',
      ble_address: 'AA-BB',
      connected: true,
      report_delay_ms: 5000,
      characteristics: {
        ff10: '43554e5a48493031',
        ff13: '20000000',
        ff14: '18000000',
        ff15: '01000000',
        ff18: '0000a042',
        ff19: '00002041',
        ff1a: '88130000',
      },
    })}\n`);

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(deviceService.handleDeviceMessage).toHaveBeenCalledTimes(1);
    const injected = deviceService.handleDeviceMessage.mock.calls[0][0];
    expect(injected.topic).toBe('/dpub/CUNZHI01');
    expect(JSON.parse(injected.text)).toMatchObject({
      method: 'report',
      device_type: 'CUNZHI01',
      transport: 'ble',
      report_delay_ms: 5000,
      ble_name: 'BLUFI_DEVICE',
      power: 32,
      voltage: 24,
      shock: 1,
      pressure: 80,
      pressure1: 10,
    });
  });

  it('supports verified BLE update writes for BLE devices', async () => {
    bleService.start();
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'report',
      device_id: 'CUNZHI01',
      device_type: 'CUNZHI01',
      ble_name: 'BLUFI_DEVICE',
      ble_address: 'AA-BB',
      connected: true,
      report_delay_ms: 5000,
      characteristics: { ff1a: '88130000' },
    })}\n`);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const chunks = [];
    child.stdin.on('data', (chunk) => chunks.push(String(chunk)));
    const result = bleService.publishDeviceMessage('CUNZHI01', {
      method: 'update',
      report_delay_ms: 250,
    });

    expect(result).toMatchObject({ ok: true, transport: 'ble', command: 'set_report_delay' });
    expect(chunks.join('')).toContain('"type":"set_report_delay"');

    const updateResult = bleService.publishDeviceMessage('CUNZHI01', {
      method: 'update',
      power: 255,
      voltage: 24,
      shock: 1,
    });

    expect(updateResult).toMatchObject({ ok: true, transport: 'ble', command: 'device_message' });
    expect(chunks.join('')).toContain('"type":"device_message"');
    expect(chunks.join('')).toContain('"message":{"method":"update","power":255,"voltage":24,"shock":1}');

    const blinkResult = bleService.publishDeviceMessage('CUNZHI01', {
      method: 'action',
      action: 'blink',
    });

    expect(blinkResult).toMatchObject({ ok: true, transport: 'ble', command: 'device_message' });
    expect(chunks.join('')).toContain('"message":{"method":"action","action":"blink"}');

    const gameUpdate = bleService.publishDeviceMessage('CUNZHI01', {
      method: 'update',
      game_mode: 1,
      game_duration: 60,
    });
    expect(gameUpdate).toMatchObject({ ok: true, transport: 'ble', command: 'device_message' });
    expect(chunks.join('')).toContain('"message":{"method":"update","game_mode":1,"game_duration":60}');
  });

  it('merges partial BLE state without presenting cached fields as fresh readback', async () => {
    bleService.start();
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'report',
      device_id: 'CUNZHI01',
      device_type: 'CUNZHI01',
      connected: true,
      characteristics: {
        ff13: '00000000',
        ff18: '0000a042',
      },
    })}\n`);
    await new Promise((resolve) => setTimeout(resolve, 20));
    deviceService.handleDeviceMessage.mockClear();

    child.stdout.write(`${JSON.stringify({
      type: 'report',
      device_id: 'CUNZHI01',
      device_type: 'CUNZHI01',
      connected: true,
      characteristics: { ff13: '21000000' },
    })}\n`);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const partial = JSON.parse(deviceService.handleDeviceMessage.mock.calls[0][0].text);
    expect(partial).toMatchObject({ power: 33 });
    expect(partial).not.toHaveProperty('pressure');
    expect(bleService.status().devices[0].characteristics).toMatchObject({
      ff13: '21000000',
      ff18: '0000a042',
    });
  });

  it('keeps live control in BLE mode and reserves Wi-Fi mode for explicit OTA preparation', () => {
    const bridgeSource = fs.readFileSync(
      bleService.getBridgeRuntimeConfig().scriptPath,
      'utf8',
    );
    expect(bridgeSource).toContain('async def enable_ble_mode(client):');
    expect(bridgeSource).toContain('await write_characteristic(client, MODE_UUID, bytes([1]))');
    expect(bridgeSource).toContain('ble_mode_enabled = await enable_ble_mode(client)');
    expect(bridgeSource).toContain('mode must be 0 (Wi-Fi) or 1 (BLE)');
    expect(bridgeSource).toContain('priority_uuids = await write_update_properties(state.client, message)');
    expect(bridgeSource).toContain('await write_characteristic(client, uuid, value.to_bytes(4, "little", signed=False))');
    expect(bridgeSource).toContain('observed_ms = parse_u32_le(characteristics.get("ff1a"))');
    expect(bridgeSource).toContain('state.report_interval = report_interval_seconds(ms)');
    expect(bridgeSource).toContain('state.report_schedule_changed.set()');
    expect(bridgeSource).toContain('await state.client.start_notify(uuid, on_notify)');
    expect(bridgeSource).toContain('await state.client.stop_notify(uuid)');
    expect(bridgeSource).toContain('milliseconds <= FAST_NOTIFICATION_MAX_MS');
    expect(bridgeSource).toContain('subscribe_property_notifications(state, BASE_NOTIFY_UUIDS)');
    expect(bridgeSource).toContain('not fast_notifications_active');
    expect(bridgeSource).toContain('fast_notifications_active and not fallback_uuids');
    expect(bridgeSource).toContain('if uuid not in state.notifying_uuids');
    expect(bridgeSource).toContain('None if full_report_due else fallback_uuids');
    expect(bridgeSource).toContain('target_wait = state.report_interval');
    expect(bridgeSource).toContain('target_wait - (loop.time() - cycle_started)');
    expect(bridgeSource).not.toContain('await asyncio.sleep(state.report_interval)');
  });

  it('exposes the BLE properties that are using notifications', async () => {
    bleService.start();
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'connected',
      device_id: 'CUNZHI01',
      device_type: 'CUNZHI01',
      connected: true,
      notification_uuids: ['ff12', 'ff18', 'ff19'],
    })}\n`);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(bleService.status().devices[0]).toMatchObject({
      deviceId: 'CUNZHI01',
      notificationUuids: ['ff12', 'ff18', 'ff19'],
    });
  });

  it('waits for BLE acknowledgement before preparing Wi-Fi OTA', async () => {
    bleService.start();
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'report',
      device_id: 'CUNZHI01',
      device_type: 'CUNZHI01',
      ble_name: 'BLUFI_DEVICE',
      ble_address: 'AA-BB',
      connected: true,
      report_delay_ms: 250,
      characteristics: { ff1a: 'fa000000' },
    })}\n`);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const chunks = [];
    child.stdin.on('data', (chunk) => chunks.push(String(chunk)));
    const preparation = bleService.prepareDeviceForWifiOta('CUNZHI01', { waitMs: 0 });
    await new Promise((resolve) => setTimeout(resolve, 5));

    const command = JSON.parse(chunks.join('').trim());
    expect(command).toMatchObject({
      type: 'set_mode',
      device_id: 'CUNZHI01',
      mode: 0,
    });

    child.stdout.write(`${JSON.stringify({
      type: 'write_ack',
      device_id: 'CUNZHI01',
      command: 'set_mode',
      request_id: command.request_id,
      mode: 0,
    })}\n`);

    await expect(preparation).resolves.toMatchObject({
      ok: true,
      command: 'set_mode',
      mode: 'wifi',
      waitMs: 1500,
    });
  });

  it('only claims BLE ownership while the live bridge is connected', async () => {
    expect(bleService.canHandleDevice('CUNZHI01')).toBe(false);
    expect(bleService.publishDeviceMessage('CUNZHI01', { method: 'update', power: 10 })).toBeNull();

    bleService.start();
    expect(bleService.canHandleDevice('CUNZHI01')).toBe(false);

    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'report',
      device_id: 'CUNZHI01',
      device_type: 'CUNZHI01',
      ble_name: 'BLUFI_DEVICE',
      ble_address: 'AA-BB',
      connected: true,
      report_delay_ms: 5000,
      characteristics: { ff1a: '88130000' },
    })}\n`);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(bleService.canHandleDevice('CUNZHI01')).toBe(true);

    bleService.stop();

    expect(bleService.canHandleDevice('CUNZHI01')).toBe(false);
    expect(bleService.publishDeviceMessage('CUNZHI01', { method: 'update', power: 10 })).toBeNull();
  });
});

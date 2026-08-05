'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { CHANNELS, createDesktopLifecycle } = require('../../electron/lifecycle');
const { createHarness } = require('./helpers');

describe('SillyTavern plugin installer IPC', () => {
  test('returns a cloneable cancellation result without invoking the installer', async () => {
    const harness = createHarness();
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    const handler = harness.ipcMain.handlers.get(CHANNELS.installSillyTavernPlugin);
    const result = await handler({ sender: {} }, 'C:\\renderer-must-not-control-this-path');

    assert.deepEqual(result, { ok: false, canceled: true });
    assert.equal(harness.calls.installs.length, 0);
    assert.doesNotThrow(() => structuredClone(result));
  });

  test('installs only into the directory chosen by the main-process dialog', async () => {
    const selected = 'D:\\SillyTavern';
    const installCalls = [];
    const dialog = {
      async showOpenDialog(_owner, options) {
        assert.deepEqual(options.properties, ['openDirectory']);
        return { canceled: false, filePaths: [selected] };
      },
    };
    const harness = createHarness({
      dialog,
      installPlugin(options) {
        installCalls.push(options);
        return {
          ok: true,
          serverTarget: `${selected}\\plugins\\st-iot-bridge`,
          config: { port: 8001, enableServerPlugins: true },
          serverHashes: { 'index.js': 'abc' },
        };
      },
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    const handler = harness.ipcMain.handlers.get(CHANNELS.installSillyTavernPlugin);
    const result = await handler({ sender: {} }, 'C:\\untrusted-renderer-path');

    assert.deepEqual(installCalls, [{
      sillyTavernDir: selected,
      sourceDir: 'C:\\XiaoNian\\resources\\integrations\\sillytavern',
    }]);
    assert.equal(result.ok, true);
    assert.equal(result.canceled, false);
    assert.equal(result.config.port, 8001);
    assert.equal(Object.getPrototypeOf(result), Object.prototype);
    assert.doesNotThrow(() => structuredClone(result));
  });

  test('returns a plain structured failure when the installer throws', async () => {
    const dialog = {
      async showOpenDialog() { return { canceled: false, filePaths: ['D:\\NotSillyTavern'] }; },
    };
    const harness = createHarness({
      dialog,
      installPlugin() {
        throw Object.assign(new Error('请选择有效目录'), { code: 'INVALID_SILLYTAVERN_DIR' });
      },
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    const result = await harness.ipcMain.handlers.get(CHANNELS.installSillyTavernPlugin)();
    assert.deepEqual(result, {
      ok: false,
      canceled: false,
      error: { code: 'INVALID_SILLYTAVERN_DIR', message: '请选择有效目录' },
    });
    assert.doesNotThrow(() => structuredClone(result));
  });
});

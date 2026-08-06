'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { describe, test } = require('node:test');
const path = require('node:path');
const {
  createElectronArguments,
  createFrontendEnvironment,
  createViteArguments,
  probeVite,
  viteConfig,
} = require('../../scripts/electron-dev');

function fakeGet(statusCode, body) {
  return (_url, callback) => {
    const request = new EventEmitter();
    request.setTimeout = () => request;
    request.destroy = () => {};
    process.nextTick(() => {
      const response = Readable.from([body]);
      response.statusCode = statusCode;
      callback(response);
    });
    return request;
  };
}

describe('Electron development launcher', () => {
  test('starts Vite through the canonical frontend configuration', () => {
    const args = createViteArguments('vite-cli.js');
    assert.deepEqual(args, ['vite-cli.js', '--config', viteConfig]);
    assert.equal(viteConfig, path.join(process.cwd(), 'frontend', 'vite.config.mjs'));
  });

  test('passes Electron debugging flags before the application path', () => {
    assert.deepEqual(
      createElectronArguments(['--remote-debugging-port=9224']),
      ['--remote-debugging-port=9224', process.cwd()],
    );
  });

  test('accepts only the XiaoNian document as Vite readiness', async () => {
    const document = '<!doctype html><title>小念</title><div id="app"></div>';
    assert.equal(await probeVite({ get: fakeGet(200, document) }), true);
    assert.equal(await probeVite({ get: fakeGet(404, document) }), false);
    assert.equal(await probeVite({ get: fakeGet(200, '<h1>another service</h1>') }), false);
  });

  test('does not expose backend credentials or endpoints to Vite', () => {
    const environment = createFrontendEnvironment({
      PATH: 'bin',
      TEMP: 'tmp',
      DEEPSEEK_API_KEY: 'not-forwarded',
      SERVICE_TOKEN: 'not-forwarded',
      CONTROL_PANEL_URL: 'http://127.0.0.1:5300',
      XIAONIAN_DATA_DIR: 'private-data',
    });
    assert.deepEqual(environment, { PATH: 'bin', TEMP: 'tmp', NODE_ENV: 'development' });
  });
});

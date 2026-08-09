'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const { Readable } = require('node:stream');
const { describe, test } = require('node:test');
const path = require('node:path');
const {
  DEVELOPMENT_INSTANCE_ENV,
  DEVELOPMENT_INSTANCE_HEADER,
  createElectronArguments,
  createFrontendEnvironment,
  createViteArguments,
  developmentElectronExitError,
  normalizeDevelopmentInstanceId,
  probeVite,
  signalChildren,
  viteConfig,
} = require('../../scripts/electron-dev');
const { DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE } = require('../../electron/processExitCodes');

const INSTANCE_ID = '123e4567-e89b-42d3-a456-426614174000';

function fakeGet(statusCode, body, headers = {}) {
  return (_url, callback) => {
    const request = new EventEmitter();
    request.setTimeout = () => request;
    request.destroy = () => {};
    process.nextTick(() => {
      const response = Readable.from([body]);
      response.statusCode = statusCode;
      response.headers = headers;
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
    const configSource = fs.readFileSync(viteConfig, 'utf8');
    assert.match(configSource, /strictPort:\s*true/);
    assert.match(configSource, /XIAONIAN_VITE_INSTANCE_ID/);
    assert.match(configSource, /X-XiaoNian-Dev-Instance/);
  });

  test('passes Electron debugging flags before the application path', () => {
    assert.deepEqual(
      createElectronArguments(['--remote-debugging-port=9224']),
      ['--remote-debugging-port=9224', process.cwd()],
    );
  });

  test('reports a competing Electron primary instead of treating it as a clean restart', () => {
    assert.equal(developmentElectronExitError(0), null);
    assert.equal(developmentElectronExitError(1), null);
    assert.match(
      developmentElectronExitError(DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE).message,
      /owns the development windows/,
    );
  });

  test('retries safe termination signals for children that have not exited', () => {
    const calls = [];
    const running = {
      exitCode: null,
      killed: false,
      kill(signal) { calls.push(signal); this.killed = true; return true; },
    };
    const exited = {
      exitCode: 0,
      kill() { throw new Error('exited child must not be signaled'); },
    };
    const children = new Set([running, exited]);

    assert.equal(signalChildren(children, 'SIGINT'), 1);
    assert.equal(signalChildren(children, 'SIGINT'), 1);
    assert.deepEqual(calls, ['SIGINT', 'SIGINT']);
  });

  test('accepts only the exact launcher-owned XiaoNian document as Vite readiness', async () => {
    const document = '<!doctype html><title>小念</title><div id="app"></div>';
    const ownedHeaders = { [DEVELOPMENT_INSTANCE_HEADER]: INSTANCE_ID };
    assert.equal(await probeVite({ get: fakeGet(200, document, ownedHeaders), expectedInstanceId: INSTANCE_ID }), true);
    assert.equal(await probeVite({ get: fakeGet(200, document), expectedInstanceId: INSTANCE_ID }), false);
    assert.equal(await probeVite({
      get: fakeGet(200, document, { [DEVELOPMENT_INSTANCE_HEADER]: '123e4567-e89b-42d3-b456-426614174000' }),
      expectedInstanceId: INSTANCE_ID,
    }), false);
    assert.equal(await probeVite({ get: fakeGet(404, document, ownedHeaders), expectedInstanceId: INSTANCE_ID }), false);
    assert.equal(await probeVite({
      get: fakeGet(200, '<h1>another service</h1>', ownedHeaders),
      expectedInstanceId: INSTANCE_ID,
    }), false);
    assert.equal(await probeVite({ get: fakeGet(200, document, ownedHeaders) }), false);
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

    const ownedEnvironment = createFrontendEnvironment({ PATH: 'bin' }, INSTANCE_ID);
    assert.deepEqual(ownedEnvironment, {
      PATH: 'bin',
      NODE_ENV: 'development',
      [DEVELOPMENT_INSTANCE_ENV]: INSTANCE_ID,
    });
    assert.equal(normalizeDevelopmentInstanceId(INSTANCE_ID.toUpperCase()), INSTANCE_ID);
    assert.throws(
      () => createFrontendEnvironment({}, 'bad\r\nX-Injected: true'),
      /UUID v4/,
    );
  });
});

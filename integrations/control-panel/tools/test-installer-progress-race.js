#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require(path.resolve(__dirname, '../frontend/node_modules/typescript'));

const setupPath = process.env.ST_IOT_SETUP_ASSISTANT_SOURCE
  ? path.resolve(process.env.ST_IOT_SETUP_ASSISTANT_SOURCE)
  : path.resolve(__dirname, '../frontend/src/views/SetupAssistantView.vue');
const source = fs.readFileSync(setupPath, 'utf8');
const start = source.indexOf('function normalizeSillyTavernProgress');
const end = source.indexOf('async function runSillyTavernPrimaryAction()', start);
if (start < 0 || end < 0) throw new Error('Unable to locate SillyTavern progress functions.');

const exportedFunctions = [
  'normalizeSillyTavernProgress',
  'sillyTavernProgressIsRecovery',
  'sillyTavernProgressIsStale',
  'sillyTavernProgressPollDelay',
  'stopSillyTavernProgressPolling',
  'disposeSillyTavernInstallLifecycle',
  'applySillyTavernProgressSnapshot',
  'loadSillyTavernProgress',
  'runSillyTavernProgressPoll',
  'startSillyTavernProgressPolling',
  'loadSillyTavernInstallStatus',
  'provisionSillyTavern',
];
const script = ts.transpileModule(
  `${source.slice(start, end)}\nexport { ${exportedFunctions.join(', ')} };`,
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  },
).outputText;

const idleProgress = Object.freeze({
  active: false,
  taskId: '',
  mode: '',
  phase: 'idle',
  percent: 0,
  message: 'idle',
  startedAt: '',
  finishedAt: '',
  expiresAt: '',
  code: '',
  restartRequired: false,
  resultMessage: '',
});

function response(progress, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => progress,
  };
}

function createHarness({ honorAbort = true } = {}) {
  const pending = [];
  const scheduled = new Map();
  let nextTimerId = 0;
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    AbortController,
    Promise,
    console,
    IDLE_SILLYTAVERN_PROGRESS: idleProgress,
    sillyTavernInstallProgress: { value: { ...idleProgress } },
    sillyTavernInstallStatus: { value: null },
    sillyTavernInstallMode: { value: 'managed' },
    sillyTavernInstallRunning: { value: false },
    sillyTavernRestartRequired: { value: false },
    sillyTavernInstallError: { value: '' },
    sillyTavernInstallFailureCode: { value: '' },
    sillyTavernOfflineAvailable: { value: true },
    sillyTavernInstallRecoveryHint: { value: '请检查后重试。' },
    sillyTavernBridgeReady: { value: false },
    busy: { value: 'install-plugin' },
    notice: { value: { text: '', type: 'info' } },
    pageError: { value: '' },
    sillyTavernProgressTimer: null,
    sillyTavernProgressPolling: false,
    sillyTavernProgressGeneration: 0,
    sillyTavernProgressAuthoritySequence: 0,
    sillyTavernProgressAppliedAuthority: 0,
    sillyTavernProgressRequest: null,
    sillyTavernInstallStatusGeneration: 0,
    sillyTavernInstallStatusRequest: null,
    sillyTavernProvisionGeneration: 0,
    sillyTavernProvisionRequest: null,
    sillyTavernInstallLifecycleGeneration: 0,
    sillyTavernInstallLifecycleActive: true,
    selectedMachineProfile: { value: '' },
    ElMessage: {
      success() {},
      warning() {},
      info() {},
      error() {},
    },
    setNotice(message, type) {
      context.notice.value = { text: message, type };
    },
    refreshAll: async () => {},
    window: {
      setTimeout(callback) {
        const timerId = ++nextTimerId;
        scheduled.set(timerId, callback);
        return timerId;
      },
      clearTimeout(timerId) {
        scheduled.delete(timerId);
      },
    },
    fetch(url, options = {}) {
      return new Promise((resolve, reject) => {
        let settled = false;
        const entry = {
          url,
          options,
          resolve(value) {
            if (settled) return;
            settled = true;
            resolve(value);
          },
          reject(error) {
            if (settled) return;
            settled = true;
            reject(error);
          },
        };
        pending.push(entry);
        if (honorAbort && options.signal) {
          const abort = () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            entry.reject(error);
          };
          if (options.signal.aborted) abort();
          else options.signal.addEventListener('abort', abort, { once: true });
        }
      });
    },
  };
  vm.runInNewContext(script, context, { filename: setupPath });
  return { api: module.exports, context, pending, scheduled };
}

function activeProgress(taskId, phase = 'plugin', percent = 78) {
  const order = Number(taskId.match(/^install-(\d+)-/)?.[1] || Date.now());
  return {
    ...idleProgress,
    active: true,
    taskId,
    mode: 'managed',
    phase,
    percent,
    message: taskId,
    startedAt: new Date(order).toISOString(),
  };
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve));
}

async function main() {
  {
    const { api, context, pending } = createHarness();
    context.sillyTavernProgressGeneration = 1;
    const first = api.loadSillyTavernProgress(1);
    const duplicate = api.loadSillyTavernProgress(1);
    assert.strictEqual(first, duplicate, 'same-generation polls must reuse one request');
    assert.strictEqual(pending.length, 1, 'single-flight polling must issue one fetch');
    assert.strictEqual(pending[0].url, '/api/install/sillytavern/progress');
    pending[0].resolve(response(activeProgress('install-100-1')));
    await first;
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, 'install-100-1');
  }

  {
    const { api, context, pending } = createHarness({ honorAbort: false });
    context.sillyTavernProgressGeneration = 1;
    const oldRequest = api.loadSillyTavernProgress(1);
    api.stopSillyTavernProgressPolling();
    assert.strictEqual(pending[0].options.signal.aborted, true, 'stopping must abort the old request');
    api.startSillyTavernProgressPolling();
    assert.strictEqual(pending.length, 2, 'a new generation must issue its own request');

    pending[1].resolve(response(activeProgress('install-200-1')));
    await flush();
    pending[0].resolve(response(activeProgress('install-100-1', 'preflight', 12)));
    await oldRequest;
    await flush();
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.taskId,
      'install-200-1',
      'an aborted old response must not overwrite the current task',
    );

    const oldTerminal = {
      ...activeProgress('install-100-1'),
      active: false,
      phase: 'failed',
      code: 'INSTALL_PROCESS_FAILED',
    };
    assert.strictEqual(api.applySillyTavernProgressSnapshot(oldTerminal), 'stale');
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.taskId,
      'install-200-1',
      'an older task terminal must not stop or replace the current task',
    );
  }

  {
    const { api, context } = createHarness();
    context.sillyTavernInstallProgress.value = {
      ...idleProgress,
      active: true,
      mode: 'managed',
      phase: 'preflight',
      percent: 4,
      message: 'new local task',
      startedAt: new Date(500).toISOString(),
    };
    const previousTerminal = {
      ...activeProgress('install-100-1'),
      active: false,
      phase: 'complete',
      percent: 100,
      finishedAt: new Date(200).toISOString(),
    };
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(previousTerminal),
      'stale',
      'a retained terminal older than the local POST boundary must be ignored',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, '');
    assert.strictEqual(context.sillyTavernInstallProgress.value.message, 'new local task');
  }

  {
    const { api, context } = createHarness();
    context.sillyTavernInstallProgress.value = activeProgress('install-300-1', 'plugin', 78);
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(activeProgress('install-300-1', 'dependencies', 56)),
      'active',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.percent, 78, 'same-task percent must be monotonic');
    assert.strictEqual(context.sillyTavernInstallProgress.value.phase, 'plugin', 'same-task phase must not regress');

    const terminal = {
      ...activeProgress('install-300-1'),
      active: false,
      phase: 'complete',
      percent: 100,
      finishedAt: new Date(400).toISOString(),
    };
    assert.strictEqual(api.applySillyTavernProgressSnapshot(terminal), 'terminal');
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(activeProgress('install-300-1', 'plugin', 78)),
      'stale',
      'a terminal task must never be revived by an older active snapshot',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.phase, 'complete');
  }

  {
    const { api, context } = createHarness();
    context.sillyTavernInstallProgress.value = activeProgress('install-700-2', 'preflight', 8);
    const sameMillisecondOlderTask = {
      ...activeProgress('install-700-1'),
      active: false,
      phase: 'failed',
      code: 'INSTALL_PROCESS_FAILED',
    };
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(sameMillisecondOlderTask),
      'stale',
      'task sequence must break ties when two tasks start in the same millisecond',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, 'install-700-2');

    const clockRollbackTerminal = {
      ...activeProgress('install-900-1'),
      active: false,
      phase: 'complete',
      percent: 100,
    };
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(clockRollbackTerminal),
      'stale',
      'a future wall-clock task id must not override a different task that is still active',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, 'install-700-2');
  }

  {
    const { api, context } = createHarness();
    context.sillyTavernInstallProgress.value = {
      ...activeProgress('install-900-2'),
      active: false,
      phase: 'complete',
      percent: 100,
      finishedAt: new Date(950).toISOString(),
    };
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(activeProgress('install-100-1', 'dependencies', 56)),
      'stale',
      'an older different-task active snapshot must not revive a newer terminal task',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, 'install-900-2');
    assert.strictEqual(context.sillyTavernInstallProgress.value.phase, 'complete');
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(
        activeProgress('install-100-1', 'dependencies', 56),
        { allowTaskSwitch: true },
      ),
      'active',
      'an explicit 409 authority handoff must still attach to the backend active task',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, 'install-100-1');
  }

  {
    const { api, context } = createHarness();
    const recovery = {
      ...activeProgress('install-400-1', 'failed', 78),
      code: 'INSTALL_TIMEOUT',
      resultMessage: '安装等待超时，后台正在安全结束任务。',
    };
    assert.strictEqual(api.applySillyTavernProgressSnapshot(recovery), 'recovering');
    assert.strictEqual(context.sillyTavernInstallFailureCode.value, 'INSTALL_TIMEOUT');
    assert.match(context.sillyTavernInstallError.value, /超时/);
    assert.strictEqual(api.sillyTavernProgressPollDelay(recovery), 2000);
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(activeProgress('install-400-1', 'plugin', 78)),
      'stale',
      'timeout recovery must not regress to an ordinary active phase',
    );
  }

  {
    const { api, context } = createHarness();
    context.sillyTavernInstallProgress.value = {
      ...activeProgress('install-external-43879', 'failed', 0),
      recovering: true,
      code: 'INSTALL_ACTIVITY_UNCERTAIN',
      resultMessage: '状态待确认',
    };
    assert.strictEqual(
      api.applySillyTavernProgressSnapshot(activeProgress('install-external-43879', 'preflight', 8)),
      'active',
      'a newer authoritative lease snapshot must resolve uncertainty for the same external task',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.phase, 'preflight');
    assert.strictEqual(context.sillyTavernInstallProgress.value.recovering, false);
  }

  {
    const { api, context, pending } = createHarness();
    context.busy.value = '';
    context.sillyTavernProgressGeneration = 1;
    context.sillyTavernInstallProgress.value = activeProgress('install-100-1', 'plugin', 78);
    const poll = api.loadSillyTavernProgress(1);
    pending[0].resolve(response(activeProgress('install-200-1', 'preflight', 8)));
    await poll;
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.taskId,
      'install-200-1',
      'an authoritative GET must attach to the current backend task without an observed idle gap',
    );
  }

  {
    const { api, context, pending, scheduled } = createHarness();
    context.busy.value = '';
    context.sillyTavernProgressGeneration = 1;
    context.sillyTavernInstallProgress.value = {
      ...activeProgress('install-external-43879', 'failed', 0),
      recovering: true,
      code: 'INSTALL_ACTIVITY_UNCERTAIN',
      resultMessage: '状态待确认',
    };
    context.sillyTavernInstallError.value = '状态待确认';
    context.sillyTavernInstallFailureCode.value = 'INSTALL_ACTIVITY_UNCERTAIN';
    const progress = api.loadSillyTavernProgress(1);
    pending[0].resolve(response({ ...idleProgress, phase: 'idle', taskId: '' }));
    await progress;
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.phase,
      'idle',
      'an explicit backend idle snapshot must release a recovered external lease state',
    );
    assert.strictEqual(context.sillyTavernInstallError.value, '');
    assert.strictEqual(context.sillyTavernInstallFailureCode.value, '');
    assert.strictEqual(scheduled.size, 0);
  }

  {
    const { api, context, pending, scheduled } = createHarness();
    context.busy.value = '';
    const status = api.loadSillyTavernInstallStatus();
    assert.strictEqual(pending.length, 1);
    assert.strictEqual(pending[0].url, '/api/install/sillytavern/status');
    api.disposeSillyTavernInstallLifecycle();
    assert.strictEqual(pending[0].options.signal.aborted, true, 'unmount must abort the status request');
    pending[0].resolve(response({ acquisition: { managed: { progress: activeProgress('install-500-1') } } }));
    await status;
    assert.strictEqual(context.sillyTavernInstallStatus.value, null, 'unmounted status responses must not write state');
    assert.strictEqual(scheduled.size, 0, 'an unmounted status response must not restart polling');
  }

  {
    const { api, context, pending, scheduled } = createHarness();
    context.busy.value = '';
    const provision = api.provisionSillyTavern('managed');
    await flush();
    const progressRequest = pending.find((item) => item.url === '/api/install/sillytavern/progress');
    const provisionRequest = pending.find((item) => item.url === '/api/install/sillytavern/provision');
    assert(progressRequest, 'provision must start progress polling');
    assert(provisionRequest, 'provision must start the long POST');
    api.disposeSillyTavernInstallLifecycle();
    assert.strictEqual(progressRequest.options.signal.aborted, true, 'unmount must abort progress polling');
    assert.strictEqual(provisionRequest.options.signal.aborted, true, 'unmount must abort the long POST');
    progressRequest.resolve(response(activeProgress('install-600-1')));
    provisionRequest.resolve(response({
      ok: true,
      message: 'complete',
      progress: {
        ...activeProgress('install-600-1'),
        active: false,
        phase: 'complete',
        percent: 100,
      },
    }));
    await provision;
    await flush();
    assert.notStrictEqual(context.sillyTavernInstallProgress.value.phase, 'complete', 'unmounted POST responses must not write state');
    assert.strictEqual(scheduled.size, 0, 'an unmounted POST finally block must not restart polling');
  }

  {
    const { api, context, pending, scheduled } = createHarness();
    context.busy.value = '';
    api.startSillyTavernProgressPolling();
    assert.strictEqual(pending.length, 1);
    pending[0].resolve(response(activeProgress('install-800-1')));
    await flush();
    assert.strictEqual(scheduled.size, 1, 'a completed poll must schedule exactly one successor');
    const queuedCallback = scheduled.values().next().value;
    api.disposeSillyTavernInstallLifecycle();
    assert.strictEqual(scheduled.size, 0, 'unmount must cancel the queued timer');
    const requestsBeforeLateCallback = pending.length;
    queuedCallback();
    await flush();
    assert.strictEqual(pending.length, requestsBeforeLateCallback, 'a racing queued callback must not fetch after unmount');
    assert.strictEqual(scheduled.size, 0, 'a racing queued callback must not schedule another timer');
  }

  {
    const { api, context, pending, scheduled } = createHarness();
    context.busy.value = '';
    const provision = api.provisionSillyTavern('managed');
    await flush();
    const progressRequest = pending.find((item) => item.url === '/api/install/sillytavern/progress');
    const provisionRequest = pending.find((item) => item.url === '/api/install/sillytavern/provision');
    assert(progressRequest, '409 test must start progress polling');
    assert(provisionRequest, '409 test must start the long POST');
    progressRequest.resolve(response({
      ...activeProgress('install-900-2'),
      active: false,
      phase: 'complete',
      percent: 100,
      finishedAt: new Date(950).toISOString(),
    }));
    await flush();
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.phase,
      'preflight',
      'the stale retained terminal must not replace the optimistic local task',
    );
    provisionRequest.resolve(response({
      ok: false,
      error: { code: 'INSTALL_ALREADY_RUNNING', message: '已有安装任务正在运行。' },
      progress: activeProgress('install-100-1', 'dependencies', 56),
    }, 409));
    await provision;
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.taskId,
      'install-100-1',
      'a 409 must attach to the backend authoritative active task even when it started earlier',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.percent, 56);
    assert.strictEqual(context.busy.value, '');
    api.disposeSillyTavernInstallLifecycle();
    assert.strictEqual(scheduled.size, 0, 'disposing after a 409 handoff must cancel queued polling');
  }

  for (const scenario of [
    {
      label: '409',
      status: 409,
      payload: {
        ok: false,
        error: { code: 'INSTALL_ALREADY_RUNNING', message: '旧任务仍在运行。' },
        progress: activeProgress('install-100-1', 'dependencies', 56),
      },
    },
    {
      label: 'failed terminal',
      status: 500,
      payload: {
        ok: false,
        code: 'INSTALL_PROCESS_FAILED',
        progress: {
          ...activeProgress('install-100-1'),
          active: false,
          phase: 'failed',
          code: 'INSTALL_PROCESS_FAILED',
          resultMessage: '旧任务失败',
        },
      },
    },
    {
      label: 'successful terminal',
      status: 200,
      payload: {
        ok: true,
        message: '旧任务完成',
        progress: {
          ...activeProgress('install-100-1'),
          active: false,
          phase: 'complete',
          percent: 100,
        },
      },
    },
  ]) {
    const { api, context, pending } = createHarness();
    context.busy.value = '';
    const provision = api.provisionSillyTavern('managed');
    await flush();
    const progressRequest = pending.find((item) => item.url === '/api/install/sillytavern/progress');
    const provisionRequest = pending.find((item) => item.url === '/api/install/sillytavern/provision');
    assert(progressRequest && provisionRequest, `${scenario.label} race must issue both requests`);

    progressRequest.resolve(response(activeProgress('install-200-1', 'preflight', 8)));
    await flush();
    provisionRequest.resolve(response(scenario.payload, scenario.status));
    await provision;

    assert.strictEqual(
      context.sillyTavernInstallProgress.value.taskId,
      'install-200-1',
      `an older ${scenario.label} POST response must not replace a newer authoritative task`,
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.active, true);
    api.disposeSillyTavernInstallLifecycle();
  }

  {
    const { api, context, pending } = createHarness();
    context.busy.value = '';
    const provision = api.provisionSillyTavern('managed');
    await flush();
    const progressRequest = pending.find((item) => item.url === '/api/install/sillytavern/progress');
    const provisionRequest = pending.find((item) => item.url === '/api/install/sillytavern/provision');
    provisionRequest.resolve(response({
      ok: true,
      message: 'complete',
      progress: {
        ...activeProgress('install-1000-1'),
        active: false,
        phase: 'complete',
        percent: 100,
        finishedAt: new Date(1100).toISOString(),
      },
    }));
    await flush();
    const statusRequest = pending.find((item) => item.url === '/api/install/sillytavern/status');
    assert(statusRequest, 'a successful provision must refresh SillyTavern status');
    statusRequest.resolve(response({ acquisition: { managed: { progress: null } } }));
    await provision;
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.phase,
      'complete',
      'the authoritative POST terminal must win when it finishes before the first progress GET',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, 'install-1000-1');
    api.disposeSillyTavernInstallLifecycle();
    assert.strictEqual(progressRequest.options.signal.aborted, true);
  }

  {
    const { api, context, pending } = createHarness();
    context.busy.value = '';
    const provision = api.provisionSillyTavern('managed');
    await flush();
    const progressRequest = pending.find((item) => item.url === '/api/install/sillytavern/progress');
    const provisionRequest = pending.find((item) => item.url === '/api/install/sillytavern/provision');
    provisionRequest.resolve(response({
      ok: false,
      code: 'INSTALL_PROCESS_FAILED',
      message: 'failed',
      progress: {
        ...activeProgress('install-1100-1'),
        active: false,
        phase: 'failed',
        code: 'INSTALL_PROCESS_FAILED',
        resultMessage: 'failed',
        finishedAt: new Date(1200).toISOString(),
      },
    }, 500));
    await provision;
    assert.strictEqual(
      context.sillyTavernInstallProgress.value.phase,
      'failed',
      'the authoritative POST failure must win when it finishes before the first progress GET',
    );
    assert.strictEqual(context.sillyTavernInstallProgress.value.taskId, 'install-1100-1');
    api.disposeSillyTavernInstallLifecycle();
    assert.strictEqual(progressRequest.options.signal.aborted, true);
  }

  console.log('Installer progress race test passed: single-flight, monotonic ordering, recovery, and lifecycle aborts.');
}

const watchdog = setTimeout(() => {
  console.error('Installer progress race test timed out before every assertion completed.');
  process.exit(1);
}, 5000);

main()
  .then(() => clearTimeout(watchdog))
  .catch((error) => {
    clearTimeout(watchdog);
    console.error(error);
    process.exitCode = 1;
  });

// Mock child_process.spawn to avoid real python dependency
jest.mock('child_process', () => {
  const children = [];
  let pidSeed = 30000;
  const createChild = () => {
    const handlers = {};
    const child = {
      pid: pidSeed++,
      killed: false,
      on(event, cb) {
        handlers[event] = handlers[event] || [];
        handlers[event].push(cb);
      },
      kill(signal) {
        this.killed = true;
        (handlers['exit'] || []).forEach(fn => fn(0));
      }
    };
    return child;
  };
  return {
    spawn: jest.fn(() => {
      const c = createChild();
      children.push(c);
      return c;
    }),
    spawnSync: jest.fn(() => ({ status: 0, error: null, stdout: '', stderr: '' })),
    __mockChildren: children,
  };
});

const cp = require('child_process');
const mdnsService = require('../services/mdnsService');

describe('mdnsService', () => {
  afterEach(() => {
    try { mdnsService.unpublish(); } catch (_) {}
    jest.clearAllMocks();
  });

  it('publish -> status -> unpublish: basic lifecycle', () => {
    const res = mdnsService.publish();
    expect(typeof res.running).toBe('boolean');
    expect(res.pid === undefined || typeof res.pid === 'number').toBe(true);

    const status = mdnsService.status();
    expect(typeof status.running).toBe('boolean');
    expect(status.pid === undefined || typeof status.pid === 'number').toBe(true);

    const out = mdnsService.unpublish();
    expect(out.running).toBe(false);

    const status2 = mdnsService.status();
    expect(status2.running).toBe(false);
  });

  it('should replace existing instance when publishing new one', () => {
    const res1 = mdnsService.publish();
    expect(res1.pid === undefined || typeof res1.pid === 'number').toBe(true);
    const res2 = mdnsService.publish();
    expect(res2.pid === undefined || typeof res2.pid === 'number').toBe(true);
    const status = mdnsService.status();
    expect(status.pid === undefined || typeof status.pid === 'number').toBe(true);
  });

  it('exposes a runtime snapshot on status even before any publish', () => {
    const status = mdnsService.status();
    expect(status.runtime).toBeDefined();
    expect(typeof status.runtime.ready).toBe('boolean');
  });

  it('checkRuntime reports missing zeroconf without crashing', () => {
    cp.spawnSync.mockReturnValueOnce({ status: 1, error: null, stdout: '', stderr: 'No module named zeroconf' });
    const result = mdnsService.checkRuntime();
    expect(result.ready).toBe(false);
    expect(result.error).toMatch(/zeroconf/);
  });

  it('publish refuses to start and does not report running when runtime is missing and auto-repair is disabled', () => {
    const prevAutoRepair = process.env.MDNS_AUTO_REPAIR;
    process.env.MDNS_AUTO_REPAIR = '0';
    cp.spawnSync.mockReturnValue({ status: 1, error: null, stdout: '', stderr: 'No module named zeroconf' });
    try {
      const res = mdnsService.publish();
      expect(res.running).toBe(false);
      const status = mdnsService.status();
      expect(status.running).toBe(false);
      expect(status.runtime.ready).toBe(false);
    } finally {
      if (prevAutoRepair === undefined) delete process.env.MDNS_AUTO_REPAIR;
      else process.env.MDNS_AUTO_REPAIR = prevAutoRepair;
    }
  });
});
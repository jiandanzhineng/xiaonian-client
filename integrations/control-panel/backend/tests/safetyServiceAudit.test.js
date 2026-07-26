jest.mock('fs', () => ({
  existsSync: jest.fn(() => false),
  mkdirSync: jest.fn(),
  readFileSync: jest.fn(() => ''),
  writeFileSync: jest.fn(),
  appendFileSync: jest.fn(),
}));

const fs = require('fs');
const safetyService = require('../services/safetyService');

describe('safetyService audit integrity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('preserves failed device confirmations instead of rewriting them as ok', () => {
    const record = safetyService.recordAudit({
      source: 'manual',
      deviceId: 'dev-1',
      action: 'stop',
      status: 'failed',
      note: '设备归零状态未确认',
    });

    expect(record.status).toBe('failed');
    expect(JSON.parse(fs.appendFileSync.mock.calls[0][1])).toMatchObject({
      deviceId: 'dev-1',
      action: 'stop',
      status: 'failed',
    });
  });

  it('still normalizes unsupported audit states to ok', () => {
    expect(safetyService.recordAudit({ status: 'unknown-state' }).status).toBe('ok');
  });
});

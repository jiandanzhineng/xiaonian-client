'use strict';

const turnControl = require('../services/aiTurnControlService');

describe('aiTurnControlService', () => {
  afterEach(() => {
    turnControl.__test.reset();
  });

  it('supersedes an older turn of the same kind and session', () => {
    const first = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'manual' });
    const second = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'manual' });

    expect(first.signal.aborted).toBe(true);
    expect(() => turnControl.assertTurnCurrent(first)).toThrow(expect.objectContaining({
      code: 'AI_TURN_CANCELLED',
    }));
    expect(turnControl.isTurnCurrent(second)).toBe(true);
    expect(second.generation).toBeGreaterThan(first.generation);
  });

  it('invalidates only the requested automatic source without cancelling manual chat', () => {
    const manual = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'manual' });
    const proactive = turnControl.beginTurn({
      sessionId: 'setup',
      deviceId: 'dev-a',
      kind: 'proactive',
      supersede: false,
    });

    const result = turnControl.invalidateTurns({
      sessionId: 'setup',
      kinds: ['proactive'],
      reason: 'proactive-disabled',
    });

    expect(result.invalidated).toBe(1);
    expect(proactive.signal.aborted).toBe(true);
    expect(turnControl.isTurnCurrent(manual)).toBe(true);
  });

  it('waits for invalidated turns to finish before a control handoff', async () => {
    const turn = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'manual' });
    turnControl.invalidateTurns({ sessionId: 'setup', reason: 'local-play-start' });

    let settled = false;
    const waiting = turnControl.waitForTurns({ sessionId: 'setup' }, { timeoutMs: 200 })
      .then((result) => {
        settled = true;
        return result;
      });

    await Promise.resolve();
    expect(settled).toBe(false);
    turnControl.finishTurn(turn);

    await expect(waiting).resolves.toMatchObject({ settled: true, remaining: 0 });
  });
});

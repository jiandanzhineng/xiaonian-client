const { EventEmitter } = require('events');
const { createBoundedSseWriter } = require('../utils/boundedSseWriter');

function makeResponse(writeResults = []) {
  const response = new EventEmitter();
  response.write = jest.fn(() => (writeResults.length ? writeResults.shift() : true));
  return response;
}

describe('bounded SSE writer', () => {
  it('writes every frame immediately for a healthy client', () => {
    const response = makeResponse();
    const writer = createBoundedSseWriter(response);

    writer.sendEvent('reading', { value: 1 }, 'reading:dev-a:sphincterPressure');
    writer.sendEvent('reading', { value: 2 }, 'reading:dev-a:sphincterPressure');
    writer.sendEvent('reading', { value: 3 }, 'reading:dev-a:sphincterPressure');

    expect(response.write).toHaveBeenCalledTimes(3);
    expect(response.write.mock.calls.map(([frame]) => frame)).toEqual([
      expect.stringContaining('"value":1'),
      expect.stringContaining('"value":2'),
      expect.stringContaining('"value":3'),
    ]);
    expect(writer.getState()).toEqual({ blocked: false, closed: false, pendingCount: 0 });
  });

  it('keeps only the latest reading while a slow client is backpressured', () => {
    const response = makeResponse([false, true]);
    const writer = createBoundedSseWriter(response);

    writer.sendEvent('snapshot', { ready: true }, 'snapshot');
    writer.sendEvent('reading', { value: 10 }, 'reading:dev-a:sphincterPressure');
    writer.sendEvent('reading', { value: 20 }, 'reading:dev-a:sphincterPressure');
    writer.sendEvent('reading', { value: 30 }, 'reading:dev-a:sphincterPressure');

    expect(response.write).toHaveBeenCalledTimes(1);
    expect(writer.getState()).toMatchObject({ blocked: true, pendingCount: 1 });

    response.emit('drain');

    expect(response.write).toHaveBeenCalledTimes(2);
    const resumedFrame = response.write.mock.calls[1][0];
    expect(resumedFrame).toContain('"value":30');
    expect(resumedFrame).not.toContain('"value":10');
    expect(resumedFrame).not.toContain('"value":20');
    expect(writer.getState()).toEqual({ blocked: false, closed: false, pendingCount: 0 });
  });

  it('bounds pending data and clears the drain listener on close', () => {
    const response = makeResponse([false]);
    const writer = createBoundedSseWriter(response, { maxPending: 3 });

    writer.sendEvent('snapshot', { ready: true }, 'snapshot');
    for (let index = 0; index < 20; index += 1) {
      writer.sendEvent('reading', { deviceId: `dev-${index}`, value: index }, `reading:dev-${index}:pressure`);
    }

    expect(writer.getState().pendingCount).toBe(3);
    expect(response.listenerCount('drain')).toBe(1);

    writer.close();

    expect(writer.getState()).toEqual({ blocked: true, closed: true, pendingCount: 0 });
    expect(response.listenerCount('drain')).toBe(0);
  });
});

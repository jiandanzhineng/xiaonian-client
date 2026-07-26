'use strict';

const DEFAULT_MAX_PENDING = 32;

function formatEvent(type, payload) {
  return `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
}

function createBoundedSseWriter(response, { maxPending = DEFAULT_MAX_PENDING, onError } = {}) {
  const pending = new Map();
  let blocked = false;
  let closed = false;
  let drainArmed = false;
  let sequence = 0;

  function handleError(error) {
    if (closed) return;
    closed = true;
    pending.clear();
    response.removeListener?.('drain', flush);
    drainArmed = false;
    if (typeof onError === 'function') onError(error);
  }

  function armDrain() {
    if (closed || drainArmed) return;
    drainArmed = true;
    response.once('drain', flush);
  }

  function writeFrame(frame) {
    if (closed) return false;
    try {
      const writable = response.write(frame);
      if (!writable) {
        blocked = true;
        armDrain();
      }
      return true;
    } catch (error) {
      handleError(error);
      return false;
    }
  }

  function trimPending() {
    const limit = Math.max(1, Number(maxPending) || DEFAULT_MAX_PENDING);
    while (pending.size > limit) {
      const readingKey = Array.from(pending.keys()).find((key) => key.startsWith('reading:'));
      pending.delete(readingKey || pending.keys().next().value);
    }
  }

  function queueFrame(key, frame) {
    const coalesceKey = String(key || `event:${sequence}`);
    pending.delete(coalesceKey);
    pending.set(coalesceKey, { key: coalesceKey, frame, sequence: sequence += 1 });
    trimPending();
  }

  function flush() {
    drainArmed = false;
    if (closed) return;
    blocked = false;

    const frames = Array.from(pending.values()).sort((a, b) => a.sequence - b.sequence);
    pending.clear();
    for (let index = 0; index < frames.length; index += 1) {
      if (!writeFrame(frames[index].frame)) return;
      if (blocked) {
        for (let rest = index + 1; rest < frames.length; rest += 1) {
          queueFrame(frames[rest].key, frames[rest].frame);
        }
        return;
      }
    }
  }

  function sendFrame(key, frame) {
    if (closed) return false;
    if (blocked) {
      queueFrame(key, frame);
      return true;
    }
    return writeFrame(frame);
  }

  function close() {
    if (closed) return;
    closed = true;
    pending.clear();
    response.removeListener?.('drain', flush);
    drainArmed = false;
  }

  return {
    close,
    sendComment(comment = 'hb', key = 'heartbeat') {
      return sendFrame(key, `: ${String(comment).replace(/[\r\n]+/g, ' ')}\n\n`);
    },
    sendEvent(type, payload, key = type) {
      return sendFrame(key, formatEvent(type, payload));
    },
    getState() {
      return { blocked, closed, pendingCount: pending.size };
    },
  };
}

module.exports = {
  DEFAULT_MAX_PENDING,
  createBoundedSseWriter,
  formatEvent,
};

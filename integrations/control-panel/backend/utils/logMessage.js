function toSerializableError(error) {
  if (!(error instanceof Error)) return error;
  const payload = {
    name: error.name,
    message: error.message,
  };
  if (error.code !== undefined) payload.code = error.code;
  if (error.cause !== undefined) payload.cause = error.cause;
  return payload;
}

function safeJsonStringify(value) {
  const seen = new WeakSet();
  return JSON.stringify(value, (_key, current) => {
    if (current instanceof Error) {
      return toSerializableError(current);
    }
    if (typeof current === 'object' && current !== null) {
      if (seen.has(current)) {
        return '[Circular]';
      }
      seen.add(current);
    }
    return current;
  });
}

function formatLogMessage(message) {
  if (typeof message === 'string') return message;
  if (message === undefined) return 'undefined';
  if (message === null) return 'null';
  if (message instanceof Error) {
    return `${message.name || 'Error'}: ${message.message || '未知错误'}`;
  }
  if (typeof message === 'object') {
    try {
      return safeJsonStringify(message);
    } catch (_error) {
      return '[Unserializable Object]';
    }
  }
  return String(message);
}

module.exports = {
  formatLogMessage,
  safeJsonStringify,
};

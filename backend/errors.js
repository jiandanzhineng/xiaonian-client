'use strict';

class XiaoNianError extends Error {
  constructor(code, message, status = 500, details = undefined) {
    super(message);
    this.name = 'XiaoNianError';
    this.code = code;
    this.status = status;
    if (details !== undefined) this.details = details;
  }
}

function asXiaoNianError(error, fallbackCode = 'INTERNAL_ERROR') {
  if (error instanceof XiaoNianError) return error;
  return new XiaoNianError(
    error?.code || fallbackCode,
    error?.message || String(error),
    Number(error?.status || error?.statusCode) || 500,
  );
}

module.exports = { XiaoNianError, asXiaoNianError };

'use strict';

const http = require('http');

function normalizeBackendUrl(input) {
  const url = new URL(String(input || 'http://127.0.0.1:5280'));
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
    throw new Error('XIAONIAN_BACKEND_URL must be a loopback HTTP URL');
  }
  url.pathname = url.pathname.replace(/\/+$/, '');
  url.search = '';
  url.hash = '';
  return url;
}

function targetFor(backendUrl, requestUrl = '/') {
  const base = normalizeBackendUrl(backendUrl);
  const relative = String(requestUrl || '/').startsWith('/') ? requestUrl : `/${requestUrl}`;
  const rawPath = relative.split(/[?#]/, 1)[0];
  for (const rawSegment of rawPath.split('/')) {
    let decoded = rawSegment;
    try {
      decoded = decodeURIComponent(decoded);
      decoded = decodeURIComponent(decoded);
    } catch (_) {
      throw new Error('Invalid proxy request path');
    }
    if (decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\')) {
      throw new Error('Proxy request path must stay under /api/tavern');
    }
  }
  return new URL(`/api/tavern${relative}`, base);
}

function unavailable(res, error) {
  if (res.destroyed) return;
  if (res.headersSent) return res.destroy(error);
  res.status(503).json({
    ok: false,
    error: {
      code: 'XIAONIAN_BACKEND_UNAVAILABLE',
      message: '小念客户端未启动或暂时不可用',
      cause: error?.code || 'connection',
    },
  });
}

function trustedRequestSource(req) {
  return req?.headers?.['x-st-source'] === 'sillytavern-hud'
    ? 'sillytavern-hud'
    : 'sillytavern-ai';
}

function createProxyHandler({ backendUrl = 'http://127.0.0.1:5280', timeoutMs = 5000 } = {}) {
  const normalized = normalizeBackendUrl(backendUrl).toString().replace(/\/$/, '');
  return function proxyXiaoNian(req, res) {
    let target;
    try { target = targetFor(normalized, req.url); } catch (error) { return unavailable(res, error); }
    const body = ['GET', 'HEAD'].includes(req.method) || req.body === undefined
      ? null
      : Buffer.from(JSON.stringify(req.body));
    const streaming = target.pathname.endsWith('/monitor-stream');
    let upstreamResponse = null;
    const upstream = http.request(target, {
      method: req.method,
      headers: {
        Accept: streaming ? 'text/event-stream' : 'application/json',
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': body.length } : {}),
        'X-ST-Source': trustedRequestSource(req),
      },
    }, (response) => {
      upstreamResponse = response;
      if (streaming) upstream.setTimeout(0);
      const headers = {};
      for (const key of ['content-type', 'cache-control']) if (response.headers[key]) headers[key] = response.headers[key];
      res.writeHead(response.statusCode || 502, headers);
      const abortDownstream = (error) => { if (!res.destroyed) res.destroy(error); };
      response.once('aborted', () => abortDownstream(new Error('XiaoNian backend response aborted')));
      response.once('error', abortDownstream);
      response.pipe(res);
    });
    upstream.setTimeout(timeoutMs, () => upstream.destroy(Object.assign(new Error('XiaoNian backend timeout'), { code: 'ETIMEDOUT' })));
    upstream.once('error', (error) => unavailable(res, error));
    res.once('close', () => {
      if (upstreamResponse && !upstreamResponse.destroyed) upstreamResponse.destroy();
      if (!upstream.destroyed) upstream.destroy();
    });
    if (body) upstream.end(body);
    else upstream.end();
  };
}

function requestStopAll({ backendUrl = 'http://127.0.0.1:5280', timeoutMs = 2000, reason = 'plugin-exit' } = {}) {
  const target = targetFor(backendUrl, '/stop');
  const payload = Buffer.from(JSON.stringify({ reason }));
  return new Promise((resolve, reject) => {
    const request = http.request(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length, 'X-ST-Source': 'sillytavern-plugin' },
    }, (response) => {
      let responseBody = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        responseBody += chunk;
        if (responseBody.length > 65536) response.destroy(Object.assign(new Error('stop-all response too large'), { code: 'STOP_ALL_INVALID_RESPONSE' }));
      });
      response.once('aborted', () => reject(Object.assign(new Error('stop-all response aborted'), { code: 'STOP_ALL_INVALID_RESPONSE' })));
      response.once('error', reject);
      response.on('end', () => {
        let parsed = null;
        try { parsed = responseBody ? JSON.parse(responseBody) : null; } catch (_) {}
        if (response.statusCode < 200 || response.statusCode >= 300 || parsed?.ok !== true) {
          return reject(Object.assign(new Error(`stop-all failed (${response.statusCode})`), { code: 'STOP_ALL_FAILED' }));
        }
        resolve({ ok: true });
      });
    });
    request.setTimeout(timeoutMs, () => request.destroy(Object.assign(new Error('stop-all timeout'), { code: 'ETIMEDOUT' })));
    request.on('error', reject);
    request.end(payload);
  });
}

module.exports = { createProxyHandler, normalizeBackendUrl, requestStopAll, targetFor };

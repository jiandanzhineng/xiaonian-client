#!/usr/bin/env node
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');

const host = process.env.ST_GATEWAY_HOST || '127.0.0.1';
const port = Number.parseInt(process.env.ST_GATEWAY_PORT || '5278', 10);
const stateDir = process.env.ST_GATEWAY_STATE_DIR || path.join(os.homedir(), '.st-iot-gateway');
const devicesFile = path.join(stateDir, 'devices.json');
const operationsFile = path.join(stateDir, 'operations.json');
const resetDemo = process.argv.includes('--reset-demo');
const stopTimers = new Map();

const DEVICE_DEFS = {
    'pwm-output': { kind: 'output', label: 'PWM Output', paramKey: 'value', min: 0, max: 255, step: 1 },
    'dc-motor': { kind: 'output', label: 'DC Motor', paramKey: 'value', min: 0, max: 255, step: 1 },
    servo: { kind: 'output', label: 'Servo', paramKey: 'value', min: 0, max: 180, step: 1 },
    TD01: { kind: 'output', label: 'TD01 Vibe', paramKey: 'value', min: 0, max: 255, step: 1 },
    PJ01: { kind: 'output', label: 'PJ01 Vibe', paramKey: 'value', min: 0, max: 255, step: 1 },
    OSR6: { kind: 'output', label: 'OSR6 Output', paramKey: 'value', min: 0, max: 255, step: 1 },
    DIANJI: { kind: 'shock', label: 'Shock Device', paramKey: 'voltage', min: 0, max: 100, step: 1 },
    CUNZHI01: { kind: 'shock', label: 'Shock Module', paramKey: 'voltage', min: 0, max: 100, step: 1 },
    ZIDONGSUO: { kind: 'lock', label: 'Lock Device' },
    QIYA: {
        kind: 'sensor',
        label: 'Pressure Sensor',
        fields: [
            { key: 'pressure', label: 'Pressure (kPa)', type: 'number', min: 0, max: 30, step: 0.1 },
            { key: 'temperature', label: 'Temperature (C)', type: 'number', min: 15, max: 45, step: 0.1 },
        ],
    },
    DZC01: {
        kind: 'sensor',
        label: 'Scale Sensor',
        fields: [
            { key: 'weight', label: 'Weight (g)', type: 'number', min: 0, max: 2000, step: 1 },
        ],
    },
    QTZ: {
        kind: 'sensor',
        label: 'Distance Sensor',
        fields: [
            { key: 'distance', label: 'Distance (mm)', type: 'number', min: 0, max: 500, step: 1 },
            { key: 'button0', label: 'Tiptoe Button', type: 'boolean' },
            { key: 'button1', label: 'Aux Button', type: 'boolean' },
        ],
    },
};

const DEMO_DEVICES = [
    { id: 'demo-vibe-1', type: 'TD01', displayName: 'Demo Vibe', online: true, mock: true, properties: { value: 0, power: 0 } },
    { id: 'demo-shock-1', type: 'DIANJI', displayName: 'Demo Shock', online: true, mock: true, properties: { voltage: 0, shock: false } },
    { id: 'demo-lock-1', type: 'ZIDONGSUO', displayName: 'Demo Lock', online: true, mock: true, properties: { locked: true, open: false } },
    { id: 'demo-pressure-1', type: 'QIYA', displayName: 'Demo Pressure Sensor', online: true, mock: true, properties: { pressure: 12, temperature: 26 } },
    { id: 'demo-scale-1', type: 'DZC01', displayName: 'Demo Scale', online: true, mock: true, properties: { weight: 500 } },
    { id: 'demo-tiptoe-1', type: 'QTZ', displayName: 'Demo Tiptoe Sensor', online: true, mock: true, properties: { distance: 40, button0: 0, button1: 0 } },
];

function ensureStateDir() {
    fs.mkdirSync(stateDir, { recursive: true });
}

function loadJson(filePath, fallback) {
    if (!fs.existsSync(filePath)) return fallback;
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
        return fallback;
    }
}

function saveJson(filePath, value) {
    fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function deviceDef(type) {
    return DEVICE_DEFS[type] || { kind: 'generic', label: type || 'Generic Device', paramKey: 'value', min: 0, max: 255, step: 1 };
}

function defaultDevices() {
    return DEMO_DEVICES.map((device) => ({
        ...device,
        properties: { ...device.properties },
        state: { ...device.properties },
        lastSeenAt: new Date().toISOString(),
    }));
}

function initDevices() {
    ensureStateDir();
    if (resetDemo || !fs.existsSync(devicesFile)) {
        const seeded = defaultDevices();
        saveJson(devicesFile, seeded);
        saveJson(operationsFile, []);
        return seeded;
    }
    return loadJson(devicesFile, defaultDevices()).map(normalizeLoadedDevice);
}

function normalizeLoadedDevice(device) {
    return {
        id: device.id || device.deviceId,
        type: device.type || 'pwm-output',
        displayName: device.displayName || device.name || device.id || device.deviceId,
        online: device.online !== false,
        mock: device.mock === true,
        properties: { ...(device.properties || device.state || {}) },
        state: { ...(device.state || device.properties || {}) },
        lastSeenAt: device.lastSeenAt || new Date().toISOString(),
        lastOperation: device.lastOperation || null,
    };
}

let devices = initDevices();
let operations = loadJson(operationsFile, []);

function persistDevices() {
    saveJson(devicesFile, devices);
}

function persistOperations() {
    saveJson(operationsFile, operations.slice(-200));
}

function snapshotDevice(device) {
    return {
        ...device,
        properties: { ...(device.properties || {}) },
        state: { ...(device.state || {}), ...(device.properties || {}) },
    };
}

function touchDevice(device) {
    device.lastSeenAt = new Date().toISOString();
    device.state = { ...(device.state || {}), ...(device.properties || {}) };
    return device;
}

function findDevice(id) {
    return devices.find((device) => device.id === id || device.deviceId === id) || null;
}

function coerceField(field, value) {
    if (field.type === 'boolean') {
        return value === true || value === 'true' || value === 1 || value === '1' ? 1 : 0;
    }
    const numeric = Number.parseFloat(value);
    if (!Number.isFinite(numeric)) return 0;
    const min = field.min !== undefined ? field.min : numeric;
    const max = field.max !== undefined ? field.max : numeric;
    return clamp(numeric, min, max);
}

function sanitizeProperties(type, incoming, current = {}) {
    const def = deviceDef(type);
    const next = { ...current };
    if (def.kind === 'sensor' && Array.isArray(def.fields)) {
        for (const field of def.fields) {
            if (incoming[field.key] !== undefined) {
                next[field.key] = coerceField(field, incoming[field.key]);
            }
        }
        return next;
    }
    for (const [key, value] of Object.entries(incoming || {})) {
        next[key] = value;
    }
    return next;
}

function upsertDevice(input) {
    const id = String(input.id || input.deviceId || '').trim();
    if (!id) return null;

    const existing = findDevice(id);
    const type = String(input.type || existing?.type || 'pwm-output').trim() || 'pwm-output';
    const next = {
        id,
        type,
        displayName: String(input.displayName || input.name || existing?.displayName || id).trim() || id,
        online: input.online !== undefined ? input.online !== false : existing?.online !== false,
        mock: input.mock !== undefined ? input.mock === true : existing?.mock === true,
        properties: sanitizeProperties(type, input.properties || input.state || {}, existing?.properties || {}),
        state: sanitizeProperties(type, input.properties || input.state || {}, existing?.state || {}),
        lastSeenAt: existing?.lastSeenAt || new Date().toISOString(),
        lastOperation: existing?.lastOperation || null,
    };

    touchDevice(next);
    if (existing) {
        Object.assign(existing, next);
        return existing;
    }
    devices.push(next);
    return next;
}

function recordOperation(device, operation, params, source = 'api') {
    operations.push({
        id: device.id,
        type: device.type,
        operation,
        params,
        source,
        at: new Date().toISOString(),
    });
}

function clearStopTimer(deviceId) {
    const timer = stopTimers.get(deviceId);
    if (timer) {
        clearTimeout(timer);
        stopTimers.delete(deviceId);
    }
}

function stopOperationFor(device) {
    return deviceDef(device.type).kind === 'lock' ? 'unlock' : 'stop';
}

function applyOperation(device, operation, params = {}) {
    const def = deviceDef(device.type);
    const props = { ...(device.properties || {}) };

    if (def.kind === 'shock') {
        if (operation === 'start') {
            const voltage = clamp(Number(params.voltage || 0), def.min, def.max);
            props.voltage = voltage;
            props.shock = voltage > 0;
        }
        if (operation === 'stop') {
            props.voltage = 0;
            props.shock = false;
        }
    } else if (def.kind === 'lock') {
        if (operation === 'lock') {
            props.locked = true;
            props.open = false;
        }
        if (operation === 'unlock') {
            props.locked = false;
            props.open = true;
        }
    } else if (def.kind === 'sensor') {
        Object.assign(props, sanitizeProperties(device.type, params, props));
    } else {
        if (operation === 'start') {
            const value = clamp(Number(params[def.paramKey] ?? params.value ?? 0), def.min, def.max);
            props[def.paramKey] = value;
            props.value = value;
            props.power = value;
        }
        if (operation === 'stop') {
            props[def.paramKey] = 0;
            props.value = 0;
            props.power = 0;
        }
    }

    device.properties = props;
    device.state = { ...props };
    device.lastOperation = { operation, params, at: new Date().toISOString() };
    touchDevice(device);
}

function performOperation(device, operation, params = {}, source = 'api') {
    clearStopTimer(device.id);
    applyOperation(device, operation, params);
    recordOperation(device, operation, params, source);
    persistDevices();
    persistOperations();
    return snapshotDevice(device);
}

function pulseDevice(device, params = {}, durationMs = 500, source = 'ui-pulse') {
    const def = deviceDef(device.type);
    if (!['output', 'shock', 'generic'].includes(def.kind)) return null;

    const safeDurationMs = clamp(Number(durationMs || 500), 50, 10000);
    const activeDevice = performOperation(device, 'start', params, source);
    stopTimers.set(device.id, setTimeout(() => {
        const current = findDevice(device.id);
        if (!current) return;
        performOperation(current, stopOperationFor(current), {}, 'auto-stop');
        stopTimers.delete(device.id);
    }, safeDurationMs));
    return { device: activeDevice, durationMs: safeDurationMs };
}

function resetDemoState() {
    devices = defaultDevices();
    operations = [];
    for (const [deviceId, timer] of stopTimers.entries()) {
        clearTimeout(timer);
        stopTimers.delete(deviceId);
    }
    persistDevices();
    persistOperations();
    return devices.map(snapshotDevice);
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
}

function htmlPage() {
    const deviceDefs = JSON.stringify(DEVICE_DEFS).replaceAll('</', '<\\/');
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ST IoT Gateway Console</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #f3ece3;
      --panel: rgba(255, 252, 246, 0.92);
      --panel-strong: #fffaf2;
      --ink: #221d18;
      --muted: #706257;
      --line: #d7c7b6;
      --line-strong: #c4ab8c;
      --accent: #aa4d22;
      --accent-2: #15736f;
      --danger: #b4372e;
      --shadow: 0 18px 40px rgba(85, 57, 31, 0.10);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font: 14px/1.45 "SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, monospace;
      color: var(--ink);
      background:
        radial-gradient(circle at top left, rgba(193, 123, 61, 0.18), transparent 28%),
        radial-gradient(circle at right 20%, rgba(39, 119, 112, 0.16), transparent 26%),
        linear-gradient(180deg, #f7f0e5, #efe6d8 44%, #ece6dc);
      min-height: 100vh;
    }
    main {
      width: min(1280px, calc(100vw - 32px));
      margin: 24px auto 40px;
    }
    .hero, .panel {
      background: var(--panel);
      border: 1px solid rgba(151, 122, 92, 0.24);
      border-radius: 24px;
      box-shadow: var(--shadow);
      backdrop-filter: blur(8px);
    }
    .hero {
      padding: 24px;
      display: grid;
      gap: 18px;
    }
    .hero-top {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      align-items: flex-start;
      flex-wrap: wrap;
    }
    h1 {
      margin: 0;
      font-size: clamp(28px, 4vw, 42px);
      line-height: 1.05;
      letter-spacing: -0.04em;
    }
    .lede {
      margin: 8px 0 0;
      color: var(--muted);
      max-width: 720px;
    }
    .hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .pill, .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 999px;
      border: 1px solid rgba(151, 122, 92, 0.22);
      background: rgba(255, 250, 242, 0.8);
      color: var(--ink);
      font-size: 12px;
    }
    .status-pill.online { color: #115953; border-color: rgba(21, 115, 111, 0.28); }
    .status-pill.offline { color: #7f281f; border-color: rgba(180, 55, 46, 0.26); }
    .metrics {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .metric {
      padding: 14px;
      border-radius: 18px;
      background: linear-gradient(180deg, rgba(255, 251, 245, 0.94), rgba(247, 239, 228, 0.9));
      border: 1px solid rgba(151, 122, 92, 0.16);
    }
    .metric-label { color: var(--muted); font-size: 12px; }
    .metric-value { margin-top: 6px; font-size: 28px; font-weight: 700; letter-spacing: -0.04em; }
    .actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    button, select, input, textarea {
      font: inherit;
    }
    button {
      border: 0;
      border-radius: 14px;
      padding: 10px 14px;
      background: linear-gradient(180deg, #b95a2d, #9f461e);
      color: white;
      cursor: pointer;
      transition: transform 140ms ease, opacity 140ms ease, box-shadow 140ms ease;
      box-shadow: 0 10px 24px rgba(159, 70, 30, 0.22);
    }
    button:hover { transform: translateY(-1px); }
    button.secondary {
      background: linear-gradient(180deg, #23827d, #156964);
      box-shadow: 0 10px 24px rgba(21, 105, 100, 0.18);
    }
    button.ghost {
      color: var(--ink);
      background: rgba(255, 251, 245, 0.84);
      border: 1px solid rgba(151, 122, 92, 0.26);
      box-shadow: none;
    }
    button.danger {
      background: linear-gradient(180deg, #c14f45, #a63b33);
      box-shadow: 0 10px 24px rgba(166, 59, 51, 0.18);
    }
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }
    .layout {
      margin-top: 18px;
      display: grid;
      grid-template-columns: minmax(0, 2.2fr) minmax(320px, 0.9fr);
      gap: 18px;
      align-items: start;
    }
    .left-stack, .right-stack {
      display: grid;
      gap: 18px;
    }
    .panel {
      padding: 18px;
    }
    .panel h2, .panel h3 {
      margin: 0 0 10px;
      font-size: 17px;
    }
    .panel-copy {
      color: var(--muted);
      margin-bottom: 14px;
    }
    .device-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 14px;
    }
    .device-card {
      border-radius: 20px;
      padding: 16px;
      background: linear-gradient(180deg, rgba(255,255,255,0.92), rgba(247, 239, 228, 0.82));
      border: 1px solid rgba(151, 122, 92, 0.16);
      display: grid;
      gap: 12px;
    }
    .device-head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: start;
    }
    .device-name {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.03em;
    }
    .device-sub {
      color: var(--muted);
      font-size: 12px;
      margin-top: 2px;
    }
    .device-tags {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .tag {
      font-size: 11px;
      padding: 5px 8px;
      border-radius: 999px;
      background: rgba(255, 248, 238, 0.9);
      border: 1px solid rgba(151, 122, 92, 0.18);
      color: var(--muted);
    }
    .tag.hot { color: #8f2d22; border-color: rgba(180, 55, 46, 0.28); }
    .tag.cool { color: #115953; border-color: rgba(21, 115, 111, 0.24); }
    .props {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .prop {
      padding: 8px 10px;
      border-radius: 14px;
      background: rgba(245, 235, 221, 0.9);
      font-size: 12px;
    }
    .control-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .control-grid.single {
      grid-template-columns: 1fr;
    }
    label {
      display: grid;
      gap: 6px;
      color: var(--muted);
      font-size: 12px;
    }
    input, select, textarea {
      width: 100%;
      border-radius: 12px;
      border: 1px solid rgba(151, 122, 92, 0.24);
      background: rgba(255, 252, 247, 0.95);
      color: var(--ink);
      padding: 10px 12px;
      outline: none;
    }
    input[type="checkbox"] {
      width: 16px;
      height: 16px;
      padding: 0;
    }
    .inline-check {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 44px;
      padding: 10px 12px;
      border: 1px solid rgba(151, 122, 92, 0.24);
      border-radius: 12px;
      background: rgba(255, 252, 247, 0.95);
      color: var(--ink);
    }
    .card-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .hint {
      color: var(--muted);
      font-size: 12px;
    }
    .history {
      display: grid;
      gap: 10px;
      max-height: 560px;
      overflow: auto;
      padding-right: 4px;
    }
    .history-item {
      border-radius: 16px;
      padding: 12px;
      background: linear-gradient(180deg, rgba(255,255,255,0.92), rgba(248, 240, 230, 0.82));
      border: 1px solid rgba(151, 122, 92, 0.16);
    }
    .history-head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 6px;
      font-size: 12px;
      color: var(--muted);
    }
    .history-op {
      color: var(--ink);
      font-size: 13px;
      font-weight: 700;
    }
    .empty {
      padding: 18px;
      border-radius: 16px;
      background: rgba(247, 239, 228, 0.66);
      color: var(--muted);
      text-align: center;
    }
    .footer-note {
      margin-top: 18px;
      color: var(--muted);
      font-size: 12px;
      text-align: center;
    }
    .toast-wrap {
      position: fixed;
      right: 18px;
      bottom: 18px;
      display: grid;
      gap: 10px;
      z-index: 50;
    }
    .toast {
      min-width: 240px;
      max-width: min(420px, calc(100vw - 36px));
      padding: 12px 14px;
      border-radius: 16px;
      color: white;
      box-shadow: 0 16px 32px rgba(34, 29, 24, 0.22);
      animation: toast-in 160ms ease;
    }
    .toast.ok { background: linear-gradient(180deg, #23827d, #156964); }
    .toast.error { background: linear-gradient(180deg, #c14f45, #a63b33); }
    @keyframes toast-in {
      from { transform: translateY(10px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    @media (max-width: 980px) {
      .layout { grid-template-columns: 1fr; }
      .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      main { width: min(100vw - 18px, 100%); margin-top: 12px; }
      .hero, .panel { border-radius: 18px; }
      .metrics { grid-template-columns: 1fr; }
      .control-grid { grid-template-columns: 1fr; }
      .hero-top { flex-direction: column; }
    }
  </style>
</head>
<body>
  <main>
    <section class="hero">
      <div class="hero-top">
        <div>
          <h1>ST IoT Gateway Console</h1>
          <p class="lede">
            This page is now the local control surface for the gateway on <code>${escapeHtml(`http://${host}:${port}`)}</code>.
            You can test output devices, tweak demo sensors, register a real device shell, and inspect recent operations before the bridge is enabled inside SillyTavern.
          </p>
        </div>
        <div class="hero-meta">
          <span class="status-pill" id="gateway-status">Checking gateway...</span>
          <span class="pill" id="updated-at">Waiting for first refresh</span>
        </div>
      </div>
      <div class="metrics">
        <div class="metric"><div class="metric-label">Devices</div><div class="metric-value" id="metric-devices">0</div></div>
        <div class="metric"><div class="metric-label">Online</div><div class="metric-value" id="metric-online">0</div></div>
        <div class="metric"><div class="metric-label">Output Devices</div><div class="metric-value" id="metric-output">0</div></div>
        <div class="metric"><div class="metric-label">Sensors</div><div class="metric-value" id="metric-sensors">0</div></div>
      </div>
      <div class="actions">
        <button type="button" onclick="refreshAll()">Refresh</button>
        <button type="button" class="secondary" onclick="seedDemo()">Reset Demo Devices</button>
      </div>
    </section>

    <section class="layout">
      <div class="left-stack">
        <section class="panel">
          <h2>Devices</h2>
          <p class="panel-copy">
            Output cards can fire pulses immediately. Sensor cards let you edit live properties so you can exercise the bridge before the real Bluetooth hardware is online.
          </p>
          <div class="device-grid" id="device-grid"></div>
        </section>
      </div>

      <div class="right-stack">
        <section class="panel">
          <h3>Register Device</h3>
          <p class="panel-copy">
            When your real device ID appears later, drop it here to replace the demo slot or to stage a real device record before wiring Bluetooth discovery.
          </p>
          <div class="control-grid">
            <label>Device ID
              <input id="new-device-id" placeholder="real-device-id">
            </label>
            <label>Type
              <select id="new-device-type"></select>
            </label>
            <label style="grid-column: 1 / -1;">Display Name
              <input id="new-device-name" placeholder="Bedroom Vibe">
            </label>
          </div>
          <div class="card-actions" style="margin-top: 12px;">
            <button type="button" onclick="saveDevice()">Save Device</button>
          </div>
          <p class="hint" style="margin-top: 10px;">
            Saved devices live in <code>${escapeHtml(stateDir)}</code>. You can delete demo devices once a real one is ready.
          </p>
        </section>

        <section class="panel">
          <h3>Recent Activity</h3>
          <div class="history" id="history-list"></div>
        </section>
      </div>
    </section>

    <p class="footer-note">
      Gateway state is stored in <code>${escapeHtml(stateDir)}</code>. The SillyTavern bridge is still safest with <code>IOT_ENABLED=false</code> until you verify the stop path against the real device.
    </p>
  </main>

  <div class="toast-wrap" id="toast-wrap"></div>

  <script>
    const DEVICE_DEFS = ${deviceDefs};
    const STATE = { health: null, devices: [], operations: [] };

    function slug(value) {
      return String(value).replace(/[^a-zA-Z0-9_-]/g, '_');
    }

    function deviceDef(type) {
      return DEVICE_DEFS[type] || { kind: 'generic', label: type || 'Generic Device', paramKey: 'value', min: 0, max: 255, step: 1 };
    }

    async function api(path, options = {}) {
      const response = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
      });
      const text = await response.text();
      const data = text ? JSON.parse(text) : null;
      if (!response.ok) {
        throw new Error(data && data.error ? data.error : 'Request failed');
      }
      return data;
    }

    function toast(message, kind = 'ok') {
      const wrap = document.getElementById('toast-wrap');
      const node = document.createElement('div');
      node.className = 'toast ' + kind;
      node.textContent = message;
      wrap.appendChild(node);
      setTimeout(() => {
        node.style.opacity = '0';
        node.style.transform = 'translateY(8px)';
        setTimeout(() => node.remove(), 180);
      }, 2200);
    }

    function prettyTime(iso) {
      if (!iso) return 'Never';
      const date = new Date(iso);
      return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleTimeString();
    }

    function renderMetrics() {
      const devices = STATE.devices;
      const online = devices.filter(device => device.online !== false);
      const outputs = devices.filter(device => ['output', 'shock', 'lock', 'generic'].includes(deviceDef(device.type).kind));
      const sensors = devices.filter(device => deviceDef(device.type).kind === 'sensor');
      document.getElementById('metric-devices').textContent = String(devices.length);
      document.getElementById('metric-online').textContent = String(online.length);
      document.getElementById('metric-output').textContent = String(outputs.length);
      document.getElementById('metric-sensors').textContent = String(sensors.length);
    }

    function renderStatus() {
      const node = document.getElementById('gateway-status');
      if (STATE.health && STATE.health.ok) {
        node.className = 'status-pill online';
        node.textContent = 'Gateway online at 127.0.0.1:5278';
      } else {
        node.className = 'status-pill offline';
        node.textContent = 'Gateway offline';
      }
      document.getElementById('updated-at').textContent = 'Updated ' + new Date().toLocaleTimeString();
    }

    function renderDeviceFormOptions() {
      const select = document.getElementById('new-device-type');
      select.innerHTML = Object.keys(DEVICE_DEFS).map(type => {
        const def = deviceDef(type);
        return '<option value="' + type + '">' + def.label + ' (' + type + ')</option>';
      }).join('');
    }

    function renderProperties(device) {
      const props = device.properties || {};
      const entries = Object.entries(props);
      if (!entries.length) return '<div class="empty">No properties yet</div>';
      return '<div class="props">' + entries.map(([key, value]) =>
        '<span class="prop"><strong>' + key + ':</strong> ' + String(value) + '</span>'
      ).join('') + '</div>';
    }

    function renderSensorEditor(device, cardId, def) {
      const fields = def.fields || [];
      return '<div class="control-grid">' + fields.map(field => {
        const inputId = cardId + '-' + field.key;
        if (field.type === 'boolean') {
          const checked = Number(device.properties?.[field.key] || 0) > 0 ? 'checked' : '';
          return '<label>' + field.label +
            '<div class="inline-check"><input type="checkbox" id="' + inputId + '" ' + checked + '><span>Enabled</span></div>' +
          '</label>';
        }
        const value = device.properties?.[field.key] ?? field.min ?? 0;
        return '<label>' + field.label +
          '<input id="' + inputId + '" type="number" min="' + (field.min ?? 0) + '" max="' + (field.max ?? 1000) + '" step="' + (field.step ?? 1) + '" value="' + value + '">' +
        '</label>';
      }).join('') + '</div>' +
      '<div class="card-actions"><button type="button" class="secondary" onclick="updateSensor(\\'' + device.id + '\\')">Update Sensor</button></div>';
    }

    function renderOutputEditor(device, cardId, def) {
      const isShock = def.kind === 'shock';
      const paramKey = def.paramKey || 'value';
      const current = Number(device.properties?.[paramKey] || 0);
      const valueLabel = isShock ? 'Voltage' : 'Intensity';
      return '<div class="control-grid">' +
        '<label>' + valueLabel +
          '<input id="' + cardId + '-value" type="number" min="' + (def.min ?? 0) + '" max="' + (def.max ?? 255) + '" step="' + (def.step ?? 1) + '" value="' + current + '">' +
        '</label>' +
        '<label>Pulse Duration (ms)' +
          '<input id="' + cardId + '-duration" type="number" min="50" max="10000" step="50" value="600">' +
        '</label>' +
      '</div>' +
      '<div class="card-actions">' +
        '<button type="button" onclick="pulseDevice(\\'' + device.id + '\\')">Pulse</button>' +
        '<button type="button" class="ghost" onclick="stopDevice(\\'' + device.id + '\\')">Stop</button>' +
      '</div>';
    }

    function renderLockEditor(device) {
      const locked = device.properties?.locked !== false;
      return '<div class="card-actions">' +
        '<button type="button" onclick="setLock(\\'' + device.id + '\\', true)">Lock</button>' +
        '<button type="button" class="secondary" onclick="setLock(\\'' + device.id + '\\', false)">Unlock</button>' +
        '<span class="hint">' + (locked ? 'Currently locked' : 'Currently unlocked') + '</span>' +
      '</div>';
    }

    function renderDeviceCard(device) {
      const def = deviceDef(device.type);
      const cardId = 'device-' + slug(device.id);
      const tags = [
        '<span class="tag ' + (device.online !== false ? 'cool' : 'hot') + '">' + (device.online !== false ? 'online' : 'offline') + '</span>',
        '<span class="tag">' + def.kind + '</span>',
        '<span class="tag">' + (device.mock ? 'demo' : 'real') + '</span>',
      ];
      const active = Number(device.properties?.value || device.properties?.power || device.properties?.voltage || 0) > 0 || device.properties?.shock === true;
      if (active) {
        tags.push('<span class="tag hot">active</span>');
      }

      let controls = '<div class="empty">No inline controls for this device type yet.</div>';
      if (def.kind === 'sensor') controls = renderSensorEditor(device, cardId, def);
      if (def.kind === 'output' || def.kind === 'shock' || def.kind === 'generic') controls = renderOutputEditor(device, cardId, def);
      if (def.kind === 'lock') controls = renderLockEditor(device);

      return '<article class="device-card">' +
        '<div class="device-head">' +
          '<div><div class="device-name">' + (device.displayName || device.id) + '</div><div class="device-sub">' + device.type + ' · ' + device.id + '</div></div>' +
          '<div class="device-tags">' + tags.join('') + '</div>' +
        '</div>' +
        renderProperties(device) +
        controls +
        '<div class="card-actions">' +
          '<button type="button" class="ghost" onclick="toggleDeviceStatus(\\'' + device.id + '\\', ' + (device.online === false ? 'true' : 'false') + ')">' + (device.online === false ? 'Mark Online' : 'Mark Offline') + '</button>' +
          '<button type="button" class="ghost" onclick="deleteDevice(\\'' + device.id + '\\')">Delete</button>' +
        '</div>' +
        '<div class="hint">Last seen: ' + prettyTime(device.lastSeenAt) + '</div>' +
      '</article>';
    }

    function renderDevices() {
      const grid = document.getElementById('device-grid');
      if (!STATE.devices.length) {
        grid.innerHTML = '<div class="empty">No devices available yet.</div>';
        return;
      }
      grid.innerHTML = STATE.devices.map(renderDeviceCard).join('');
    }

    function renderHistory() {
      const list = document.getElementById('history-list');
      if (!STATE.operations.length) {
        list.innerHTML = '<div class="empty">No operations yet.</div>';
        return;
      }
      list.innerHTML = STATE.operations.map(entry => (
        '<div class="history-item">' +
          '<div class="history-head"><span>' + prettyTime(entry.at) + '</span><span>' + (entry.source || 'api') + '</span></div>' +
          '<div class="history-op">' + entry.operation + ' · ' + entry.id + '</div>' +
          '<div class="hint">' + entry.type + '</div>' +
          '<pre style="margin:8px 0 0; white-space:pre-wrap;">' + JSON.stringify(entry.params || {}, null, 2) + '</pre>' +
        '</div>'
      )).join('');
    }

    async function refreshAll() {
      try {
        const [health, devices, opPayload] = await Promise.all([
          api('/api/health'),
          api('/api/devices'),
          api('/api/operations'),
        ]);
        STATE.health = health;
        STATE.devices = devices;
        STATE.operations = opPayload.operations || [];
        renderStatus();
        renderMetrics();
        renderDevices();
        renderHistory();
      } catch (error) {
        document.getElementById('gateway-status').className = 'status-pill offline';
        document.getElementById('gateway-status').textContent = 'Gateway offline';
        toast(error.message || 'Refresh failed', 'error');
      }
    }

    function deviceById(id) {
      return STATE.devices.find(device => device.id === id);
    }

    async function pulseDevice(id) {
      const device = deviceById(id);
      if (!device) return;
      const def = deviceDef(device.type);
      const cardId = 'device-' + slug(id);
      const value = Number(document.getElementById(cardId + '-value').value || 0);
      const durationMs = Number(document.getElementById(cardId + '-duration').value || 600);
      const body = def.kind === 'shock'
        ? { voltage: value, durationMs }
        : { value, durationMs };
      await api('/api/devices/' + encodeURIComponent(id) + '/pulse', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      toast('Pulse sent to ' + id);
      await refreshAll();
    }

    async function stopDevice(id) {
      const device = deviceById(id);
      if (!device) return;
      const def = deviceDef(device.type);
      const operation = def.kind === 'lock' ? 'unlock' : 'stop';
      await api('/api/devices/' + encodeURIComponent(id) + '/operations/' + operation, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      toast('Stopped ' + id);
      await refreshAll();
    }

    async function setLock(id, shouldLock) {
      await api('/api/devices/' + encodeURIComponent(id) + '/operations/' + (shouldLock ? 'lock' : 'unlock'), {
        method: 'POST',
        body: JSON.stringify({}),
      });
      toast((shouldLock ? 'Locked ' : 'Unlocked ') + id);
      await refreshAll();
    }

    async function updateSensor(id) {
      const device = deviceById(id);
      if (!device) return;
      const def = deviceDef(device.type);
      const cardId = 'device-' + slug(id);
      const properties = {};
      for (const field of def.fields || []) {
        const input = document.getElementById(cardId + '-' + field.key);
        if (!input) continue;
        properties[field.key] = field.type === 'boolean' ? (input.checked ? 1 : 0) : Number(input.value || 0);
      }
      await api('/api/devices/' + encodeURIComponent(id) + '/properties', {
        method: 'POST',
        body: JSON.stringify({ properties }),
      });
      toast('Updated sensor ' + id);
      await refreshAll();
    }

    async function toggleDeviceStatus(id, online) {
      await api('/api/devices/' + encodeURIComponent(id) + '/status', {
        method: 'POST',
        body: JSON.stringify({ online }),
      });
      toast((online ? 'Marked online: ' : 'Marked offline: ') + id);
      await refreshAll();
    }

    async function deleteDevice(id) {
      await api('/api/devices/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('Deleted ' + id);
      await refreshAll();
    }

    async function seedDemo() {
      await api('/api/demo/reset', { method: 'POST', body: JSON.stringify({}) });
      toast('Demo devices reset');
      await refreshAll();
    }

    async function saveDevice() {
      const id = document.getElementById('new-device-id').value.trim();
      const type = document.getElementById('new-device-type').value;
      const displayName = document.getElementById('new-device-name').value.trim();
      if (!id) {
        toast('Device ID is required', 'error');
        return;
      }
      await api('/api/devices', {
        method: 'POST',
        body: JSON.stringify({ id, type, displayName, mock: false, online: true }),
      });
      toast('Saved device ' + id);
      document.getElementById('new-device-id').value = '';
      document.getElementById('new-device-name').value = '';
      await refreshAll();
    }

    renderDeviceFormOptions();
    refreshAll();
    setInterval(refreshAll, 4000);
  </script>
</body>
</html>`;
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
    res.type('html').send(htmlPage());
});

app.get('/api/health', (req, res) => {
    res.json({
        ok: true,
        host,
        port,
        stateDir,
        devices: devices.length,
        mockDevices: devices.filter((device) => device.mock).length,
    });
});

app.get('/api/devices', (req, res) => {
    res.json(devices.map(snapshotDevice));
});

app.get('/api/operations', (req, res) => {
    res.json({ ok: true, operations: operations.slice(-50).reverse() });
});

app.post('/api/demo/reset', (req, res) => {
    res.json({ ok: true, devices: resetDemoState() });
});

app.post('/api/devices', (req, res) => {
    const device = upsertDevice(req.body || {});
    if (!device) {
        return res.status(400).json({ ok: false, error: 'id and type are required' });
    }
    persistDevices();
    res.json({ ok: true, device: snapshotDevice(device) });
});

app.delete('/api/devices/:id', (req, res) => {
    const index = devices.findIndex((device) => device.id === req.params.id || device.deviceId === req.params.id);
    if (index === -1) {
        return res.status(404).json({ ok: false, error: 'Device not found' });
    }
    clearStopTimer(devices[index].id);
    const [removed] = devices.splice(index, 1);
    persistDevices();
    recordOperation(removed, 'delete', {}, 'ui');
    persistOperations();
    res.json({ ok: true, id: removed.id });
});

app.post('/api/devices/:id/status', (req, res) => {
    const device = findDevice(req.params.id);
    if (!device) {
        return res.status(404).json({ ok: false, error: 'Device not found' });
    }
    device.online = req.body?.online !== false;
    touchDevice(device);
    persistDevices();
    recordOperation(device, 'set-online', { online: device.online }, 'ui');
    persistOperations();
    res.json({ ok: true, device: snapshotDevice(device) });
});

app.post('/api/devices/:id/properties', (req, res) => {
    const device = findDevice(req.params.id);
    if (!device) {
        return res.status(404).json({ ok: false, error: 'Device not found' });
    }
    const incoming = (req.body && (req.body.properties || req.body.state || req.body)) || {};
    device.properties = sanitizeProperties(device.type, incoming, device.properties || {});
    device.state = { ...device.properties };
    touchDevice(device);
    persistDevices();
    recordOperation(device, 'set-properties', incoming, 'ui');
    persistOperations();
    res.json({ ok: true, device: snapshotDevice(device) });
});

app.post('/api/devices/:id/pulse', (req, res) => {
    const device = findDevice(req.params.id);
    if (!device) {
        return res.status(404).json({ ok: false, error: 'Device not found' });
    }

    const def = deviceDef(device.type);
    if (!['output', 'shock', 'generic'].includes(def.kind)) {
        return res.status(400).json({ ok: false, error: 'Pulse is only supported for output devices' });
    }

    const durationMs = Number(req.body?.durationMs || 500);
    const paramKey = def.kind === 'shock' ? 'voltage' : (def.paramKey || 'value');
    const rawValue = req.body?.[paramKey] ?? req.body?.value ?? 0;
    const value = clamp(Number(rawValue || 0), def.min ?? 0, def.max ?? 255);
    const params = { [paramKey]: value };
    const result = pulseDevice(device, params, durationMs, 'ui-pulse');
    res.json({ ok: true, ...result });
});

app.post('/api/devices/:id/operations/:op', (req, res) => {
    const device = findDevice(req.params.id);
    if (!device) {
        return res.status(404).json({ ok: false, error: 'Device not found' });
    }

    const params = (req.body && req.body.params) || req.body || {};
    const current = performOperation(device, req.params.op, params);
    res.json({ ok: true, id: current.id, operation: req.params.op, params, device: current });
});

app.listen(port, host, () => {
    console.log(`[st-iot-gateway] Listening on http://${host}:${port}`);
    console.log(`[st-iot-gateway] State dir: ${stateDir}`);
    console.log(`[st-iot-gateway] Devices: ${devices.length}`);
});

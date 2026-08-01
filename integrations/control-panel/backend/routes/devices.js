const express = require('express');
const router = express.Router();
const deviceService = require('../services/deviceService');
const nicknameService = require('../services/nicknameService');
const firmwareOtaService = require('../services/firmwareOtaService');
const controllerHubService = require('../services/controllerHubService');
const reportingService = require('../services/reportingService');
const outputSafetyService = require('../services/outputSafetyService');
const { sendError } = require('../utils/http');
const { createBoundedSseWriter } = require('../utils/boundedSseWriter');
const logger = require('../utils/logger');

function operationControlIntent(operationKey) {
  if (operationKey === 'start') return { kind: 'start', channel: 'device-output', stopOperation: 'stop' };
  if (operationKey === 'lock') return { kind: 'start', channel: 'lock', stopOperation: 'unlock' };
  if (operationKey === 'stop' || operationKey === 'unlock') return { kind: 'stop', channel: operationKey === 'unlock' ? 'lock' : 'device-output' };
  return { kind: 'neutral', channel: '' };
}

function capabilityControlIntent(capability, action, input = {}) {
  if (capability === 'strength' && action === 'set') {
    return Number(input.value) > 0
      ? { kind: 'start', channel: 'strength', stopAction: 'stop', stopInput: {} }
      : { kind: 'stop', channel: 'strength' };
  }
  if (capability === 'strength' && action === 'stop') return { kind: 'stop', channel: 'strength' };
  if (capability === 'shock' && action === 'start') return { kind: 'start', channel: 'shock', stopAction: 'stop', stopInput: {} };
  if (capability === 'shock' && action === 'stop') return { kind: 'stop', channel: 'shock' };
  if (capability === 'lock' && action === 'setOpen') {
    return input.open
      ? { kind: 'stop', channel: 'lock' }
      : { kind: 'start', channel: 'lock', stopAction: 'setOpen', stopInput: { open: true } };
  }
  return { kind: 'neutral', channel: '' };
}

function acquireControl(req, res, deviceId, detail) {
  const acquired = controllerHubService.acquireControl(req, {
    action: detail,
    detail,
    deviceId,
  });
  if (acquired.ok) return acquired;
  res.status(409).json({
    error: {
      code: 'CONTROLLER_IN_USE',
      message: `设备正在由${acquired.conflict?.label || '另一个控制端'}控制，请先停止当前输出`,
    },
    owner: acquired.conflict,
  });
  return null;
}

function releaseControlWhenIdle(deviceId) {
  if (!outputSafetyService.hasPendingDevice(deviceId)) controllerHubService.releaseDevice(deviceId);
}

function reportingLeaseId(req) {
  const value = String(req.body?.leaseId || '').trim();
  return /^[A-Za-z0-9._:-]{1,96}$/.test(value) ? value : '';
}

// MQTT 设备探测：向设备发送 MQTT 探测消息，等待设备响应后自动注册
router.post('/probe-mqtt', async (req, res) => {
  try {
    const deviceId = String(req.body?.deviceId || '').trim();
    if (!deviceId) {
      return sendError(res, 'DEVICE_ID_REQUIRED', '请输入设备 ID', 400);
    }

    const timeoutMs = Math.max(1000, Math.min(15000, Number(req.body?.timeoutMs) || 5000));
    const result = await deviceService.probeMqttDeviceExistence(deviceId, { timeoutMs });

    if (result.found) {
      return res.json({
        ok: true,
        found: true,
        device: result.device,
        msgId: result.msgId,
        receivedAt: result.receivedAt,
      });
    }

    return res.json({
      ok: true,
      found: false,
      deviceId,
      msgId: result.msgId,
      timeoutMs,
    });
  } catch (e) {
    sendError(res, 'DEVICE_PROBE_FAILED', e.message || String(e), e.status || 500);
  }
});

// 查询设备列表
router.get('/', (req, res) => {
  try {
    const rows = deviceService.listDevicesForApi();
    res.json(rows);
  } catch (e) {
    sendError(res, 'DEVICE_LIST_FAILED', e.message || String(e), 500);
  }
});

// 清空所有设备（注意顺序，避免与 :id 冲突）
router.delete('/all', (req, res) => {
  try {
    deviceService.clearDevices();
    res.json({ ok: true });
  } catch (e) {
    sendError(res, 'DEVICE_CLEAR_FAILED', e.message || String(e), 500);
  }
});

function getBatchFirmwareDevices(scope = 'online') {
  const rows = deviceService.listDevicesForApi();
  if (scope === 'all') return rows;
  return rows.filter((device) => device.connected);
}

// 批量查询设备固件信息
router.get('/firmware/batch', async (req, res) => {
  try {
    const scope = req.query.scope === 'all' ? 'all' : 'online';
    const devices = getBatchFirmwareDevices(scope);
    const firmwareList = await firmwareOtaService.getLatestFirmwareForDevices(devices);

    res.json({
      scope,
      checkedAt: new Date().toISOString(),
      total: devices.length,
      devices: devices.map((device, index) => ({
        device,
        firmware: firmwareList[index],
        status: firmwareOtaService.getOtaStatus(device.id),
      })),
    });
  } catch (e) {
    sendError(res, e.code || 'FIRMWARE_BATCH_FAILED', e.message || String(e), e.status || 500);
  }
});

// 批量下发更新到最新版本的 OTA 指令
router.post('/firmware/batch/update-latest', async (req, res) => {
  try {
    const deviceIds = Array.isArray(req.body?.deviceIds) ? req.body.deviceIds : [];
    const uniqueIds = [...new Set(deviceIds.map((id) => String(id || '').trim()).filter(Boolean))];

    if (uniqueIds.length === 0) {
      return sendError(res, 'DEVICE_IDS_REQUIRED', '请提供需要升级的设备列表', 400);
    }

    const devices = [];
    const missing = [];
    for (const id of uniqueIds) {
      const device = deviceService.getDeviceById(id);
      if (device) devices.push(device);
      else missing.push(id);
    }

    const result = await firmwareOtaService.updateDevicesToLatest(devices, {
      force: !!req.body?.force,
    });

    const missingResults = missing.map((id) => ({
      deviceId: id,
      ok: false,
      skipped: false,
      failed: true,
      error: {
        code: 'DEVICE_NOT_FOUND',
        message: '设备不存在',
        status: 404,
      },
    }));

    res.json({
      ...result,
      results: [...result.results, ...missingResults],
      missing: missingResults,
      failedCount: result.failedCount + missing.length,
    });
  } catch (e) {
    sendError(res, e.code || 'FIRMWARE_BATCH_UPDATE_FAILED', e.message || String(e), e.status || 500);
  }
});

// 对已是最新固件版本的在线设备下发指示灯闪烁动作
router.post('/firmware/batch/blink-latest', async (req, res) => {
  try {
    const devices = getBatchFirmwareDevices('online');
    const result = await firmwareOtaService.blinkLatestDevices(
      devices,
      (deviceId, action) => deviceService.publishDeviceAction(deviceId, action)
    );

    res.json(result);
  } catch (e) {
    sendError(res, e.code || 'FIRMWARE_BATCH_BLINK_FAILED', e.message || String(e), e.status || 500);
  }
});

// 批量设备 OTA 状态流
router.get('/firmware/batch/status-stream', (req, res) => {
  try {
    const ids = String(req.query.ids || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    const uniqueIds = [...new Set(ids)];

    if (uniqueIds.length === 0) {
      return sendError(res, 'DEVICE_IDS_REQUIRED', '请提供需要订阅的设备列表', 400);
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control'
    });

    const writeStatus = (status) => {
      res.write(`event: status\n`);
      res.write(`data: ${JSON.stringify(status)}\n\n`);
    };

    const unsubscribes = [];
    for (const id of uniqueIds) {
      const device = deviceService.getDeviceById(id);
      if (!device) continue;
      writeStatus(firmwareOtaService.getOtaStatus(id));
      unsubscribes.push(firmwareOtaService.onOtaStatus(id, writeStatus));
    }

    const cleanup = () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
    req.on('close', cleanup);
    req.on('error', cleanup);
  } catch (e) {
    sendError(res, 'FIRMWARE_BATCH_STATUS_STREAM_FAILED', e.message || String(e), 500);
  }
});

// 查询设备详情
router.get('/:id', (req, res) => {
  try {
    const id = req.params.id;
    const dev = deviceService.getDeviceForApi(id);
    if (!dev) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
    res.json(dev);
  } catch (e) {
    sendError(res, 'DEVICE_DETAIL_FAILED', e.message || String(e), 500);
  }
});

// 更新设备元数据（例如名称），并通知设备
router.patch('/:id', (req, res) => {
  try {
    const id = req.params.id;
    const patch = req.body || {};
    const dev = deviceService.updateDeviceMeta(id, patch);
    if (!dev) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
    try {
      deviceService.notifyDeviceUpdate(id, patch);
    } catch (e) {
      return sendError(res, 'MQTT_CLIENT_PUBLISH_FAILED', e.message || String(e), 500);
    }
    res.json(deviceService.toApiDevice(dev));
  } catch (e) {
    sendError(res, 'DEVICE_UPDATE_FAILED', e.message || String(e), 500);
  }
});

// 设置设备昵称
router.post('/:id/nickname', (req, res) => {
  try {
    const id = req.params.id;
    const { nickname } = req.body;
    
    // 我们允许给还未连接的设备设置昵称，但为了保持一致性，最好确认设备存在
    const dev = deviceService.getDeviceById(id);
    if (!dev) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
    
    nicknameService.setNickname(id, nickname);
    res.json(deviceService.toApiDevice(dev));
  } catch (e) {
    sendError(res, 'SET_NICKNAME_FAILED', e.message || String(e), 500);
  }
});

// 获取设备可用的最新 OTA 固件信息
router.get('/:id/firmware/latest', async (req, res) => {
  try {
    const id = req.params.id;
    const device = deviceService.getDeviceById(id);
    if (!device) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);

    const result = await firmwareOtaService.getLatestFirmwareForDevice(device);
    res.json(result);
  } catch (e) {
    sendError(res, e.code || 'FIRMWARE_LATEST_FAILED', e.message || String(e), e.status || 500);
  }
});

// 查询设备 OTA 状态
router.get('/:id/firmware/status', (req, res) => {
  try {
    const id = req.params.id;
    const device = deviceService.getDeviceById(id);
    if (!device) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);

    res.json(firmwareOtaService.getOtaStatus(id));
  } catch (e) {
    sendError(res, 'FIRMWARE_STATUS_FAILED', e.message || String(e), 500);
  }
});

// 下发更新到最新版本的 OTA 指令
router.post('/:id/firmware/update-latest', async (req, res) => {
  try {
    const id = req.params.id;
    const device = deviceService.getDeviceById(id);
    if (!device) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);

    const result = await firmwareOtaService.updateDeviceToLatest(device, {
      force: !!req.body?.force,
    });
    res.json(result);
  } catch (e) {
    sendError(res, e.code || 'FIRMWARE_UPDATE_FAILED', e.message || String(e), e.status || 500);
  }
});

// 设备 OTA 状态流
router.get('/:id/firmware/status-stream', (req, res) => {
  const id = req.params.id;

  try {
    const device = deviceService.getDeviceById(id);
    if (!device) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control'
    });

    const writeStatus = (status) => {
      res.write(`event: status\n`);
      res.write(`data: ${JSON.stringify(status)}\n\n`);
    };

    writeStatus(firmwareOtaService.getOtaStatus(id));
    const unsubscribe = firmwareOtaService.onOtaStatus(id, writeStatus);

    const cleanup = () => {
      unsubscribe();
    };
    req.on('close', cleanup);
    req.on('error', cleanup);
  } catch (e) {
    sendError(res, 'FIRMWARE_STATUS_STREAM_FAILED', e.message || String(e), 500);
  }
});

// 删除单个设备
router.delete('/:id', (req, res) => {
  try {
    const id = req.params.id;
    const ok = deviceService.deleteDeviceById(id);
    if (!ok) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
    res.json({ ok: true });
  } catch (e) {
    sendError(res, 'DEVICE_DELETE_FAILED', e.message || String(e), 500);
  }
});

// Realtime consumers lease fast reporting from the backend instead of writing
// report_delay_ms themselves. The TTL recovers automatically after a crash.
router.get('/:id/reporting-status', (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!deviceService.getDeviceById(id)) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
  return res.json({ ok: true, reporting: reportingService.getReportingStatus(id) });
});

router.post('/:id/reporting-lease', async (req, res) => {
  const id = String(req.params.id || '').trim();
  const leaseId = reportingLeaseId(req);
  if (!leaseId) return sendError(res, 'REPORTING_LEASE_ID_INVALID', '实时租约标识无效', 400);
  if (!deviceService.getDeviceById(id)) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
  if (!deviceService.deviceHasCapabilities(id, ['reporting'])) {
    return sendError(res, 'DEVICE_REPORTING_UNSUPPORTED', '当前设备不支持实时感应上报', 400);
  }
  const initial = reportingService.touchLiveLease(id, leaseId, req.body?.ttlMs);
  const status = initial?.confirmed === true
    ? initial
    : await reportingService.waitForFastReporting(id);
  const confirmed = status?.confirmed === true && status?.desiredDelayMs === reportingService.getStrategy().fastReportMs;
  return res.status(confirmed ? 200 : 202).json({ ok: confirmed, accepted: true, reporting: status || initial });
});

router.delete('/:id/reporting-lease', (req, res) => {
  const id = String(req.params.id || '').trim();
  const leaseId = reportingLeaseId(req);
  if (!leaseId) return sendError(res, 'REPORTING_LEASE_ID_INVALID', '实时租约标识无效', 400);
  return res.json({ ok: true, released: reportingService.releaseLiveLease(id, leaseId) });
});

// 执行设备操作
router.post('/:id/operations/:operationKey', (req, res) => {
  const { id, operationKey } = req.params;
  
  // 详细检查请求体
  logger.info('设备操作请求 - 原始数据', { 
    deviceId: id, 
    operationKey,
    hasBody: !!req.body,
    bodyType: typeof req.body,
    bodyContent: req.body,
    contentType: req.get('Content-Type'),
    contentLength: req.get('Content-Length')
  });
  
  const params = (req.body && req.body.params) || {};
  const intent = operationControlIntent(operationKey);
  let acquired = null;

  if (intent.kind === 'start') {
    acquired = acquireControl(req, res, id, `device-operation:${operationKey}`);
    if (!acquired) return;
  } else if (intent.kind === 'stop') {
    outputSafetyService.cancelDevice(id);
  }
  
  logger.info('设备操作请求 - 处理后', { 
    deviceId: id, 
    operationKey, 
    params
  });
  
  try {
    if (intent.kind === 'start') reportingService.noteDeviceActivity(id);
    const result = deviceService.executeDeviceOperation(id, operationKey, params);
    if (intent.kind !== 'start') reportingService.noteDeviceActivity(id);
    let hardStop = null;
    if (intent.kind === 'start') {
      const durationMs = outputSafetyService.durationFromRequest(req);
      hardStop = outputSafetyService.schedule({
        deviceId: id,
        channel: intent.channel,
        durationMs,
        ownerClientId: acquired.caller.clientId,
        stop: () => deviceService.executeDeviceOperation(id, intent.stopOperation, {}),
        onSettled: () => releaseControlWhenIdle(id),
      });
    } else if (intent.kind === 'stop') {
      controllerHubService.releaseDevice(id);
    } else {
      controllerHubService.noteActivity(req, {
        action: `device-operation:${operationKey}`,
        detail: operationKey,
        deviceId: id,
      });
    }
    logger.info('设备操作成功', { 
      deviceId: id, 
      operationKey, 
      result 
    });
    res.json({ ...result, hardStop });
  } catch (e) {
    if (acquired) controllerHubService.releaseClient(req, { deviceId: id });
    logger.error('设备操作失败', { 
      deviceId: id, 
      operationKey, 
      params,
      error: e.message,
      stack: e.stack,
      errorCode: e.code || 'DEVICE_OPERATION_FAILED'
    });
    sendError(
      res,
      e.code || 'DEVICE_OPERATION_FAILED',
      e.message || String(e),
      getOperationRouteStatus(e.code),
    );
  }
});

function getCapabilityRouteStatus(code) {
  switch (code) {
    case 'DEVICE_NOT_FOUND':
      return 404;
    case 'BLE_DEVICE_OFFLINE':
      return 503;
    case 'BLE_WRITE_NOT_IMPLEMENTED':
      return 501;
    case 'CAPABILITY_NOT_FOUND':
    case 'CAPABILITY_ACTION_NOT_FOUND':
    case 'DEVICE_CAPABILITY_NOT_SUPPORTED':
    case 'DEVICE_CAPABILITY_ACTION_NOT_SUPPORTED':
      return 400;
    default:
      return 500;
  }
}

function getOperationRouteStatus(code) {
  switch (code) {
    case 'DEVICE_NOT_FOUND':
      return 404;
    case 'BLE_DEVICE_OFFLINE':
      return 503;
    case 'BLE_WRITE_NOT_IMPLEMENTED':
      return 501;
    case 'DEVICE_OPERATION_NOT_SUPPORTED':
    case 'DEVICE_OPERATION_INVALID':
      return 400;
    default:
      return 500;
  }
}

// 调用设备能力动作 —— 参数可调的统一入口。
// operations 仅暴露了 start/stop/lock 等预置动作；要调节 reporting.setReportDelay、
// distance.configure、strength.set(任意值)、shock.start(任意电压) 等全部参数，
// 走这条路由（复用 deviceService.invokeDeviceCapability，有 hasCapability 校验）。
// 请求体：{ input: { ...动作参数 } }（也兼容裸对象或 { params } 写法）。
router.post('/:id/capabilities/:capability/actions/:action', (req, res) => {
  const { id, capability, action } = req.params;
  const input = (req.body && req.body.input) || (req.body && req.body.params) || req.body || {};
  const intent = capabilityControlIntent(capability, action, input);
  let acquired = null;

  if (intent.kind === 'start') {
    acquired = acquireControl(req, res, id, `device-capability:${capability}.${action}`);
    if (!acquired) return;
  } else if (intent.kind === 'stop') {
    outputSafetyService.cancel(id, intent.channel);
  }

  try {
    if (intent.kind === 'start') reportingService.noteDeviceActivity(id);
    const result = deviceService.invokeDeviceCapability(id, capability, action, input);
    if (capability !== 'reporting' && intent.kind !== 'start') reportingService.noteDeviceActivity(id);
    let hardStop = null;
    if (intent.kind === 'start') {
      const durationMs = outputSafetyService.durationFromRequest(req);
      hardStop = outputSafetyService.schedule({
        deviceId: id,
        channel: intent.channel,
        durationMs,
        ownerClientId: acquired.caller.clientId,
        stop: () => deviceService.invokeDeviceCapability(id, capability, intent.stopAction, intent.stopInput),
        onSettled: () => releaseControlWhenIdle(id),
      });
    } else if (intent.kind === 'stop') {
      releaseControlWhenIdle(id);
    } else {
      controllerHubService.noteActivity(req, {
        action: `device-capability:${capability}.${action}`,
        detail: `${capability}.${action}`,
        deviceId: id,
      });
    }
    res.json({ success: true, ...(result || {}), hardStop });
  } catch (e) {
    if (acquired) controllerHubService.releaseClient(req, { deviceId: id });
    sendError(
      res,
      e.code || 'DEVICE_CAPABILITY_FAILED',
      e.message || String(e),
      getCapabilityRouteStatus(e.code),
    );
  }
});

// 获取设备监控数据
router.get('/:id/monitor-data', (req, res) => {
  try {
    const id = req.params.id;
    const device = deviceService.getDeviceById(id);
    if (!device) return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
    res.json({ deviceId: id, type: device.type, data: device.data || {}, timestamp: device.lastReport ? new Date(device.lastReport).toISOString() : null });
  } catch (e) {
    sendError(res, 'DEVICE_MONITOR_DATA_FAILED', e.message || String(e), 500);
  }
});

// 获取设备监控数据（SSE模式）
router.get('/:id/monitor-stream', (req, res) => {
  const deviceId = req.params.id;

  try {
    const device = deviceService.getDeviceById(deviceId);
    if (!device) {
      return sendError(res, 'DEVICE_NOT_FOUND', '设备不存在', 404);
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    let heartbeat = null;
    let reportingRegistered = false;
    let unsubscribe = () => {};
    let writer = null;
    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe();
      writer?.close();
      if (reportingRegistered) reportingService.endLiveMonitoring(deviceId);
    };
    writer = createBoundedSseWriter(res, { onError: cleanup });

    const initialData = {
      deviceId,
      type: device.type,
      data: device.data || {},
      receivedAt: Number(device.lastReport) || null,
      sequence: deviceService.getDeviceDataReportCursor?.(deviceId) || 0,
      transport: String(device.data?.transport || device.data?.connection_source || ''),
      updatedFields: Object.keys(device.data || {}),
    };
    writer.sendEvent('history', initialData, `history:${deviceId}`);
    if (cleanedUp) return;

    const reportingRegistration = reportingService.beginLiveMonitoring(deviceId);
    reportingRegistered = reportingRegistration?.registered === true || reportingRegistration === true;

    const dataReportHandler = (report) => {
      if (report?.deviceId !== deviceId) return;
      const dev = deviceService.getDeviceById(deviceId);
      const data = report.nextData && typeof report.nextData === 'object'
        ? report.nextData
        : (dev?.data || {});
      writer.sendEvent('update', {
        deviceId,
        type: dev?.type || device.type,
        data,
        receivedAt: Number(report.receivedAt) || Date.now(),
        sequence: Number(report.sequence) || 0,
        transport: String(report.message?.transport || data.transport || data.connection_source || ''),
        updatedFields: Object.keys(report.incomingData || {}),
      }, `update:${deviceId}:${Number(report.sequence) || 0}`);
    };

    unsubscribe = deviceService.onDeviceDataReport(dataReportHandler);
    heartbeat = setInterval(() => writer.sendComment('hb', 'heartbeat'), 15000);
    heartbeat.unref?.();

    req.on('aborted', cleanup);
    req.on('error', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);

  } catch (e) {
    sendError(res, 'DEVICE_MONITOR_STREAM_FAILED', e.message || String(e), 500);
  }
});

module.exports = router;

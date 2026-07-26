'use strict';

const CHECKED_AT = '2026-07-25T00:00:00+08:00';

const PROTOCOL_SOURCES = [
  {
    id: 'ycy-yokonex-open-source',
    brand: 'YCY/Yokonex',
    repo: 'YCY-YOKONEX/YCY-YOKONEX-OpenSource',
    repoUrl: 'https://github.com/YCY-YOKONEX/YCY-YOKONEX-OpenSource',
    license: 'NOASSERTION',
    checkedAt: CHECKED_AT,
    updatedAt: '2026-07-22T14:55:48Z',
    pushedAt: '2026-02-01T11:46:19Z',
    modules: [
      {
        id: 'yokonex-bluetooth',
        title: '蓝牙协议资料',
        paths: [
          'Bluetooth/README.md',
          'Bluetooth/灌肠机一代.pdf',
          'Bluetooth/电击器一代.pdf',
          'Bluetooth/电击器二代.pdf',
          'Bluetooth/跳蛋飞机杯蓝牙通讯.pdf',
        ],
        transports: ['bluetooth'],
        deviceFamilies: ['estim-v1', 'estim-v2', 'vibration', 'pump'],
        capabilities: ['strength', 'vibration', 'waveform', 'sensor', 'battery'],
        status: 'indexed',
      },
      {
        id: 'yokonex-im',
        title: 'IM / 远程桥接资料',
        paths: [
          'Instant Messaging/README.md',
          'Instant Messaging/IM_basic.md',
          'Instant Messaging/IM_backup.md',
          'Instant Messaging/troubleshooting.md',
          'Instant Messaging/ycy_im_demo.ts',
        ],
        transports: ['im', 'websocket', 'http'],
        deviceFamilies: ['remote-session', 'web-client'],
        capabilities: ['strength', 'vibration', 'waveform', 'buttonInput', 'battery'],
        status: 'indexed',
      },
    ],
    integration: {
      discovery: 'planned',
      mockTransport: 'missing',
      realExecution: 'blocked',
      reason: '官方资料未声明 license；先做协议兼容索引和 mock transport，真机输出必须等执行器与低强度验证完成。',
    },
  },
  {
    id: 'dglab-bluetooth-protocol',
    brand: 'DG-Lab',
    repo: 'dungeonlab-open/dglab-bluetooth-protocol',
    repoUrl: 'https://github.com/dungeonlab-open/dglab-bluetooth-protocol',
    license: 'NOASSERTION',
    checkedAt: CHECKED_AT,
    updatedAt: '2026-07-23T01:47:31Z',
    pushedAt: '2026-06-11T10:22:10Z',
    modules: [
      {
        id: 'dglab-coyote',
        title: 'Coyote 主机协议',
        paths: ['coyote/README.md', 'coyote/v2', 'coyote/v3'],
        transports: ['bluetooth', 'app-bridge'],
        deviceFamilies: ['coyote-v2', 'coyote-v3'],
        capabilities: ['dualChannelPulse', 'waveform', 'buttonInput', 'battery'],
        status: 'indexed',
      },
      {
        id: 'dglab-civet-edging-sensor',
        title: 'Civet 边缘传感器',
        paths: ['civet-edging-sensor/README.md'],
        transports: ['bluetooth'],
        deviceFamilies: ['edging-sensor'],
        capabilities: ['sensor', 'buttonInput', 'battery'],
        status: 'indexed',
      },
      {
        id: 'dglab-opossum-vibrate-controller',
        title: 'Opossum 振动控制器',
        paths: ['opossum-vibrate-controller'],
        transports: ['bluetooth'],
        deviceFamilies: ['vibrate-controller'],
        capabilities: ['vibration', 'buttonInput', 'battery'],
        status: 'indexed',
      },
      {
        id: 'dglab-paw-prints',
        title: 'Paw Prints 附属资料',
        paths: ['paw-prints'],
        transports: ['bluetooth'],
        deviceFamilies: ['accessory'],
        capabilities: ['sensor', 'buttonInput'],
        status: 'indexed',
      },
    ],
    integration: {
      discovery: 'planned',
      mockTransport: 'missing',
      realExecution: 'blocked',
      reason: 'DG-Lab 输出是安全关键设备；协议执行器完成前只允许预演、识别和波形库学习。',
    },
  },
  {
    id: 'tft-yokonex-reference',
    brand: 'Game Adapter Reference',
    repo: 'CharmingQiann/TFT-YOKONEX',
    repoUrl: 'https://github.com/CharmingQiann/TFT-YOKONEX',
    license: 'MIT',
    checkedAt: CHECKED_AT,
    updatedAt: '2026-07-24T18:47:32Z',
    pushedAt: '2026-07-22T13:04:33Z',
    modules: [
      {
        id: 'tft-visual-core',
        title: 'TFT 游戏视觉与本地事件参考',
        paths: ['src/TFT.Yokonex.App', 'src/TFT.Yokonex.Core'],
        transports: ['screen-vision', 'local-game-state'],
        deviceFamilies: ['game-plugin'],
        capabilities: ['gameEvent', 'ocr', 'screenContext'],
        status: 'reference-only',
      },
    ],
    integration: {
      discovery: 'indexed',
      mockTransport: 'not-applicable',
      realExecution: 'not-applicable',
      reason: '作为游戏适配思路参考；本项目使用事件 schema + 编排器，不做单游戏硬编码直连。',
    },
  },
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getProtocolSources() {
  return clone(PROTOCOL_SOURCES);
}

function flattenModules() {
  return PROTOCOL_SOURCES.flatMap((source) =>
    source.modules.map((module) => ({
      ...module,
      sourceId: source.id,
      brand: source.brand,
      repo: source.repo,
      repoUrl: source.repoUrl,
      license: source.license,
      sourceUpdatedAt: source.updatedAt,
      sourcePushedAt: source.pushedAt,
      checkedAt: source.checkedAt,
      integration: { ...source.integration },
    })),
  );
}

function unique(items = []) {
  return [...new Set(items.map((item) => String(item || '').trim()).filter(Boolean))];
}

function coverageForBrand(brand) {
  const sources = PROTOCOL_SOURCES.filter((source) => source.brand === brand);
  const modules = sources.flatMap((source) => source.modules);
  return {
    brand,
    sourceCount: sources.length,
    moduleCount: modules.length,
    transports: unique(modules.flatMap((module) => module.transports)),
    deviceFamilies: unique(modules.flatMap((module) => module.deviceFamilies)),
    capabilities: unique(modules.flatMap((module) => module.capabilities)),
    realExecution: sources.some((source) => source.integration.realExecution === 'ready') ? 'ready' : 'blocked',
    gaps: unique(sources.map((source) => source.integration.reason)),
  };
}

function getCoverageMatrix() {
  const brands = unique(PROTOCOL_SOURCES.map((source) => source.brand));
  return {
    ok: true,
    checkedAt: CHECKED_AT,
    sources: getProtocolSources(),
    modules: flattenModules(),
    matrix: brands.map((brand) => coverageForBrand(brand)),
    safety: {
      directExecutionAllowed: false,
      executionUnlockRule: 'mock transport + protocol tests + explicit user consent + low-intensity real-device verification',
      uiRule: '首页只展示已识别/可预演/待验证，不把协议细节堆给小白用户。',
    },
  };
}

function getSourceById(id) {
  const key = String(id || '').trim();
  return clone(PROTOCOL_SOURCES.find((source) => source.id === key) || null);
}

module.exports = {
  CHECKED_AT,
  getProtocolSources,
  getCoverageMatrix,
  getSourceById,
  flattenModules,
};

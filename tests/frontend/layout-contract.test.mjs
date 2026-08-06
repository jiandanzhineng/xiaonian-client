import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = process.cwd();
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const app = read('frontend', 'src', 'App.vue');
const pet = read('frontend', 'src', 'components', 'XiaoNianPet.vue');
const chat = read('frontend', 'src', 'components', 'ChatTab.vue');
const sense = read('frontend', 'src', 'components', 'SenseTab.vue');
const voice = read('frontend', 'src', 'components', 'VoiceTab.vue');
const link = read('frontend', 'src', 'components', 'LinkTab.vue');
const settings = read('frontend', 'src', 'components', 'SettingsPanel.vue');
const waveform = read('frontend', 'src', 'components', 'WaveformStudio.vue');
const runtime = read('frontend', 'src', 'runtime.mjs');
const css = [
  read('frontend', 'src', 'styles.css'),
  read('frontend', 'src', 'styles', 'pet.css'),
  read('frontend', 'src', 'styles', 'tabs.css'),
  read('frontend', 'src', 'styles', 'waveform.css'),
  read('frontend', 'src', 'styles', 'settings.css'),
].join('\n');

test('desktop UI keeps the original XiaoNian pet structure', () => {
  assert.match(app, /<XiaoNianPet\s*\/>/);
  assert.match(pet, /const petOpen = ref\(Boolean\(globalThis\.window\?\.xiaonianDesktop\)\)/);
  assert.match(pet, /class="xn-pet__orb"/);
  assert.match(pet, /class="xn-pet__face"/);
  assert.match(pet, /class="xn-status-grid"/);
  assert.match(pet, /class="xn-command-rail"/);
  assert.match(pet, /STOP/);
  assert.match(pet, /SENSE/);
  assert.match(pet, /AUTO/);
  assert.match(pet, /VIEW/);
  assert.match(pet, /\{ key: 'chat', label: '对话' \}/);
  assert.match(pet, /\{ key: 'voice', label: '语音' \}/);
  assert.match(pet, /\{ key: 'sense', label: '看屏幕' \}/);
  assert.match(pet, /\{ key: 'link', label: '联动' \}/);
});

test('pet dimensions and controls stay aligned with the original component', () => {
  assert.match(css, /\.xn-pet__orb\s*\{[^}]*min-width:\s*204px/is);
  assert.match(css, /\.xn-panel\s*\{[^}]*width:\s*min\(364px,\s*calc\(100vw - 24px\)\)/is);
  assert.match(css, /data-density='roomy'[^}]*\.xn-panel\s*\{[^}]*width:\s*min\(390px/is);
  assert.doesNotMatch(pet, /xn-pet__quick-stop|xn-safety-rail|刷新状态|颜色主题/);
  assert.doesNotMatch(css, /\.xn-pet__quick-stop|\.xn-safety-rail|\.xn-panel__icon/);
});

test('connection and watchdog state reuse the original pet and STOP controls', () => {
  assert.match(pet, /const petHint = computed\(\(\) => `\$\{connection\.value\.label\} · 安全\$\{watchdog\.value\.label\}`\)/);
  assert.doesNotMatch(pet, /petTone = computed\(\(\) => connection\.value\.tone\)/);
  assert.match(pet, /if \(sensorEnabled\.value \|\| proactiveEnabled\.value\) return 'auto'/);
  assert.match(pet, /if \(sensorEnabled\.value\) return '体感闭环中'/);
  assert.match(pet, /if \(proactiveEnabled\.value\) return '主动回合中'/);
  assert.match(pet, /if \(activeDeviceOnline\.value\) return '等剧情模型'/);
  assert.match(pet, /return '等设备'/);
  assert.match(pet, /sensorEnabled \? '关闭体感' : '体感闭环'/);
  assert.match(pet, /proactiveEnabled \? '关闭主动' : '主动回合'/);
  assert.match(pet, /class="xn-command-rail__stop"[^>]*:title="`\$\{connection\.label\} · 安全\$\{watchdog\.label\}`"/);
  assert.match(pet, /@click="runtime\.emergencyStop"/);
});

test('screen and speech input restore behavior on the existing original controls', () => {
  assert.match(pet, /:data-tone="state\.screenWatchActive \? 'auto' : \(state\.screenContext \? 'ok' : 'idle'\)"/);
  assert.match(pet, /<em>屏幕<\/em><strong>\{\{ runtime\.screenStateLabel\.value \}\}<\/strong>/);
  assert.match(pet, /:data-active="state\.screenWatchActive \? 'true' : 'false'" @click="handleScreenRailClick"/);
  assert.match(pet, /if \(state\.screenWatchActive\) \{\s*runtime\.stopScreenWatch\(\);\s*return;\s*\}\s*activeTab\.value = 'sense';/);
  assert.match(pet, /if \(state\.screenWatchActive\) return '停止观察';\s*if \(state\.screenContext\) return '已看屏幕';\s*return '屏幕授权';/);
  assert.doesNotMatch(pet, /当前 backend 未提供屏幕捕获接口|<em>屏幕<\/em><strong>不可用<\/strong>|<span>VIEW<\/span><strong>未接入<\/strong>/);
  assert.match(sense, /class="xn-screen-card" :data-watching="state\.screenWatchActive"/);
  assert.match(sense, /runtime\.runSelectedScreenMode/);
  assert.match(sense, /v-model\.number="state\.screenWatchIntervalMs"/);
  assert.match(sense, /v-model="state\.screenContextAttached"/);
  assert.match(sense, /class="xn-watch-status"/);
  assert.match(sense, /v-if="state\.screenContext" class="xn-screen-result"/);
  assert.match(sense, /runtime\.askWithScreenContext/);
  assert.match(sense, /runtime\.launchContextMode\('video'\)/);
  assert.doesNotMatch(sense, /屏幕捕获 · 本轮未接入|<button type="button" disabled><EyeOff/);
  assert.match(voice, /class="xn-voice-row__mic" :data-active="state\.recording"/);
  assert.match(voice, /runtime\.toggleRecording/);
  assert.match(voice, /v-model="state\.voiceAutoSend"/);
  assert.match(voice, /state\.recordingStarting/);
  assert.match(voice, /state\.recordingFinalizing/);
  assert.doesNotMatch(voice, /class="xn-voice-row__mic" disabled|type="checkbox" checked disabled/);
  assert.match(voice, /<strong>语音识别密钥<\/strong><span>\{\{ cloudConfigured \? '已配置' : '未配置' \}\}<\/span>/);
  assert.match(voice, /<span>识别模型<\/span>/);
  assert.match(voice, /<span>朗读方式<\/span>/);
  assert.match(voice, /<span>视觉模型<\/span>/);
  assert.match(sense, /<option :value="12000">12 秒<\/option><option :value="20000">20 秒<\/option><option :value="30000">30 秒<\/option>/);
  assert.match(chat, /get: \(\) => state\.chatDraft/);
  assert.match(chat, /runtime\.sendChatDraft\(\)/);
  assert.match(css, /\.xn-screen-result\s*\{/);
  assert.match(css, /\.xn-watch-status\s*\{/);
});

test('sensor loop remains configurable and proactive events remain rendered', () => {
  assert.match(settings, /v-model="form\.sensorLoopEnabled"/);
  assert.match(runtime, /saveSettings\(\{ sensorLoopEnabled: !enabled \}, \{ quiet: true \}\)/);
  assert.match(runtime, /addEventListener\('sensor-message'/);
  assert.match(runtime, /addEventListener\('sensor-error'/);
  assert.match(chat, /message\.sensor \? '感应回合' : '主动回合'/);
});

test('waveform studio keeps the original stage and two-step trial layout', () => {
  assert.match(waveform, /class="wave-stage"/);
  assert.match(waveform, /class="wave-chart"/);
  assert.match(waveform, /class="wave-metrics"/);
  assert.match(waveform, /峰值/);
  assert.match(waveform, /起伏/);
  assert.match(waveform, /节拍/);
  assert.match(waveform, /时长/);
  assert.match(waveform, /previewReady\.value = true/);
  assert.match(waveform, /再次点击才会输出/);
  assert.match(waveform, /return '选择波形设备'/);
  assert.match(waveform, /<p v-if="trialStatus" :data-tone="trialTone">/);
  assert.match(waveform, /accept="\.pulse,text\/plain"/);
  assert.match(waveform, /runtime\.importPulseWaveform/);
  assert.match(waveform, /v-if="draftUnsaved"[^>]*title="保存候选波形"/);
  assert.match(waveform, /runtime\.saveWaveformDraft/);
  assert.match(waveform, /v-if="canRate" class="wave-feedback"/);
  assert.match(waveform, /sendFeedback\('tooWeak'\)/);
  assert.match(waveform, /sendFeedback\('fit'\)/);
  assert.match(waveform, /sendFeedback\('tooStrong'\)/);
  assert.doesNotMatch(waveform, /\.pulse 未接入|importJson|wave-import/);
});

test('link tab keeps the original adapter, bridge, preview, and waveform hierarchy', () => {
  const template = link.slice(link.indexOf('<template>'));
  const orderedLabels = ['多设备联动', 'adapterCoverageLine', '第三方桥未接入', 'gameAdapterLine', '输出预演', '波形工作区'];
  let offset = -1;
  for (const label of orderedLabels) {
    const next = template.indexOf(label, offset + 1);
    assert.ok(next > offset, `${label} should preserve the original order`);
    offset = next;
  }
  assert.doesNotMatch(link, /xn-device-console|xn-reporting-row|状态刷新/);
  assert.match(link, /第三方桥未接入[^<]*<\/button>/);
});

test('the retired three-column console does not return', () => {
  assert.doesNotMatch(app, /workspace|devices-pane|studio-pane|topbar/);
  assert.doesNotMatch(css, /grid-template-columns:\s*minmax\(250px,\s*292px\).*minmax\(390px,\s*1fr\).*minmax\(300px,\s*358px\)/s);
});

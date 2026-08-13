import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = process.cwd();
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const app = read('frontend', 'src', 'App.vue');
const mainEntry = read('frontend', 'src', 'main.js');
const desktopShell = read('frontend', 'src', 'components', 'DesktopShell.vue');
const petSurface = read('frontend', 'src', 'components', 'PetSurface.vue');
const welcome = read('frontend', 'src', 'views', 'WelcomeView.vue');
const companionView = read('frontend', 'src', 'views', 'CompanionView.vue');
const settingsView = read('frontend', 'src', 'views', 'SettingsView.vue');
const workspaceView = read('frontend', 'src', 'views', 'WorkspaceView.vue');
const plays = read('frontend', 'src', 'views', 'PlaysView.vue');
const cockpit = read('frontend', 'src', 'components', 'StatusCockpit.vue');
const provision = read('frontend', 'src', 'components', 'ProvisionHandoff.vue');
const spiritChat = read('frontend', 'src', 'components', 'DeviceSpiritChat.vue');
const flowPanel = read('frontend', 'src', 'components', 'FlowPanel.vue');
const controlCenter = read('frontend', 'src', 'components', 'DeviceControlCenter.vue');
const playRunner = read('frontend', 'src', 'components', 'PlayRunner.vue');
const pet = read('frontend', 'src', 'components', 'XiaoNianPet.vue');
const avatar = read('frontend', 'src', 'components', 'XiaoNianAvatar.vue');
const chat = read('frontend', 'src', 'components', 'ChatTab.vue');
const sense = read('frontend', 'src', 'components', 'SenseTab.vue');
const voice = read('frontend', 'src', 'components', 'VoiceTab.vue');
const link = read('frontend', 'src', 'components', 'LinkTab.vue');
const settings = read('frontend', 'src', 'components', 'SettingsPanel.vue');
const waveform = read('frontend', 'src', 'components', 'WaveformStudio.vue');
const sceneProject = read('frontend', 'src', 'components', 'SceneProjectPanel.vue');
const waveformProjectDraft = read('frontend', 'src', 'waveformProjectDraft.mjs');
const workbenchMaterialRecords = read('frontend', 'src', 'workbenchMaterialRecords.mjs');
const ycyReplay = read('frontend', 'src', 'components', 'YcyReplayStudio.vue');
const dglabReplay = read('frontend', 'src', 'components', 'DglabPulseReplayStudio.vue');
const roleCardStudio = read('frontend', 'src', 'components', 'RoleCardStudio.vue');
const petPreferencesPanel = read('frontend', 'src', 'components', 'PetPreferencesPanel.vue');
const roleCardBrowser = read('scripts', 'verify-role-cards-browser.js');
const waveformWorkspaceBrowser = read('scripts', 'verify-waveform-workspace-browser.js');
const waveformWorkspaceBrowserRunner = read('scripts', 'run-waveform-workspace-browser-verifier.js');
const roadmap = read('docs', 'plan', 'product-roadmap.md');
const requirementsCharter = read('docs', 'plan', '2026-08-09-gddz-complete-requirements-charter.md');
const longTermPlan = read('docs', 'plan', '2026-08-08-gddz-long-term-action-plan.md');
const managedLedger = read('docs', 'plan', 'managed-delivery-ledger.md');
const projectAgents = read('AGENTS.md');
const signalLoomDesign = read('docs', 'design', 'xiaonian-waveform-workbench-design-system.md');
const signalLoomMaster = read('design-system', 'xiaonian-waveform-workbench', 'MASTER.md');
const verificationMatrix = read('docs', 'test', 'current-verification-matrix.md');
const packageJson = JSON.parse(read('package.json'));
const runtime = read('frontend', 'src', 'runtime.mjs');
const css = [
  read('frontend', 'src', 'styles.css'),
  read('frontend', 'src', 'styles', 'desktop.css'),
  read('frontend', 'src', 'styles', 'pet.css'),
  read('frontend', 'src', 'styles', 'tabs.css'),
  read('frontend', 'src', 'styles', 'waveform.css'),
  read('frontend', 'src', 'styles', 'ycy-replay.css'),
  read('frontend', 'src', 'styles', 'dglab-replay.css'),
  read('frontend', 'src', 'styles', 'role-cards.css'),
  read('frontend', 'src', 'styles', 'pet-preferences.css'),
  read('frontend', 'src', 'styles', 'settings.css'),
  read('frontend', 'src', 'styles', 'native-desktop.css'),
  read('frontend', 'src', 'styles', 'companion.css'),
  read('frontend', 'src', 'styles', 'workspace.css'),
].join('\n');

const classAttr = (className) => new RegExp(`class="[^"]*\\b${className}\\b[^"]*"`);
const classIndex = (source, className) => source.search(classAttr(className));

test('desktop and global pet use separate renderer surfaces', () => {
  assert.match(app, /import DesktopShell from '.\/components\/DesktopShell\.vue'/);
  assert.match(app, /import PetSurface from '.\/components\/PetSurface\.vue'/);
  assert.match(app, /<PetSurface v-if="surface === 'pet'" \/>/);
  assert.match(app, /<DesktopShell v-else \/>/);
  assert.match(app, /surface === 'main'[^\n]*markMainRendererReady/);
  assert.match(mainEntry, /document\.documentElement\.dataset\.surface = surface/);
  assert.doesNotMatch(desktopShell, /XiaoNianPet/);
  assert.match(petSurface, /import XiaoNianPet from '.\/XiaoNianPet\.vue'/);
  assert.match(petSurface, /<XiaoNianPet \/>/);
  assert.match(pet, /const petOpen = ref\(false\)/);
  assert.match(pet, /class="xn-pet__orb"/);
  assert.match(pet, /class="xn-pet__orb-visual"/);
  assert.match(pet, /import XiaoNianAvatar from '.\/XiaoNianAvatar\.vue'/);
  assert.equal(pet.match(/<XiaoNianAvatar/g)?.length, 2);
  assert.match(pet, /<XiaoNianAvatar class="xn-pet__avatar" \/>/);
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

test('pet verification host is explicit and cannot invoke native window geometry in a browser', () => {
  const main = read('frontend', 'src', 'main.js');
  const lifecycle = read('electron', 'lifecycle.js');
  const nativeDesktopCss = read('frontend', 'src', 'styles', 'native-desktop.css');
  const petBrowserVerifiers = [
    read('scripts', 'verify-role-cards-browser.js'),
    read('scripts', 'verify-pet-preferences-browser.js'),
  ];
  const ycyBrowserVerifier = read('scripts', 'verify-ycy-audio-browser.js');

  assert.match(main, /nativePetBridgeReady = \[/);
  assert.match(main, /\.every\(\(method\) => typeof nativePetBridge\?\.\[method\] === 'function'\)/);
  assert.match(main, /search\.get\('host'\) === 'native' && nativePetBridgeReady \? 'native' : 'web'/);
  assert.match(main, /dataset\.petHost = petHost/);
  assert.match(lifecycle, /url\.searchParams\.set\('host', 'native'\)/);
  assert.match(pet, /dataset\?\.petHost === 'native'/);
  assert.match(nativeDesktopCss, /data-pet-host='web'[\s\S]*\.pet-surface__resize\s*\{ display: none; \}/);
  assert.match(nativeDesktopCss, /data-pet-host='web'\]\s+\.xn-pet\[data-open='true'\]\s+\.xn-pet__orb\s*\{[^}]*visibility:\s*hidden[^}]*pointer-events:\s*none/is);
  assert.match(petBrowserVerifiers[0], /function petSurfaceUrl\(host = 'web'\)[\s\S]*url\.searchParams\.set\('host', host\)/);
  assert.match(petBrowserVerifiers[1], /url\.searchParams\.set\('host', 'web'\)/);
  for (const verifier of petBrowserVerifiers) assert.doesNotMatch(verifier, /desktop-shell__mobile-stop/);
  assert.match(petBrowserVerifiers[0], /verifySpoofedNativeHostDowngrades/);
  assert.match(petBrowserVerifiers[0], /bridgePresent:\s*false,[\s\S]*host:\s*'web',[\s\S]*dragDisplay:\s*'none',[\s\S]*resizeDisplay:\s*'none'/);
  assert.match(ycyBrowserVerifier, /url\.searchParams\.set\('view', 'workspace'\)/);
  assert.match(ycyBrowserVerifier, /url\.searchParams\.set\('source', 'ycy'\)/);
  assert.doesNotMatch(ycyBrowserVerifier, /surface', 'pet|host', 'web|xn-link-card--ycy/);
});

test('role cards use a dedicated pet subview without becoming a fifth primary tab', () => {
  assert.match(pet, /<RoleCardStudio v-if="roleStudioOpen" @close="roleStudioOpen = false" \/>/);
  assert.match(pet, /aria-label="打开角色卡"/);
  assert.match(pet, /<UserRound :size="15" \/>/);
  assert.match(pet, /\{ key: 'chat', label: '对话' \}, \{ key: 'voice', label: '语音' \}, \{ key: 'sense', label: '看屏幕' \}, \{ key: 'link', label: '联动' \}/);
  assert.doesNotMatch(pet, /\{ key: 'role'/);
  assert.match(roleCardStudio, /aria-label="角色卡工作台"/);
  assert.match(roleCardStudio, /角色 JSON/);
  assert.match(roleCardStudio, /选择文件/);
  assert.match(roleCardStudio, /预览角色/);
  assert.match(roleCardStudio, /再次点击确认替换/);
  assert.match(roleCardStudio, /小念 JSON/);
  assert.match(roleCardStudio, /SillyTavern V2/);
  assert.doesNotMatch(roleCardStudio, /apiKey|token|deviceId|endpoint|baseUrl|system_prompt/);
});

test('pet personalization is a separate persisted subview without safety-setting authority', () => {
  assert.match(pet, /import PetPreferencesPanel from '.\/PetPreferencesPanel\.vue'/);
  assert.match(pet, /<PetPreferencesPanel v-else-if="preferencesOpen" @close="preferencesOpen = false" \/>/);
  assert.match(pet, /aria-label="打开个性设置"/);
  assert.match(pet, /<Palette :size="15" \/>/);
  assert.match(pet, /:data-appearance="petPreferences\.appearance"/);
  assert.match(pet, /:data-motion="petPreferences\.motion"/);
  assert.match(pet, /:data-size="petPreferences\.size"/);
  assert.match(pet, /:data-performance="petPreferences\.performanceTier"/);
  assert.doesNotMatch(pet, /xiaonian-pet-density|xiaonian-pet-opacity|xiaonian-pet-position/);
  for (const field of ['appearance', 'motion', 'size', 'density', 'dock', 'interactionFrequency', 'behaviorMode', 'performanceTier']) {
    assert.match(petPreferencesPanel, new RegExp(`field: '${field}'`));
  }
  assert.match(petPreferencesPanel, /type="range" min="72" max="100"/);
  assert.match(petPreferencesPanel, /runtime\.savePetPreferences/);
  assert.match(petPreferencesPanel, /runtime\.resetPetPreferences/);
  assert.doesNotMatch(petPreferencesPanel, /enabled|safetyConsent|DeviceId|strengthMax|voltageMax|apiKey|token/);
  assert.doesNotMatch(settings, /proactiveIntervalSeconds|回合间隔/);
  assert.match(css, /data-appearance='blush'/);
  assert.match(css, /data-motion='still'/);
  assert.match(css, /data-size='large'/);
  assert.match(css, /data-performance='efficient'/);
  assert.match(css, /\.desktop-shell__mobile-stop[^}]*min-height:\s*44px/is);
});

test('role-card browser verification builds and owns an isolated current-worktree backend', () => {
  assert.equal(packageJson.scripts['verify:role-cards:browser'], 'npm run build && node scripts/verify-role-cards-browser.js');
  assert.match(roleCardBrowser, /startBackend\(\{ runtime, frontendDir, port: 0 \}\)/);
  assert.match(roleCardBrowser, /backend\.close\('role-card-browser-complete'\)/);
  assert.match(roleCardBrowser, /scrollIntoViewIfNeeded\(\)/);
  assert.match(roleCardBrowser, /document\.elementFromPoint/);
  assert.doesNotMatch(roleCardBrowser, /127\.0\.0\.1:5280/);
});

test('desktop shell owns native product views without embedding legacy or pet surfaces', () => {
  assert.doesNotMatch(desktopShell, /WelcomeView|StudioView|XiaoNianPet/);
  assert.match(desktopShell, /<CompanionView v-if="activeView === 'xiaonian'"/);
  assert.match(desktopShell, /<KeepAlive>[\s\S]*<WorkspaceView v-if="activeView === 'workspace'" :source="workspaceSource" @update:source="workspaceSource = \$event" @navigate="navigate" \/>[\s\S]*<\/KeepAlive>/);
  assert.doesNotMatch(desktopShell, /<KeepAlive v-else-if="activeView === 'workspace'"/);
  assert.match(desktopShell, /<PlaysView v-if="activeView === 'plays'" \/>/);
  assert.match(desktopShell, /<SettingsView v-if="activeView === 'settings'" :section="settingsSection" @update:section="settingsSection = \$event" \/>/);
  assert.doesNotMatch(desktopShell, /<WorkspaceView v-else-if="activeView === 'workspace'"/);
  assert.doesNotMatch(desktopShell, /<PlaysView v-else-if="activeView === 'plays'" \/>/);
  assert.doesNotMatch(desktopShell, /<SettingsView v-else(?:\s|>)/);
  assert.match(desktopShell, /\{ key: 'xiaonian', label: '小念'/);
  assert.match(desktopShell, /\{ key: 'workspace', label: '工作区'/);
  assert.match(desktopShell, /\{ key: 'plays', label: '玩法'/);
  assert.match(desktopShell, /\{ key: 'settings', label: '设置'/);
  assert.doesNotMatch(desktopShell, /DeviceAccessView|key: 'devices'|label: '控制中心'|ControlView|key: 'control'/);
  assert.match(desktopShell, /const requestedView = view === 'devices' \? 'settings' : view/);
  assert.match(desktopShell, /allowedSettingsSections = Object\.freeze\(\['devices', 'ai', 'diagnostics'\]\)/);
  assert.match(desktopShell, /runtime\.emergencyStop/);
  assert.match(desktopShell, /showMainWindow|showPetWindow/);
  assert.match(desktopShell, /const viewScrollPositions = new Map\(\)/);
  assert.match(desktopShell, /viewScrollPositions\.set\(activeView\.value, mainContent\.value\.scrollTop\)/);
  assert.match(desktopShell, /scrollTo\?\.\(\{ top: viewScrollPositions\.get\(nextView\) \|\| 0, behavior: 'auto' \}\)/);
});

test('desktop shell projects contextual device safety output and model repair state', () => {
  assert.match(desktopShell, /import StatusCockpit from '.\/StatusCockpit\.vue'/);
  assert.match(desktopShell, /import FlowPanel from '.\/FlowPanel\.vue'/);
  assert.match(desktopShell, /const activePanel = ref\(''\)/);
  assert.match(desktopShell, /function togglePanel\(panel\)/);
  assert.match(desktopShell, /class="app-command-center"/);
  assert.match(desktopShell, /aria-label="全局高级判断与快捷控制"/);
  assert.match(desktopShell, /data-testid="global-advanced-judgment"/);
  assert.match(desktopShell, /<StatusCockpit :active-panel="activePanel" @toggle="togglePanel" \/>/);
  assert.match(desktopShell, /<FlowPanel[\s\S]*:panel="activePanel"[\s\S]*@navigate="navigateFromPanel"/);
  assert.match(desktopShell, /设备发现、配对与配网请在主客户端完成/);
  assert.doesNotMatch(desktopShell, /class="app-context-strip"/);
  assert.match(cockpit, /data-layout="compact-global-spine"/);
  assert.match(css, /\.flow-dashboard\s*\{[^}]*min-height:\s*62px[^}]*grid-template-columns:\s*minmax\(226px,\s*1\.34fr\)\s*repeat\(4,\s*minmax\(104px,\s*0\.58fr\)\)\s*minmax\(104px,\s*0\.42fr\)[^}]*padding:\s*5px/s);
  assert.match(css, /\.flow-dashboard\[data-layout='compact-global-spine'\]\s*\{[^}]*align-items:\s*stretch/s);
  assert.match(css, /\.app-command-center \.flow-dashboard\s*\{[^}]*min-height:\s*56px[^}]*repeat\(4,\s*minmax\(94px,\s*0\.55fr\)\)[^}]*minmax\(96px,\s*0\.4fr\)/s);
  assert.match(css, /max-width:\s*900px[\s\S]*\.app-command-center \.flow-dashboard\s*\{[^}]*min-height:\s*52px[^}]*repeat\(4,\s*minmax\(64px,\s*0\.54fr\)\)[^}]*minmax\(88px,\s*0\.44fr\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.app-command-center \.flow-dashboard\s*\{[^}]*min-height:\s*50px[^}]*minmax\(84px,\s*1\.05fr\)\s*repeat\(4,\s*minmax\(36px,\s*0\.5fr\)\)/s);
  assert.match(css, /max-width:\s*900px[\s\S]*\.app-command-center \.flow-dashboard__now,\s*\n\s*\.app-command-center \.flow-dashboard__actions\s*\{[^}]*grid-column:\s*auto/s);
  assert.match(css, /\.flow-dashboard__actions\s*\{[^}]*display:\s*flex[^}]*padding:\s*1px/s);
  assert.match(css, /\.flow-dashboard__ghost\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px[^}]*display:\s*inline-flex/s);
  assert.match(css, /max-width:\s*900px[\s\S]*\.app-command-center \.flow-dashboard__ghost\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/s);
  assert.match(css, /app-command-center \.flow-dashboard__tile:nth-of-type\(3\)\s*\{[^}]*grid-column:\s*auto/s);
  assert.match(cockpit, /const modelReady = computed\(\(\) => runtime\.aiReady\.value === true\)/);
  assert.match(cockpit, /activePanel === 'model'/);
  assert.match(cockpit, /<span>模型<\/span>/);
  assert.match(cockpit, /模型待配置/);
  assert.match(cockpit, /modelShortLabel/);
  assert.match(flowPanel, /model: '模型配置'/);
  assert.match(flowPanel, /@click="emit\('navigate', 'settings', 'ai'\)">打开模型设置<\/button>/);
  assert.match(cockpit, /aria-label="查看主客户端链路"/);
  assert.match(cockpit, /aria-label="查看指令记录"/);
  assert.match(css, /\.app-command-center\s*\{/);
  assert.match(css, /\.app-command-center \.flow-dashboard/);
  assert.match(css, /grid-template-rows:\s*72px auto minmax\(0,\s*1fr\)/);
});

test('native XiaoNian conversation is the cold-start client surface and keeps rich context controls', () => {
  assert.match(desktopShell, /const allowedViews = Object\.freeze\(\['xiaonian', 'workspace', 'plays', 'settings'\]\)/);
  assert.match(desktopShell, /const activeView = ref\(allowedViews\.includes\(routeParams\.get\('view'\)\) \? routeParams\.get\('view'\) : 'xiaonian'\)/);
  assert.match(desktopShell, /allowedWorkspaceSources = Object\.freeze\(\['library', 'ycy', 'dglab'\]\)/);
  assert.match(desktopShell, /target\?\.view !== 'workspace' \|\| target\?\.section !== 'waveform'/);
  assert.doesNotMatch(desktopShell, /xiaonian-desktop-view|getItem\([^)]*desktop-view/);
  assert.match(companionView, /data-testid="companion-view"/);
  assert.match(companionView, /aria-label="小念对话工作区"/);
  assert.match(companionView, /const workspaceDraftContext = computed/);
  assert.match(companionView, /state\.chatDraftContext\?\.kind === 'workspace'/);
  assert.match(runtime, /workspaceFocusRequest: null/);
  assert.match(companionView, /const workspaceRepairIntent = computed/);
  assert.match(companionView, /const workspaceAnchor = computed/);
  assert.match(companionView, /const workspaceReturnLabel = computed/);
  assert.match(companionView, /class="companion-compose__handoff" aria-label="来自工作区的草稿上下文"/);
  assert.match(companionView, /来自工作区/);
  assert.match(companionView, /定位轨道/);
  assert.match(companionView, /class="companion-compose__handoff-repair"/);
  assert.match(companionView, /只保留文字/);
  assert.match(companionView, /function dismissDraftContext\(\)/);
  assert.match(companionView, /function returnToWorkspace\(\)/);
  assert.match(companionView, /state\.workspaceFocusRequest = \{/);
  assert.match(companionView, /emit\('navigate', 'workspace', '', \{ source:/);
  assert.match(companionView, /if \(sent\) state\.chatDraftContext = null/);
  assert.match(companionView, /state\.chatDraftContext = null;\n\s*state\.chatDraft = prompt/);
  assert.match(companionView, /runtime\.sendChatDraft\(\)/);
  assert.match(companionView, /runtime\.toggleRecording/);
  assert.match(companionView, /runtime\.runSelectedScreenMode\(\)/);
  assert.match(companionView, /runtime\.launchContextMode\(mode\.key\)/);
  assert.match(companionView, /runtime\.setTtsEnabled/);
  assert.match(companionView, /runtime\.loadRoleCardCurrent\(\)/);
  assert.match(companionView, /runtime\.selectedDevice/);
  assert.match(companionView, /emit\('navigate', 'settings', 'devices'\)/);
  assert.doesNotMatch(companionView, /BLE|MQTT|PROVISION|SETUP FLOW|酒馆桥接|DeviceSpiritChat/);
  assert.match(css, /\.companion-workspace/);
  assert.match(css, /\.companion-thread/);
  assert.match(css, /\.companion-compose__handoff-repair/);
  assert.match(css, /\.companion-compose__handoff/);
  assert.match(css, /\.companion-compose__handoff button:focus-visible/);
  assert.match(css, /max-width:\s*680px[\s\S]*\.companion-compose__handoff\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto/s);
  assert.match(css, /max-width:\s*680px[\s\S]*\.companion-compose__handoff button:last-child\s*\{[^}]*display:\s*none/s);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('legacy welcome remains migration inventory and is absent from the default shell', () => {
  assert.match(welcome, /data-testid="welcome-view"/);
  assert.match(welcome, /ST IOT BRIDGE/);
  assert.match(welcome, /让剧情有体温/);
  assert.match(welcome, /const remainingSeconds = ref\(5\)/);
  assert.match(welcome, /remainingSeconds\.value = Math\.max\(0, remainingSeconds\.value - 1\)/);
  assert.match(welcome, /一、仅成年人，在合法、自愿、明确同意的场景中使用。/);
  assert.match(welcome, /五、继续使用即表示已阅读并自行承担法律、健康与设备安全责任。/);
  assert.match(welcome, /v-model="consentAccepted" type="checkbox"/);
  assert.match(welcome, /@click="enter\('studio'\)"[^>]*>开始使用</);
  assert.match(welcome, /@click="enter\('bridge'\)"[^>]*>配置模型 \/ 酒馆</);
  assert.doesNotMatch(desktopShell, /WelcomeView|welcomeOpen/);
});

test('Settings owns device control and diagnostics without a top-level control center', () => {
  assert.match(settingsView, /import DeviceControlCenter from '..\/components\/DeviceControlCenter\.vue'/);
  assert.match(settingsView, /key: 'devices',[^\n]*componentProps: \{ mode: 'settings' \}/);
  assert.match(settingsView, /key: 'ai',[^\n]*component: SettingsPanel/);
  assert.match(settingsView, /key: 'diagnostics',[^\n]*componentProps: \{ mode: 'diagnostics' \}/);
  assert.match(settingsView, /<KeepAlive>[\s\S]*<component :is="current\.component" :key="current\.key" v-bind="current\.componentProps" \/>/);
  assert.match(settingsView, /aria-label="设置分类"/);
  assert.doesNotMatch(desktopShell, /控制中心|DeviceAccessView|activeView === 'devices'/);
  assert.match(controlCenter, /validator: \(value\) => \['settings', 'diagnostics'\]\.includes\(value\)/);
  assert.match(controlCenter, /device-control-settings/);
  assert.match(controlCenter, /device-diagnostics/);
  assert.match(controlCenter, /runtime\.persistSelectedDevice/);
  assert.match(controlCenter, /runtime\.onlineDevices/);
  assert.match(controlCenter, /设备连接由主客户端管理/);
  assert.match(controlCenter, /实时输入与输出/);
  assert.match(controlCenter, /安全与输出边界/);
  assert.match(controlCenter, /短时通道测试/);
  assert.match(controlCenter, /最近控制记录/);
  assert.match(controlCenter, /props\.mode === 'settings'/);
  assert.match(controlCenter, /props\.mode === 'diagnostics'/);
  assert.doesNotMatch(controlCenter, /StatusCockpit|DeviceSpiritChat|FlowPanel|SETUP FLOW|扫描设备|填写 Wi-Fi|固件管理中心|BLE|MQTT/);
  assert.match(desktopShell, /data-testid="global-advanced-judgment"/);
  assert.doesNotMatch(settingsView, /native-diagnostics|settings-advanced-judgment|StatusCockpit|FlowPanel|高级判断/);
  assert.match(cockpit, /data-testid="status-cockpit"/);
  const regions = [
    ["'device'", 'deviceLabel'],
    ["'bridge'", '链路'],
    ["'output'", '输出'],
    ["'sensor'", '感应'],
    ["'safety'", '安全'],
    ["'model'", '模型'],
    ["'commands'", '记录'],
  ];
  for (const [panel, label] of regions) {
    assert.match(cockpit, new RegExp(`emit\\('toggle', ${panel}\\)[\\s\\S]*?${label}|${label}[\\s\\S]*?emit\\('toggle', ${panel}\\)`));
  }
  assert.match(cockpit, /runtime\.helpers\.deviceOutput\(device\.value\)/);
  assert.match(cockpit, /runtime\.helpers\.formatMetricValue\(pressure\)/);
  assert.match(controlCenter, /runtime\.helpers\.formatMetricValue\(metric\.value\)/);
  assert.match(cockpit, /state\.settings\?\.safetyConsentAccepted/);
});

test('legacy provisioning handoff remains available as migration inventory but not the default device page', () => {
  assert.match(provision, /data-testid="provision-handoff"/);
  for (const label of ['扫描设备', '填写 Wi-Fi', '确认环境', '等待上线']) assert.match(provision, new RegExp(label));
  assert.match(provision, /const payload = await runtime\.provisionStatus\?\.\(\)/);
  assert.match(provision, /配网已移交主客户端/);
  assert.match(provision, /小念不会直接扫描 BLE、保存 Wi-Fi 或启动 MQTT/);
  assert.match(provision, /由主客户端继续/);
  assert.match(provision, /@click="runtime\.refresh\(\)"/);
  assert.doesNotMatch(desktopShell + settingsView, /ProvisionHandoff/);
});

test('device spirit restores the large chat, consent gate, slash stops, tavern, and play entry', () => {
  assert.match(spiritChat, /data-testid="device-spirit-chat"/);
  assert.match(spiritChat, /<h2>设备精灵<\/h2>/);
  assert.match(spiritChat, /const consentSeconds = ref\(5\)/);
  assert.match(spiritChat, /使用对话前，请先确认安全和免责声明/);
  assert.match(spiritChat, /role="log" aria-live="polite"/);
  assert.match(spiritChat, /runtime\.sendChatDraft\(\)/);
  assert.match(spiritChat, /\/shock-off 暂停/);
  assert.match(spiritChat, /\/stop-all 终止/);
  assert.match(spiritChat, /openSillyTavern/);
  assert.match(spiritChat, /emit\('open-play', selectedPlayId\)/);
});

test('device spirit remains migration inventory and is absent from native default navigation', () => {
  assert.match(spiritChat, /@click="emit\('open-welcome'\)">查看完整引导<\/button>/);
  assert.doesNotMatch(desktopShell, /StudioView|DeviceSpiritChat|open-welcome/);
  assert.doesNotMatch(settingsView, /DeviceSpiritChat|设备精灵/);
});

test('advanced diagnostics retains raw telemetry, sampling and command audit', () => {
  assert.match(cockpit, /aria-label="查看指令记录"[\s\S]*@click="emit\('toggle', 'commands'\)"/);
  assert.match(desktopShell, /<FlowPanel[\s\S]*v-if="activePanel"[\s\S]*:panel="activePanel"/);
  assert.match(flowPanel, /watch\(\(\) => props\.panel, \(panel\) => \{\s*if \(panel === 'commands'\) void runtime\.loadAudit\(80\);\s*\}, \{ immediate: true \}\);/);
  assert.match(flowPanel, /@click="runtime\.loadAudit\(80\)"/);
  assert.match(controlCenter, /v-if="props\.mode === 'diagnostics'" class="control-center__live"/);
  assert.match(controlCenter, /control-center__operations--diagnostics/);
  assert.match(controlCenter, /if \(props\.mode === 'diagnostics'\) runtime\.loadAudit\(40\)/);
  assert.match(controlCenter, /const samplingPolicies = Object\.freeze\(\[/);
  assert.match(controlCenter, /活跃低延迟/);
  assert.match(controlCenter, /日常均衡/);
  assert.match(controlCenter, /闲置省电/);
  assert.match(controlCenter, /activeSamplingPolicy/);
  assert.match(controlCenter, /aria-label="诊断采样策略"/);
  assert.match(controlCenter, /{{ reportDelay }} ms · {{ activeSamplingPolicy\.outcome }}/);
  assert.doesNotMatch(controlCenter, /v-for="preset in \[250, 500, 1000, 2000\]"/);
  assert.doesNotMatch(controlCenter, /{{ preset }}ms/);
  assert.match(css, /\.control-center__sampling-policy/);
  assert.match(css, /\.control-center__sampling-note/);
  assert.doesNotMatch(css, /\.control-center__rate/);
  assert.match(controlCenter, /v-if="props\.mode === 'settings'" class="control-center__picker"/);
  assert.match(controlCenter, /v-else class="control-center__diagnostic-target"/);
  assert.match(controlCenter, /控制目标只在“设备与控制”中修改/);
  assert.doesNotMatch(settingsView, /FlowPanel|StatusCockpit/);
});

test('relocated device settings preserve guarded behavior without Tavern HUD composition', () => {
  assert.doesNotMatch(controlCenter, /酒馆桥接|cp-realtime-control-hud|collapsed|native-control__tabs|activeTab/);
  assert.doesNotMatch(css, /\.cp-realtime-control-hud|\.control-view(?:__|\s|\{|,)|\.native-control__|\.device-access__/);
  assert.match(controlCenter, /runtime\.setReportDelay\(value\)/);
  assert.match(controlCenter, /if \(!await runtime\.setReportDelay\(value\)\) reportDelay\.value = previous/);
  assert.match(controlCenter, /runtime\.startManualOutput\(\{[\s\S]*capability,[\s\S]*durationMs: 500/);
  assert.match(controlCenter, /首次点击预备，四秒内再次点击输出 0\.5 秒/);
  assert.match(controlCenter, /runtime\.loadAudit\(40\)/);
  assert.match(controlCenter, /repairPermission\(permissionStrength\)/);
  assert.match(controlCenter, /repairPermission\(permissionShock\)/);
  assert.match(controlCenter, /safetySection\.value\?\.scrollIntoView/);
  assert.ok((controlCenter.match(/runtime\.emergencyStop/g) || []).length >= 1);
  assert.match(desktopShell, /class="app-header__stop"[^>]*@click="runtime\.emergencyStop"/);
});

test('device settings own semantic safety controls and AI settings cannot duplicate them', () => {
  assert.match(controlCenter, /class="control-center__master-switch"/);
  assert.match(controlCenter, /设备控制总开关/);
  assert.match(controlCenter, /role="switch" type="checkbox"/);
  assert.match(controlCenter, /class="control-center__consent"/);
  assert.match(controlCenter, /查看并确认/);
  assert.match(controlCenter, /重新查看条款/);
  assert.match(controlCenter, /revokeConsent/);
  assert.match(controlCenter, /fieldset class="control-center__channels" :disabled="!form\.enabled"/);
  assert.match(controlCenter, /v-model="form\.ycyEnabled" role="switch"/);
  assert.match(controlCenter, /v-model="form\.dglabEnabled" role="switch"/);
  assert.match(controlCenter, /strengthMax: Number\(form\.strengthMax\)/);
  assert.match(controlCenter, /safetyConsentVersion: form\.consent/);
  assert.doesNotMatch(settings, /设备控制总开关|安全确认|strengthMax|voltageMax|maxDurationMs|cooldownMs|ycyEnabled|dglabEnabled|safetyConsent/);
  assert.match(settings, /AI 与主动回合/);
  assert.match(settings, /<strong>模型配置<\/strong>/);
  assert.match(settings, /state\.settings\?\.deepseekConfigured/);
  assert.match(settings, /模型凭据只由小念后台安全读取/);
  assert.match(settings, /runtime\.refresh\(\)/);
  assert.doesNotMatch(settings, /type="password"|apiKey|token|deepseekApiKey|groqApiKey/);
  assert.match(css, /\.control-center input\[role='switch'\]/);
  assert.match(css, /\.control-center__channels/);
  assert.match(css, /\.control-center__consent/);
  assert.match(css, /\.xn-model-status/);
  assert.doesNotMatch(css, /\.xn-switch-row--parent|\.xn-channel-fieldset|\.xn-consent-review|\.xn-input-unit|\.xn-limit-grid/);
  assert.match(css, /\.settings-view \.xn-settings-form \{[^}]*max-height: none;[^}]*overflow: visible;/);
});

test('all three pressure plays remain available and use the safe program engine', () => {
  const catalog = [
    ['pressure-lock', '气压锁紧'],
    ['pressure-pulse', '气压连击'],
    ['pressure-edge-3stage', '气压三阶段'],
  ];
  for (const [id, title] of catalog) {
    assert.match(plays, new RegExp(`id: '${id}'[\\s\\S]*?title: '${title}'`));
  }
  assert.match(plays, /<PlayRunner :play=/);
  assert.match(playRunner, /data-testid="play-runner"/);
  assert.match(playRunner, /type: 'program'/);
  assert.match(playRunner, /shockEnabled: false/);
  assert.match(playRunner, /props\.play\.id === 'pressure-lock'/);
  assert.match(playRunner, /props\.play\.id === 'pressure-pulse'/);
  assert.match(playRunner, /runtime\.startGame\(\{ \.\.\.built, deviceId:/);
  assert.match(playRunner, /@click="runtime\.stopGame"/);
});

test('pet dimensions and controls stay aligned with the original component', () => {
  assert.match(css, /\.xn-pet__orb\s*\{[^}]*min-width:\s*204px/is);
  assert.match(css, /\.xn-panel\s*\{[^}]*width:\s*min\(364px,\s*calc\(100vw - 24px\)\)/is);
  assert.match(css, /data-density='roomy'[^}]*\.xn-panel\s*\{[^}]*width:\s*min\(390px/is);
  assert.doesNotMatch(pet, /xn-pet__quick-stop|xn-safety-rail|刷新状态|颜色主题/);
  assert.doesNotMatch(css, /\.xn-pet__quick-stop|\.xn-safety-rail/);
});

test('pet uses the first-party brand asset as a stable placeholder and a bounded expanded identity', () => {
  const petCss = read('frontend', 'src', 'styles', 'pet.css');
  const nativeDesktopCss = read('frontend', 'src', 'styles', 'native-desktop.css');
  assert.match(avatar, /import xiaonianIconUrl from '\.\.\/\.\.\/\.\.\/assets\/app-icon\.svg\?url'/);
  assert.match(avatar, /<img[\s\S]*:src="xiaonianIconUrl"[\s\S]*aria-hidden="true"[\s\S]*draggable="false"/);
  assert.doesNotMatch(avatar, /<svg|data-feature=|xn-avatar__(?:eye|face|ear|hair|cheek|mouth)/);
  assert.match(petCss, /--xn-avatar-size:\s*52px/);
  assert.match(petCss, /\.xn-avatar\s*\{[^}]*aspect-ratio:\s*1[^}]*object-fit:\s*contain/is);
  assert.match(petCss, /\.xn-pet__avatar\s*\{[^}]*width:\s*var\(--xn-avatar-size\)[^}]*height:\s*var\(--xn-avatar-size\)/is);
  assert.doesNotMatch(petCss, /xn-pet__(?:ear|hair|bang|eye|cheek|mouth)|--xn-face-unit/);
  assert.doesNotMatch(petCss, /@keyframes\s+xn(?:Float|Blink|Drift)|\.xn-pet__(?:avatar|halo)\s*\{[^}]*animation:/is);
  assert.match(petCss, /data-motion='soft'\]\s*\{\s*--xn-panel-motion-duration:\s*0\.28s/);
  assert.match(pet, /const NATIVE_ORB_MASTER_DIAMETER = 72/);
  assert.match(pet, /'--xn-orb-scale':\s*\(nativeLayout\.orbDiameter \/ NATIVE_ORB_MASTER_DIAMETER\)\.toFixed\(6\)/);
  assert.match(nativeDesktopCss, /data-pet-host='native'\]\s+\.xn-pet__orb-visual\s*\{[^}]*width:\s*72px[^}]*height:\s*72px[^}]*transform:\s*translate\(-50%, -50%\) scale\(var\(--xn-orb-scale, 1\)\)/is);
  assert.match(nativeDesktopCss, /data-pet-host='native'\]\s+\.xn-pet__orb-visual\s*\{[^}]*box-shadow:\s*0 2px 4px rgba\(31, 54, 66, 0\.16\)/is);
  assert.match(nativeDesktopCss, /data-theme='dark'\]\[data-surface='pet'\]\[data-pet-host='native'\]\s+\.xn-pet__orb-visual\s*\{[^}]*box-shadow:\s*0 1px 3px rgba\(0, 0, 0, 0\.22\)/is);
  assert.match(nativeDesktopCss, /data-surface='pet'\]\s+\.xn-panel\s*\{[^}]*box-shadow:\s*0 2px 6px rgba\(31, 54, 66, 0\.16\)/is);
  assert.match(nativeDesktopCss, /data-theme='dark'\]\[data-surface='pet'\]\[data-pet-host='native'\]\s+\.xn-panel\s*\{[^}]*box-shadow:\s*0 2px 6px rgba\(0, 0, 0, 0\.28\)/is);
  assert.doesNotMatch(nativeDesktopCss, /data-pet-host='native'\]\s+\.xn-pet__orb-visual\s*\{[^}]*box-shadow:\s*0 (?:18px 44px|26px 62px)/is);
  assert.match(nativeDesktopCss, /data-pet-host='native'\]\s+\.xn-pet__avatar\s*\{[^}]*--xn-avatar-size:\s*52px/is);
  assert.doesNotMatch(nativeDesktopCss, /--xn-avatar-size:\s*calc\(var\(--xn-orb-diameter/);
  assert.doesNotMatch(nativeDesktopCss, /\.xn-pet__avatar\s*\{[^}]*--xn-avatar-size:\s*max\(42px,\s*calc\(var\(--xn-orb-diameter, 72px\) - 20px\)\)/is);
  assert.match(nativeDesktopCss, /data-pet-mode='expanded'\]\s+\.xn-pet__orb,[\s\S]*data-pet-mode='expanded'\]\s+\.xn-pet__orb-resize\s*\{\s*display:\s*none/);
  assert.match(pet, /<XiaoNianAvatar class="xn-panel__avatar" \/>/);
  assert.match(petCss, /\.xn-panel__avatar\s*\{[^}]*width:\s*38px[^}]*height:\s*38px[^}]*flex:\s*0 0 38px/is);
  assert.match(petCss, /@media \(max-width:\s*620px\)[\s\S]*\.xn-panel__icon-action\s*\{[^}]*width:\s*44px[^}]*min-width:\s*44px[^}]*min-height:\s*44px/is);
  assert.match(nativeDesktopCss, /data-pet-host='web'\]\s+\.xn-panel__icon-action\s*\{[^}]*width:\s*44px[^}]*min-width:\s*44px[^}]*min-height:\s*44px/is);
});

test('native pet surface exposes one keyboard resize grip while retaining all pointer edges', () => {
  const petSurface = fs.readFileSync(path.join(root, 'frontend/src/components/PetSurface.vue'), 'utf8');
  const nativeInteractions = fs.readFileSync(path.join(root, 'frontend/src/nativePetWindowInteractions.mjs'), 'utf8');
  const nativeDesktopCss = fs.readFileSync(path.join(root, 'frontend/src/styles/native-desktop.css'), 'utf8');
  for (const edge of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']) {
    assert.match(petSurface, new RegExp(`edge: '${edge}'`));
  }
  assert.match(petSurface, /handle\.edge === 'se' \? 0 : -1/);
  assert.match(petSurface, /kind: 'resize-card'/);
  assert.match(pet, /class="xn-pet__orb-resize"/);
  assert.match(pet, /kind: 'resize-orb'/);
  assert.match(petSurface, /aria-label="拖动小念窗口；方向键微调位置"/);
  assert.match(pet, /nativeWindowController\.begin\(event, \{ kind: 'move' \}\)/);
  assert.match(nativeInteractions, /Math\.hypot\(dx, dy\) > 5/);
  assert.match(nativeInteractions, /interactionId:[\s\S]*sequence,[\s\S]*dx,[\s\S]*dy/);
  assert.match(nativeInteractions, /setPetWindowLayoutMode/);
  assert.match(nativeDesktopCss, /\[data-pet-mode='compact'\] \.pet-surface__resize \{ display: none; \}/);
  assert.match(nativeDesktopCss, /--xn-orb-diameter/);
  assert.match(nativeDesktopCss, /--xn-card-width/);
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
  assert.doesNotMatch(waveform, /accept="\.pulse,text\/plain"|runtime\.importPulseWaveform|importPulseFile/);
  assert.match(waveform, /v-if="draftUnsaved"[^>]*title="保存候选波形"/);
  assert.match(waveform, /runtime\.saveWaveformDraft/);
  assert.match(waveform, /v-if="canRate" class="wave-feedback"/);
  assert.match(waveform, /sendFeedback\('tooWeak'\)/);
  assert.match(waveform, /sendFeedback\('fit'\)/);
  assert.match(waveform, /sendFeedback\('tooStrong'\)/);
  assert.doesNotMatch(waveform, /\.pulse 未接入|importJson|wave-import/);
});

test('pet link tab keeps adapter handoff and projects one waveform workspace without full editors', () => {
  const template = link.slice(link.indexOf('<template>'));
  const overview = template.slice(template.indexOf('<template v-else>'));
  const orderedLabels = ['多设备联动', 'adapterCoverageLine', '第三方桥', 'gameAdapterLine', '输出预演', '波形工作台', '波形库', '导入文件', '录制动作'];
  let offset = -1;
  for (const label of orderedLabels) {
    const next = overview.indexOf(label, offset + 1);
    assert.ok(next > offset, `${label} should preserve the original order`);
    offset = next;
  }
  assert.doesNotMatch(link, /xn-device-console|xn-reporting-row|状态刷新/);
  assert.match(link, /@click="view = 'bridge'">第三方桥<\/button>/);
  assert.doesNotMatch(link, /import (?:WaveformStudio|YcyReplayStudio|DglabPulseReplayStudio)/);
  assert.doesNotMatch(link, /<(?:WaveformStudio|YcyReplayStudio|DglabPulseReplayStudio)/);
  assert.match(link, /navigateMainWindow\?\.\(`workspace\.waveform\.\$\{source\}`\)/);
  assert.match(link, /waveformActivity\.kind !== 'idle'/);
  assert.match(link, /@click="runtime\.emergencyStop">STOP<\/button>/);
});

test('one native waveform workspace owns material intake without duplicating the global status rail', () => {
  assert.match(workspaceView, /data-testid="waveform-workspace"/);
  assert.match(workspaceView, /\{ key: 'library',[\s\S]*component: WaveformStudio \}/);
  assert.match(workspaceView, /\{ key: 'ycy',[\s\S]*component: YcyReplayStudio \}/);
  assert.match(workspaceView, /\{ key: 'dglab',[\s\S]*component: DglabPulseReplayStudio \}/);
  assert.match(workspaceView, /key: 'library', label: '波形库'/);
  assert.match(workspaceView, /key: 'dglab', label: '导入文件', shortLabel: '导入文件'/);
  assert.match(workspaceView, /key: 'ycy', label: '录制动作', shortLabel: '录制动作'/);
  assert.doesNotMatch(workspaceView, /label: '图库|label: '现有波形'|label: 'Pulse 文件'|label: 'DG-Lab Pulse'|Pulse\/JSON/);
  assert.match(workspaceView, /<component :is="currentSource\.component" embedded intake-only \/>/);
  assert.match(workspaceView, /<SceneProjectPanel ref="scenePanel" :source="source" @request-materials="showSourcePanel" @ask-xiaonian="askXiaonianFromWorkspace" \/>/);
  assert.match(workspaceView, /handledWorkspaceFocusRequestId/);
  assert.match(workspaceView, /scenePanel\.value\?\.focusWorkspaceObject\?\.\(request\)/);
  assert.match(workspaceView, /watch\(\(\) => state\.workspaceFocusRequest\?\.id/);
  assert.match(workspaceView, /onActivated\(\(\) => \{ void applyWorkspaceFocusRequest\(\); \}\)/);
  assert.match(workspaceView, /sourcePanel\.value\.scrollIntoView/);
  assert.ok(workspaceView.indexOf('<SceneProjectPanel') < workspaceView.indexOf('<details ref="sourcePanel"'));
  assert.ok(workspaceView.indexOf('<SceneProjectPanel') < workspaceView.indexOf('<KeepAlive>'));
  assert.doesNotMatch(workspaceView, /id="waveformIntakeTitle"|class="waveform-workspace__intake"|WORKSPACE \/ WAVEFORM/);
  assert.match(sceneProject, /sourceChoices = Object\.freeze/);
  assert.match(sceneProject, /const materialWorkbench = reactive/);
  assert.match(sceneProject, /sourceMaterialOptions = computed/);
  assert.match(sceneProject, /materialShelfItems = computed/);
  assert.match(sceneProject, /orderedSourceMaterialOptions = computed/);
  assert.match(sceneProject, /hiddenMaterialCount = computed/);
  assert.match(sceneProject, /previewingMaterial = computed/);
  assert.match(sceneProject, /pinnedPreviewingMaterial = computed/);
  assert.match(sceneProject, /timelineGroups = computed/);
  assert.match(sceneProject, /PREVIEW_TARGET_VISIBLE_LIMIT = 12/);
  assert.match(sceneProject, /previewOutputTargets = computed/);
  assert.match(sceneProject, /previewTargetOverflowCount = computed/);
  assert.doesNotMatch(sceneProject, /previewTargets = computed\(\(\) => \(Array\.isArray\(previewRun\.value\?\.outputTargets\) \? previewRun\.value\.outputTargets : \[\]\)\.slice\(0, 12\)\)/);
  assert.match(sceneProject, /previewOutputTargets\.value\.slice\(0, PREVIEW_TARGET_VISIBLE_LIMIT\)/);
  assert.match(sceneProject, /previewTargetOverflowCount[\s\S]*还有 \{\{ previewTargetOverflowCount \}\} 个目标/);
  assert.match(sceneProject, /trackMatrixRows = computed/);
  assert.match(sceneProject, /timelineRows = computed\(\(\) => \{[\s\S]*for \(const matrixRow of trackMatrixRows\.value\)/);
  assert.doesNotMatch(sceneProject, /timelineRows = computed\(\(\) => \{[\s\S]{0,500}for \(const slot of displaySlots\.value\)/);
  assert.match(sceneProject, /slotId: matrixRow\.slotId \|\| matrixRow\.key/);
  assert.match(sceneProject, /timelineGroups = computed\(\(\) => \{[\s\S]*const groupKey = row\.slotId \|\| row\.key/);
  assert.doesNotMatch(sceneProject, /const byLabel = new Map\(\)/);
  assert.match(sceneProject, /function normalizeTimelineInteger/);
  assert.match(sceneProject, /function normalizeTimelineMs/);
  assert.match(sceneProject, /function normalizeTimelineLoopCount/);
  assert.match(sceneProject, /normalizeTrackClip[\s\S]*normalizeTimelineMs/);
  assert.match(sceneProject, /updateTrackClip[\s\S]*normalizeTimelineMs/);
  assert.match(sceneProject, /class="scene-project__material-shelf"/);
  assert.match(sceneProject, /COLLAPSED_MATERIAL_CARD_LIMIT/);
  assert.match(sceneProject, /COLLAPSED_MATERIAL_CARD_LIMIT = 18/);
  assert.match(sceneProject, /expanded: false/);
  assert.match(sceneProject, /selectedIds: \[\]/);
  assert.match(sceneProject, /lastAssignedSummary: ''/);
  assert.match(sceneProject, /previewIntentId: ''/);
  assert.match(sceneProject, /previewIntentSource: ''/);
  assert.match(workbenchMaterialRecords, /MATERIAL_RECORD_SCHEMA_VERSION = 'xiaonian\.material-record\.v1'/);
  assert.match(workbenchMaterialRecords, /export function buildWaveformMaterialIdentity/);
  assert.match(workbenchMaterialRecords, /export function createWorkbenchMaterialRecord/);
  assert.match(workbenchMaterialRecords, /export function materialRecordsByDuplicateReview/);
  assert.match(workbenchMaterialRecords, /export function createMaterialClipReference/);
  assert.match(workbenchMaterialRecords, /export function resolveMaterialClipReference/);
  assert.match(workbenchMaterialRecords, /FORBIDDEN_FIELD_RE/);
  assert.match(workbenchMaterialRecords, /forbids private or physical field/);
  assert.match(waveformProjectDraft, /from '\.\/workbenchMaterialRecords\.mjs'/);
  assert.match(waveformProjectDraft, /export \{ buildWaveformMaterialIdentity \}/);
  assert.match(waveformProjectDraft, /sourceLibraryMaterials[\s\S]*createWorkbenchMaterialRecord/);
  assert.match(waveformProjectDraft, /sourceAdapterMaterial[\s\S]*createWorkbenchMaterialRecord/);
  assert.doesNotMatch(waveformProjectDraft, /function withMaterialIdentity/);
  assert.doesNotMatch(waveformProjectDraft, /\.\.\.buildWaveformMaterialIdentity\(material\)/);
  assert.match(sceneProject, /MATERIAL_RECORDS_STORAGE_KEY/);
  assert.match(sceneProject, /from '..\/workbenchMaterialRecords\.mjs'/);
  assert.match(sceneProject, /createMaterialClipReference/);
  assert.match(sceneProject, /materialVersion/);
  assert.match(sceneProject, /fallback/);
  assert.match(sceneProject, /readMaterialRecordState/);
  assert.match(sceneProject, /writeMaterialRecordState/);
  assert.match(sceneProject, /favoriteIds: persistedMaterialRecords\.favoriteIds/);
  assert.match(sceneProject, /materialFavoriteById/);
  assert.match(sceneProject, /toggleMaterialFavorite/);
  assert.match(sceneProject, /materialFavorite\(item\)/);
  assert.match(sceneProject, /materialDisplayItems = computed/);
  assert.match(sceneProject, /remainingMaterialCardCount = computed/);
  assert.match(sceneProject, /selectedBatchMaterials = computed/);
  assert.match(sceneProject, /selectedBatchMaterialCount = computed/);
  assert.doesNotMatch(sceneProject, /materialBatchAssignmentPlan = computed/);
  assert.match(sceneProject, /materialBatchAssignmentHint = computed/);
  assert.match(sceneProject, /:data-expanded="materialWorkbench\.expanded \? 'true' : 'false'"/);
  assert.match(sceneProject, /:data-has-selection="selectedBatchMaterialCount \? 'true' : 'false'"/);
  assert.match(sceneProject, /class="scene-project__material-mini-rail"/);
  assert.match(sceneProject, /:data-expanded="materialWorkbench\.expanded"/);
  assert.match(sceneProject, /class="scene-project__material-mini-item"/);
  assert.match(sceneProject, /class="scene-project__material-mini-card"/);
  assert.match(sceneProject, /class="scene-project__material-favorite"/);
  assert.match(sceneProject, /:data-favorite="materialFavorite\(item\) \? 'true' : 'false'"/);
  assert.match(sceneProject, /:aria-pressed="materialFavorite\(item\) \? 'true' : 'false'"/);
  assert.match(sceneProject, /<Star :size="10" aria-hidden="true" \/>/);
  assert.match(sceneProject, /class="scene-project__material-batch-actions"/);
  assert.match(sceneProject, /class="scene-project__material-expand"/);
  assert.match(sceneProject, /class="scene-project__material-restore-all"/);
  assert.match(sceneProject, /MATERIAL_PREVIEW_BAR_COUNT = 10/);
  assert.match(sceneProject, /materialPreviewBars/);
  assert.match(sceneProject, /materialDuplicateGroupSizes = computed/);
  assert.match(sceneProject, /materialDuplicateCount/);
  assert.match(sceneProject, /materialDuplicateHint/);
  assert.match(sceneProject, /materialBodyLabel/);
  assert.match(sceneProject, /materialDurationLabel/);
  assert.match(sceneProject, /materialQualityLabel/);
  assert.match(sceneProject, /materialPreviewHint/);
  assert.match(sceneProject, /function materialMiniTitleLabel\(item\)/);
  assert.ok(sceneProject.includes(".replace(/^同形样本\\s*/, '同形')"));
  assert.match(sceneProject, /materialChipAriaLabel/);
  assert.match(sceneProject, /activePreviewMaterialId = computed/);
  assert.match(sceneProject, /startMaterialNaturalPreview/);
  assert.match(sceneProject, /clearMaterialNaturalPreview/);
  assert.match(sceneProject, /materialPreviewIntent/);
  assert.match(sceneProject, /handleMaterialCardKeydown/);
  assert.match(sceneProject, /class="scene-project__material-grip[^"]*"/);
  assert.match(sceneProject, /调整波形顺序/);
  assert.match(sceneProject, /reorderShelfMaterial/);
  assert.match(sceneProject, /startMaterialPointerReorder/);
  assert.match(sceneProject, /handleMaterialReorderKeydown/);
  assert.match(sceneProject, /dropShelfMaterial\(\$event, item\)/);
  assert.match(sceneProject, /hideShelfMaterial\(item\)/);
  assert.match(sceneProject, /restoreHiddenMaterials/);
  assert.match(sceneProject, /toggleMaterialPoolExpanded/);
  assert.match(sceneProject, /toggleMaterialBatchSelection/);
  assert.match(sceneProject, /activateShelfMaterial/);
  assert.match(sceneProject, /trackAcceptsMaterial/);
  assert.doesNotMatch(sceneProject, /orderedMaterialTargetsFor|buildMaterialAssignmentPlan|materialAssignmentTargetName/);
  assert.match(sceneProject, /startMaterialTimelineDrag/);
  assert.match(sceneProject, /appendMaterialsToTrackCell/);
  assert.match(sceneProject, /dropMaterialOnTimeline/);
  assert.match(sceneProject, /previewSelectedMaterials/);
  assert.match(sceneProject, /hideSelectedShelfMaterials/);
  assert.match(sceneProject, /已加入 \$\{added\} 段/);
  assert.match(sceneProject, /已收藏/);
  assert.match(sceneProject, /已取消收藏/);
  assert.match(sceneProject, /同形\$\{count\}/);
  assert.match(sceneProject, /return '拖入';/);
  assert.doesNotMatch(sceneProject, /return '拖入时间线';/);
  assert.doesNotMatch(sceneProject, /同形 \$\{count\}/);
  assert.match(sceneProject, /class="scene-project__material-duplicate-note"/);
  assert.match(sceneProject, /:data-duplicate="materialDuplicateHint\(item\) \? 'true' : 'false'"/);
  assert.match(sceneProject, /拖动中 · 放到目标波形即可重排/);
  assert.match(sceneProject, /拖到时间线/);
  assert.match(sceneProject, /已调整顺序/);
  assert.match(sceneProject, /Alt\+ArrowLeft Alt\+ArrowRight Alt\+ArrowUp Alt\+ArrowDown/);
  assert.doesNotMatch(sceneProject, /replacementId|firstVisibleMaterialIdExcluding/);
  const materialShelfTemplate = sceneProject.slice(
    sceneProject.indexOf('class="scene-project__material-shelf"'),
    sceneProject.indexOf('<nav class="scene-project__source-adapters"'),
  );
  assert.doesNotMatch(materialShelfTemplate, />前移<|>后移|class="scene-project__material-drawer"|class="scene-project__material-chip"|class="scene-project__material-check"|class="scene-project__material-detail/);
  assert.doesNotMatch(sceneProject, /class="scene-project__material-drawer"|class="scene-project__material-chip"|class="scene-project__material-select"|class="scene-project__material-controls"|class="scene-project__material-check"|class="scene-project__material-detail/);
  assert.match(sceneProject, /class="scene-project__source-adapters"/);
  assert.match(sceneProject, /class="scene-project__lane-group"/);
  assert.match(sceneProject, /class="scene-project__lane-group-head"/);
  assert.match(sceneProject, classAttr('scene-project__lane-stack'));
  assert.match(sceneProject, classAttr('scene-project__lane-stack--nle'));
  assert.match(sceneProject, /aria-label="统一波形池"/);
  assert.match(sceneProject, /单击选中，拖到可接收的时间线追加\/叠放；杯体、灌肠和震动使用各自动作曲线。/);
  assert.match(sceneProject, /缩略预览 · 不输出设备/);
  assert.match(sceneProject, /正在缩略预览 [^，]+，只看波形和体感，不输出设备。/);
  assert.match(sceneProject, /已移出当前工作台/);
  assert.match(sceneProject, /源波形保留/);
  assert.doesNotMatch(sceneProject, /等待素材|目标素材|未删除源素材/);
  assert.doesNotMatch(sceneProject, /state\.waveforms\s*=\s*|state\.waveforms\.splice|delete\s+state\.waveforms/);
  assert.doesNotMatch(sceneProject, /favoriteIds\s*=\s*state\.|state\.favorite|chatMemory.*favorite/i);
  assert.doesNotMatch(sceneProject, /class="scene-project__source-dock"|class="scene-project__source-tabs"/);
  assert.doesNotMatch(sceneProject, /sample-gallery|concept-poster|standalone-sample/);
  assert.doesNotMatch(workspaceView, /<aside class="waveform-workspace__rail"|contextRows = computed|emit\('navigate', row\.repair, row\.section\)/);
  assert.doesNotMatch(workspaceView, /waveform-workspace__flow|targetFlowLabel|targetFlowActive/);
  assert.match(workspaceView, /runtime\.waveformActivity/);
  assert.match(workspaceView, /runtime\.stopYcyAudioFollow/);
  assert.match(workspaceView, /runtime\.stopWaveform/);
  assert.match(workspaceView, /runtime\.stopYcyReplay/);
  assert.match(workspaceView, /runtime\.stopDglabReplay/);
  assert.match(waveform, /runtime\.waveformOwnershipBlocker\('waveform'\)/);
  assert.match(ycyReplay, /runtime\.waveformOwnershipBlocker\('ycy'\)/);
  assert.match(ycyReplay, /runtime\.waveformOwnershipBlocker\('audio'/);
  assert.match(dglabReplay, /runtime\.waveformOwnershipBlocker\('dglab'\)/);
  for (const label of ['脉冲频率', '帧间隔', '幅值范围', '总时长']) assert.match(dglabReplay, new RegExp(label));
  assert.match(dglabReplay, /frequencyLabel/);
  assert.match(dglabReplay, /frameIntervalLabel/);
  assert.match(dglabReplay, /FILE INTAKE/);
  assert.doesNotMatch(dglabReplay, /<strong>pulse 回放<\/strong>/);
  assert.match(css, /\.waveform-workspace__body/);
  assert.doesNotMatch(css, /\.waveform-workspace__rail|\.waveform-workspace__context|\.waveform-workspace__contract/);
});

test('waveform arrangement follows one task path instead of disconnected control islands', () => {
  for (const label of ['脉冲频率', '脉冲周期', '脉冲宽度', '片段时长', '每拍时长', '倒计时']) {
    assert.match(sceneProject, new RegExp(label));
  }
  for (const label of ['DG-Lab 电击主机', 'YCY/Yokonex EMS', 'CUNZHI01', 'YCY 飞机杯', 'YCY 灌肠机', 'CUNZHI01 M 震动动作']) {
    assert.match(sceneProject, new RegExp(label));
  }
  for (const profile of ['dglab.coyote.v3', 'dglab.coyote.v4', 'ycy.ems.v1', 'ycy.ems.v2', 'cunzhi01.first-party']) {
    assert.match(sceneProject, new RegExp(profile.replaceAll('.', '\\.')));
  }
  assert.match(sceneProject, /projectForCompatibilityCheck\(project\)/);
  assert.match(sceneProject, /runtime\.compileWaveformProject\(projectForCompatibilityCheck\(draftState\.value\.project\), draftState\.value\.bindings\)/);
  assert.match(sceneProject, /buildWorkspaceSceneProjectV2/);
  assert.match(sceneProject, /summarizeWorkspaceSceneProjectV2/);
  assert.match(sceneProject, /sceneSlots = computed/);
  for (const label of ['时间线', '正在编辑', '小念正在陪伴', '小念当前判断', '波形池', '轨道', '补充波形', '检查编排', '设备轨道', '设备联动', '编排检查', '设备实例', '输出轨道', '待证据', '全局默认', '强弱', '速度', '循环', '片段时长', '倒计时', '设备翻译', '设备翻译与校准', '检查类型兼容性', '不输出设备']) {
    assert.match(sceneProject, new RegExp(label));
  }
  assert.ok(sceneProject.indexOf('class="scene-project__command-hero"') < sceneProject.indexOf('class="scene-project__board"'));
  assert.match(sceneProject, /class="scene-project__board" data-layout="timeline-theater"/);
  assert.match(sceneProject, /class="scene-project__board-shell" data-layout="canvas-dominant-stage"/);
  assert.match(sceneProject, /class="scene-project__timeline" data-layout="timeline-theater-canvas"/);
  assert.ok(sceneProject.indexOf('class="scene-project__board"') < sceneProject.indexOf('class="scene-project__timeline"'));
  assert.ok(sceneProject.indexOf('class="scene-project__timeline"') < sceneProject.indexOf('class="scene-project__material-shelf"'));
  assert.ok(sceneProject.indexOf('class="scene-project__material-shelf"') < sceneProject.indexOf('class="scene-project__ruler"'));
  assert.ok(sceneProject.indexOf('class="scene-project__ruler"') < sceneProject.indexOf('class="scene-project__lanes"'));
  assert.ok(classIndex(sceneProject, 'scene-project__lanes') < classIndex(sceneProject, 'scene-project__templates'));
  assert.ok(classIndex(sceneProject, 'scene-project__lane-group-head') < classIndex(sceneProject, 'scene-project__lane-stack'));
  const centralTimeline = sceneProject.slice(
    classIndex(sceneProject, 'scene-project__lanes'),
    classIndex(sceneProject, 'scene-project__templates'),
  );
  assert.match(centralTimeline, classAttr('scene-project__lane-stack--nle'));
  assert.match(centralTimeline, classAttr('scene-project__lane-inline-meta'));
  assert.match(centralTimeline, classAttr('scene-project__lane-canvas'));
  assert.doesNotMatch(centralTimeline, /scene-project__device-workbench|scene-project__channel-deck|scene-project__channel-map|scene-project__lane-current-controls|scene-project__lane-position-control/);
  assert.ok(sceneProject.indexOf('class="scene-project__lanes"') < sceneProject.indexOf('class="scene-project__track-editor"'));
  assert.ok(sceneProject.indexOf('class="scene-project__track-editor"') < sceneProject.indexOf('class="scene-project__default-dock"'));
  assert.ok(sceneProject.indexOf('class="scene-project__default-dock"') < sceneProject.indexOf('class="scene-project__sidecar-panel scene-project__review-dock"'));
  assert.match(sceneProject, /class="scene-project__sidecar" data-layout="selected-object-dock"/);
  assert.match(sceneProject, /class="scene-project__default-dock" data-layout="compact-defaults"/);
  assert.match(sceneProject, /class="scene-project__default-chip-strip"/);
  assert.doesNotMatch(sceneProject, /scene-project__sidecar-panel--controls|scene-project__control-deck|scene-project__quick|scene-project__deck-head|scene-project__feeling-rails|scene-project__timing-grid/);
  assert.ok(sceneProject.indexOf('class="scene-project__preview"') < sceneProject.indexOf('class="scene-project__compatibility scene-project__sync"'));
  assert.ok(sceneProject.indexOf('class="scene-project__fleet-strip"') < sceneProject.indexOf('class="scene-project__ruler"'));
  assert.doesNotMatch(sceneProject, /联动编队|设备编队|同步预演草稿|手感时间盘|当前操作|开始虚拟预演|设备槽/);
  assert.doesNotMatch(sceneProject, /专业设置/);
  assert.match(sceneProject, /channels:\s*\{\s*A:\s*true,\s*B:\s*true\s*\}/);
  assert.match(sceneProject, /strengthPresets = Object\.freeze/);
  assert.match(sceneProject, /speedPresets = Object\.freeze/);
  assert.match(sceneProject, /loopDurationPresets = Object\.freeze/);
  assert.match(sceneProject, /trackLoopDurationPresets = Object\.freeze/);
  assert.match(sceneProject, /countdownPresets = Object\.freeze/);
  assert.match(sceneProject, /loopDurationMs: 8000/);
  assert.match(sceneProject, /totalDurationMs: 0/);
  for (const label of ['多主机同台', '一页联动', '三设备错峰', '联动模板', '推荐工程', '透明工程模板', '可拆', '不是黑盒播放', '灌肠 \\+ 双主机', '杯体 \\+ 电击', '轻触', '轻柔', '舒适', '起伏', '明显', '推进', '强烈', '峰值', '慢推', '舒缓', '呼吸', '平稳', '跟拍', '紧凑', '追赶', '快速', '冲刺', '15 秒', '45 秒', '2 分', '5 分', '10 分', '杯体动作', '电机值', '注入', '排出', '泵体校准', 'DG-Lab V4', 'DG-Lab V3', 'YCY EMS V2', 'YCY EMS V1', 'YCY 飞机杯 V2', 'YCY 飞机杯 V3', '待证据', 'YCY 灌肠机 V1 不显示流速/水温/充气']) {
    assert.match(sceneProject, new RegExp(label));
  }
  for (const label of ['波形', '片段', '循环', '起点', '倒计时', '计入', '独立', '当前轨道共']) {
    assert.match(sceneProject, new RegExp(label));
  }
  assert.match(sceneProject, /projectTemplates = Object\.freeze/);
  assert.match(sceneProject, /key: 'dual-dg-ycy-cunzhi'/);
  assert.match(sceneProject, /'dglab\.coyote\.v4': 2/);
  assert.match(sceneProject, /'ycy\.cup\.v1': 1/);
  assert.match(sceneProject, /edits:\s*\[/);
  assert.match(sceneProject, /trackCellOverrides\[templateTrackEditKey\(track\)\]/);
  assert.match(sceneProject, /activeTemplateKey\.value = template\.key/);
  assert.match(sceneProject, /selectedTrackKey\.value = selected/);
  assert.doesNotMatch(sceneProject, /arrangementPresets = Object\.freeze|applyArrangementPreset\(preset\)/);
  assert.match(sceneProject, /sourceFallbackLabels = Object\.freeze/);
  assert.match(sceneProject, /timelineSource = computed/);
  assert.match(sceneProject, /sourceIsIntakeOnly = computed/);
  assert.match(sceneProject, /sourceHasOwnTimelineMaterial/);
  assert.match(sceneProject, /buildWorkspaceWaveformProject\(\{ source: timelineSource\.value/);
  assert.match(sceneProject, /入口已打开/);
  assert.match(sceneProject, /materialShelfItems = computed/);
  assert.match(sceneProject, /sourceMaterialOptions = computed/);
  assert.ok(
    sceneProject.indexOf("if (pinnedPreviewingMaterial.value) return '预览中 · 不输出';") <
      sceneProject.indexOf('if (materialWorkbench.lastAssignedSummary) return materialWorkbench.lastAssignedSummary;'),
    'explicit output-free material preview status must outrank stale drag/drop feedback',
  );
  assert.match(sceneProject, /function previewSelectedMaterials\(\)[\s\S]*materialWorkbench\.lastAssignedSummary = ''[\s\S]*materialWorkbench\.previewId = first\.value/s);
  assert.match(sceneProject, /function startMaterialTimelineDrag\([\s\S]*materialWorkbench\.previewId = ''[\s\S]*clearMaterialNaturalPreview\(\)/s);
  assert.match(sceneProject, /function startMaterialPointerReorder\([\s\S]*materialWorkbench\.previewId = ''[\s\S]*clearMaterialNaturalPreview\(\)/s);
  assert.match(sceneProject, /function reorderShelfMaterial\([\s\S]*materialWorkbench\.previewId = ''[\s\S]*const visibleIds = materialOptions\.value/s);
  assert.match(sceneProject, /materialWorkbench\.order/);
  assert.match(sceneProject, /materialWorkbench\.hiddenIds/);
  assert.match(sceneProject, /materialWorkbench\.previewId/);
  assert.match(sceneProject, /materialWorkbench\.dragId/);
  assert.match(sceneProject, /materialWorkbench\.dropId/);
  assert.match(sceneProject, /materialWorkbench\.lastMovedId/);
  assert.match(sceneProject, /selectedTrackBySource/);
  assert.match(sceneProject, /resolveShelfMaterialPlaceholder\(item\)/);
  assert.doesNotMatch(sceneProject, /selectShelfMaterial\(item\)/);
  assert.match(sceneProject, /materialChipActionLabel/);
  assert.match(sceneProject, /materialMiniTitleLabel\(item\)/);
  assert.match(sceneProject, /<strong :title="item\.label">\{\{ materialMiniTitleLabel\(item\) \}\}<\/strong>/);
  assert.match(sceneProject, /materialChipAriaLabel\(item\)/);
  assert.doesNotMatch(sceneProject, /return '预览 · 不输出';/);
  assert.match(sceneProject, /v-for="\(\s*height,\s*index\s*\) in item\.waveformBars"/);
  for (const label of ['体感', '时长', '高密度', '可编辑', '缩略预览', '不输出设备']) {
    assert.match(sceneProject, new RegExp(label));
  }
  assert.match(sceneProject, /class="scene-project__command-hero"/);
  assert.match(sceneProject, /class="scene-project__command-focus"/);
  assert.match(sceneProject, /class="scene-project__xiaonian-projection"/);
  assert.match(sceneProject, /小念正在陪伴/);
  assert.match(sceneProject, /class="scene-project__command-track"/);
  assert.match(sceneProject, /class="scene-project__command-stats"/);
  assert.match(sceneProject, /class="scene-project__command-actions"/);
  assert.match(sceneProject, /MessageCircleMore/);
  assert.match(sceneProject, /defineEmits\(\['request-materials', 'ask-xiaonian'\]\)/);
  assert.match(sceneProject, /const xiaonianWorkspaceContext = computed/);
  assert.match(sceneProject, /kind: 'workspace'/);
  assert.match(sceneProject, /sourceKey: props\.source/);
  assert.match(sceneProject, /const xiaonianWorkspaceAnchor = computed/);
  assert.match(sceneProject, /const xiaonianWorkspaceRepairIntent = computed/);
  assert.match(sceneProject, /anchor: xiaonianWorkspaceAnchor\.value/);
  assert.match(sceneProject, /repairIntent: xiaonianWorkspaceRepairIntent\.value/);
  assert.match(sceneProject, /enabledTracks: activeEditableTrackCount\.value/);
  assert.match(sceneProject, /const xiaonianWorkspacePrompt = computed/);
  assert.match(sceneProject, /当前波形：\$\{xiaonianWorkspaceContext\.value\.waveform\}/);
  assert.match(sceneProject, /定位对象：\$\{xiaonianWorkspaceContext\.value\.anchor\.label\}/);
  assert.match(sceneProject, /不要直接控制任何设备/);
  assert.match(sceneProject, /function askXiaonianAboutWorkspace\(\)/);
  assert.match(sceneProject, /emit\('ask-xiaonian', \{[\s\S]*prompt: xiaonianWorkspacePrompt\.value,[\s\S]*context: xiaonianWorkspaceContext\.value,[\s\S]*\}\)/);
  assert.match(sceneProject, /async function focusWorkspaceObject\(request = \{\}\)/);
  assert.match(sceneProject, /defineExpose\(\{ mappingLabel, focusWorkspaceObject \}\)/);
  assert.match(sceneProject, /data-track-key="row\.cellKey \|\| undefined"/);
  assert.match(sceneProject, /class="scene-project__command-secondary-row"/);
  assert.match(sceneProject, /class="scene-project__command-secondary scene-project__command-chat"/);
  assert.match(workspaceView, /function askXiaonianFromWorkspace\(payload\)/);
  assert.match(workspaceView, /const prompt = typeof payload === 'string' \? payload : payload\?\.prompt/);
  assert.match(workspaceView, /state\.chatDraft = String\(prompt \|\| ''\)\.trim\(\)\.slice\(0, 4000\)/);
  assert.match(workspaceView, /state\.chatDraftContext = payload\?\.context[\s\S]*kind: 'workspace'[\s\S]*createdAt: Date\.now\(\)/);
  assert.match(workspaceView, /emit\('navigate', 'xiaonian'\)/);
  assert.match(workspaceView, /@ask-xiaonian="askXiaonianFromWorkspace"/);
  assert.doesNotMatch(sceneProject, /scene-project__chat-(?:drawer|card|panel|thread)|companion-conversation/);
  assert.match(sceneProject, /const WORKSPACE_HISTORY_LIMIT = 24/);
  assert.match(sceneProject, /const workspaceHistory = reactive/);
  assert.match(sceneProject, /function compactWorkspaceHistoryLabel\(label\)/);
  assert.match(sceneProject, /return `\$\{prefix\} 调长度`/);
  assert.match(sceneProject, /return `\$\{prefix\} 套模板`/);
  assert.doesNotMatch(sceneProject, /compact\.length > 16/);
  assert.match(sceneProject, /WORKBENCH_PROJECT_VERSION_LIMIT/);
  assert.doesNotMatch(sceneProject, /const WORKBENCH_PROJECT_VERSION_LIMIT = 12/);
  assert.match(sceneProject, /createWorkbenchProjectVersion/);
  assert.match(sceneProject, /projectSnapshotToWorkspaceState/);
  assert.match(sceneProject, /readWorkbenchProjectVersionStore/);
  assert.match(sceneProject, /addWorkbenchProjectVersion/);
  assert.match(sceneProject, /const projectVersionState = reactive/);
  assert.match(sceneProject, /function snapshotWorkspaceState\(\)/);
  assert.match(sceneProject, /function restoreWorkspaceSnapshot\(snapshot\)/);
  assert.match(sceneProject, /function workbenchProjectSnapshotContext\(\)/);
  assert.match(sceneProject, /function loadWorkbenchProjectVersions\(\)/);
  assert.match(sceneProject, /function saveWorkbenchProjectVersion\(\)/);
  assert.match(sceneProject, /function restoreWorkbenchProjectVersion\(version\)/);
  assert.match(sceneProject, /function commitWorkspaceMutation\(label, mutator/);
  assert.match(sceneProject, /function undoWorkspaceAction\(\)/);
  assert.match(sceneProject, /function redoWorkspaceAction\(\)/);
  assert.match(sceneProject, /class="scene-project__timeline-toolbar" aria-label="时间线工具栏"/);
  assert.match(sceneProject, /aria-label="工作台撤销与重做"/);
  assert.match(sceneProject, /class="scene-project__history-dock"/);
  assert.match(sceneProject, /class="scene-project__history-live"/);
  assert.match(sceneProject, /class="scene-project__history-buttons"/);
  assert.match(sceneProject, /class="scene-project__timeline-tool"[\s\S]*<Undo2 :size="12"/);
  assert.match(sceneProject, /class="scene-project__timeline-tool"[\s\S]*<Redo2 :size="12"/);
  assert.match(sceneProject, /class="scene-project__timeline-tool scene-project__timeline-tool--version"[\s\S]*FolderClock :size="12"/);
  assert.match(sceneProject, /class="scene-project__version-panel" aria-label="本地项目版本"/);
  assert.match(sceneProject, /v-model="projectVersionState\.nameDraft"/);
  assert.match(sceneProject, /@click="saveWorkbenchProjectVersion"/);
  assert.match(sceneProject, /@click="restoreWorkbenchProjectVersion\(version\)"/);
  assert.match(sceneProject, /不会保存设备授权、密钥、聊天或物理设备标识/);
  assert.match(sceneProject, /最多保留 \{\{ WORKBENCH_PROJECT_VERSION_LIMIT \}\} 个/);
  assert.doesNotMatch(sceneProject, /SaveOff|版本待接|保存和版本将在项目持久化完成后启用|scene-project__timeline-tool--disabled/);
  assert.match(sceneProject, /role="status" aria-live="polite" :aria-label="workspaceHistory\.ariaMessage"/);
  assert.match(sceneProject, /:disabled="!canUndoWorkspace"/);
  assert.match(sceneProject, /:disabled="!canRedoWorkspace"/);
  assert.doesNotMatch(sceneProject, /scene-project__history-(?:drawer|page|manager|board)/);
  const commandHeroTemplate = sceneProject.slice(
    classIndex(sceneProject, 'scene-project__command-hero'),
    classIndex(sceneProject, 'scene-project__board'),
  );
  assert.doesNotMatch(commandHeroTemplate, /scene-project__history-dock|工作台撤销与重做|Undo2|Redo2|SaveOff/);
  const timelineHeaderTemplate = sceneProject.slice(
    classIndex(sceneProject, 'scene-project__timeline'),
    classIndex(sceneProject, 'scene-project__material-shelf'),
  );
  assert.match(timelineHeaderTemplate, /scene-project__timeline-toolbar/);
  assert.match(timelineHeaderTemplate, /scene-project__history-dock/);
  assert.doesNotMatch(sceneProject, /class="scene-project__transport|class="scene-project__transport-brief|class="scene-project__transport-pills|class="scene-project__transport-actions/);
  assert.match(sceneProject, /emit\('request-materials', source\)/);
  assert.doesNotMatch(sceneProject, /class="scene-project__hero-title"/);
  assert.match(sceneProject, /commandHeroProjection = computed/);
  assert.match(sceneProject, /commandHeroMessage = computed/);
  assert.match(sceneProject, /intakeProjectionMessages = Object\.freeze/);
  assert.match(sceneProject, /dglab: '导入后回时间线。'/);
  assert.match(sceneProject, /ycy: '录制后回时间线。'/);
  assert.doesNotMatch(sceneProject, /message: `\$\{sourceStatusLabels\[props\.source\][\s\S]*波形加入后回到同一时间线。`/);
  assert.match(sceneProject, /stateLabel: '可继续'/);
  assert.match(sceneProject, /message: '可调值、拖片段、换波形。'/);
  assert.doesNotMatch(sceneProject, /当前轨道可直接调值、拖片段、换波形或检查编排。/);
  assert.match(sceneProject, /nextAction: '下一步：确认当前轨道后检查编排；需要波形就补充。'/);
  assert.match(sceneProject, /aria-label="小念当前判断与下一步"/);
  assert.match(sceneProject, /class="scene-project__xiaonian-main"/);
  assert.match(sceneProject, /class="scene-project__xiaonian-next"/);
  assert.match(sceneProject, /<small class="scene-project__xiaonian-next">\{\{ commandHeroProjection\.nextAction \}\}<\/small>/);
  assert.doesNotMatch(sceneProject, /<aside[\s\S]*scene-project__xiaonian-projection/);
  const xiaonianProjectionSnippet = sceneProject.slice(classIndex(sceneProject, 'scene-project__xiaonian-projection') - 120, classIndex(sceneProject, 'scene-project__xiaonian-projection') + 520);
  assert.doesNotMatch(xiaonianProjectionSnippet, /<header>/);
  assert.doesNotMatch(sceneProject, /<p class="scene-project__xiaonian-projection"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__material-dock"|marketing-only hero|空壳 hero/);
  assert.match(sceneProject, /previewActionState = computed/);
  assert.match(sceneProject, /handlePreviewAction/);
  assert.match(sceneProject, /if \(previewRun\.value\?\.status === 'running'\)[\s\S]*await stopVirtualPreview\(\)/);
  assert.match(sceneProject, /applyProjectTemplate\(template\)/);
  assert.match(sceneProject, /materialOptions = computed/);
  assert.match(sceneProject, /function trackCellMaterialHeading\(cell\)/);
  assert.match(sceneProject, /class="scene-project__clip-source"/);
  assert.match(sceneProject, /materialLabelForClip\(selectedTrack\.cell, selectedTrackClip\)/);
  assert.match(sceneProject, /更换当前片段波形/);
  assert.doesNotMatch(sceneProject, /class="scene-project__option-pills"|class="scene-project__edit-group"|<legend>\{\{ trackCellMaterialHeading\(selectedTrack\.cell\) \}\}<\/legend>|电刺激波形/);
  assert.match(sceneProject, /sceneTrackEditKey/);
  assert.match(sceneProject, /trackCellOverrides/);
  assert.match(sceneProject, /matrixTrackEdits = computed/);
  assert.match(sceneProject, /class="scene-project__lane"/);
  assert.match(sceneProject, /class="scene-project__lane-group"/);
  assert.match(sceneProject, /class="scene-project__lane-group-head"/);
  assert.match(sceneProject, /class="scene-project__lane-group-status"/);
  assert.match(sceneProject, /class="scene-project__lane-group-channels"/);
  assert.match(sceneProject, /`head-\$\{badge\.key\}`/);
  assert.match(sceneProject, /class="scene-project__lane-stack scene-project__lane-stack--nle"/);
  assert.match(sceneProject, /class="scene-project__lane-inline-meta"/);
  assert.match(sceneProject, /class="scene-project__lane-canvas"/);
  assert.match(sceneProject, /class="scene-project__playhead"/);
  assert.match(sceneProject, /group\.windowLabel/);
  assert.match(sceneProject, /group\.activeCount/);
  assert.match(sceneProject, /group\.blockedCount/);
  assert.match(sceneProject, /badge\.value/);
  assert.match(sceneProject, /for \(const track of actuatorTracks\.filter\(\(item\) => item\.role === 'cunzhi\.motion'\)\) cells\.push\(matrixCellForTrack\(slot, track, 'vibration\.power', 'M', 'M 震动'\)\)/);
  assert.match(sceneProject, /sourceTrack: track/);
  assert.match(sceneProject, /const sourceTrack = cell\.sourceTrack \|\| null/);
  assert.doesNotMatch(sceneProject, /timelineRows = computed\(\(\) => \{[\s\S]*track\.role === 'cunzhi\.motion'[\s\S]*\? 'M'/);
  assert.match(sceneProject, /function sensorMatrixCell\(slot, label, detail\)[\s\S]*kind: 'sensor'[\s\S]*editable: false/);
  assert.match(sceneProject, /const trackMeta = cell\.kind === 'sensor'[\s\S]*\? '只读输入'/);
  assert.match(sceneProject, /const sensorBlocks = cell\.kind === 'sensor'[\s\S]*label: cell\.detail \|\| cell\.material \|\| '只读输入'/);
  assert.match(sceneProject, /trackLabel: cell\.label \|\| trackMeta[\s\S]*trackMeta,/);
  assert.doesNotMatch(sceneProject, /class="scene-project__device-workbench"|class="scene-project__device-bus"|class="scene-project__channel-deck"/);
  assert.match(sceneProject, /class="scene-project__lane-current"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__lane-meta-strip"|class="scene-project__lane-current-controls"|class="scene-project__lane-value-control"|class="scene-project__lane-stepper"|class="scene-project__lane-preset-drawer"/);
  assert.match(sceneProject, /timelineRowCurrentValue\(row\)/);
  assert.match(sceneProject, /timelineRowMaterial\(row\)/);
  assert.match(sceneProject, /timelineRowStartValue\(row\)/);
  assert.match(sceneProject, /timelineRowLoopValue\(row\)/);
  assert.match(sceneProject, /timelineRowCountdownValue\(row\)/);
  assert.match(sceneProject, /timelineRowEditable\(row\)/);
  assert.match(sceneProject, /timelineRowDurationSeconds\(row\)/);
  assert.match(sceneProject, /timelineRowTotalMs/);
  assert.match(sceneProject, /:aria-label="`\$\{group\.label\} 轨道时间线`"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__channel-map/);
  assert.match(sceneProject, /activeSlotCount = computed\(\(\) => sceneSlots\.value\.length\)/);
  assert.match(sceneProject, /品牌、品类、实例、通道分四层/);
  assert.match(sceneProject, /CUNZHI01 是独立品牌/);
  assert.match(sceneProject, /`CUNZHI01 V1 #\$\{index\}`/);
  assert.match(sceneProject, /key: trackCellKey\(slot, 'electrical\.envelope', 'E'\)[\s\S]*endpointId: 'electrical\.envelope'[\s\S]*channel: 'E'[\s\S]*kind: 'blocked'/);
  assert.match(sceneProject, /slot\.profileId === 'ycy\.cup\.v1'[\s\S]*cells\.push\(matrixCellForTrack\(slot, track, endpointId, track\.channel \|\| null, `\$\{track\.channel \|\| ''\} 电机\$\{suffix\}`\.trim\(\)\)\)/);
  assert.match(sceneProject, /slot\.profileId === 'ycy\.enema\.v1'[\s\S]*cells\.push\(matrixCellForTrack\(slot, track, endpointId, null, track\.actuator === 'pump\.extraction' \? '抽水泵' : '蠕动泵'\)\)/);
  assert.doesNotMatch(sceneProject, /function matchingSceneSlot|function timelineCellKey|const typedActuatorLabel|displayChannel \? `\$\{displayChannel\} 通道`/);
  assert.doesNotMatch(sceneProject, /CUNZHI01 E #|CUNZHI01 M #/);
  assert.match(sceneProject, /@keydown\.enter\.prevent="selectTimelineRow\(row\)"/);
  assert.match(sceneProject, /@keydown\.space\.prevent="selectTimelineRow\(row\)"/);
  assert.match(sceneProject, /:role="row\.cellKey \? 'group' : undefined"/);
  assert.doesNotMatch(sceneProject, /:role="row\.cellKey \? 'button' : undefined"/);
  assert.match(sceneProject, /selectTimelineRow\(row\)/);
  assert.match(sceneProject, /:data-clickable="row\.cellKey \? 'true' : 'false'"/);
  assert.match(sceneProject, /timelineClipsForCell/);
  assert.match(sceneProject, /timelineClipLayoutRows/);
  assert.match(sceneProject, /timelineClipStackState/);
  assert.match(sceneProject, /timelineClipStackFromRenderedClips/);
  assert.match(sceneProject, /function materialTrackForClip\(cell, clip\)/);
  assert.match(sceneProject, /function framesForTimelineClip\(cell, clip\)/);
  assert.match(sceneProject, /function timelineClipPreviewPoints\(cell, clip\)/);
  assert.match(sceneProject, /TIMELINE_CLIP_RHYTHM_MAX_TICKS/);
  assert.match(sceneProject, /function timelineClipRhythmTicks\(clip\)/);
  assert.match(sceneProject, /function timelineClipRhythmSummary\(clip\)/);
  assert.match(sceneProject, /function timelineClipVisibleRhythmSummary\(clip\)/);
  assert.match(sceneProject, /function electricalPointsForCell\(cell, projectDuration\)/);
  assert.match(sceneProject, /trackCellClips\(cell\)[\s\S]*clipAmplitudeAtMs\(cell, clip, globalAt\)/);
  assert.doesNotMatch(sceneProject, /function electricalPoints\(track, projectDuration\)[\s\S]*track\?\.clips\?\.\[0\]/);
  assert.match(sceneProject, /overlapCount/);
  assert.match(sceneProject, /maxSameStartCount/);
  assert.match(sceneProject, /sameStart/);
  assert.match(sceneProject, /timelineClipRowCount/);
  assert.match(sceneProject, /clipRows:\s*timelineClipRowCount\(clips\)/);
  assert.match(sceneProject, /stack:\s*timelineClipStackFromRenderedClips\(clips\)/);
  assert.match(sceneProject, /timelineRowStackValue\(row\)/);
  assert.match(sceneProject, /trackCellClips/);
  assert.match(sceneProject, /selectedClipByTrack/);
  assert.match(sceneProject, /selectedClipIndexForCell/);
  assert.match(sceneProject, /selectedTrackClipLabel/);
  assert.match(sceneProject, /selectedTrackCompactRowLabel/);
  assert.match(sceneProject, /selectedTrackDisplayHeadline/);
  assert.match(sceneProject, /row\.profileId === 'ycy\.cup\.v1'[\s\S]*replace\(\s*\/\^YCY 飞机杯 V1 三通道\/,\s*'飞机杯V1'\s*\)/);
  assert.match(sceneProject, /<strong :aria-label="selectedTrackHeadline">\{\{ selectedTrackDisplayHeadline \}\}<\/strong>/);
  assert.match(sceneProject, /<span :aria-label="selectedTrack\.row\.label">\{\{ selectedTrackCompactRowLabel \}\}<\/span>/);
  assert.match(sceneProject, /appendMaterialsToTrackCell/);
  assert.doesNotMatch(sceneProject, /nextSafeClipStartMs/);
  assert.match(sceneProject, /const explicitDrop = startMs !== null && startMs !== undefined/);
  assert.match(sceneProject, /const dropStartMs = explicitDrop/);
  assert.match(sceneProject, /clipEndMs/);
  assert.match(sceneProject, /dropMaterialOnTimeline/);
  assert.match(sceneProject, /startMaterialTimelineDrag/);
  assert.match(sceneProject, /v-for="clip in row\.clips"/);
  assert.match(sceneProject, /:data-selected="clip\.selected \? 'true' : 'false'"/);
  assert.match(sceneProject, /class="scene-project__lane-waveform"/);
  assert.match(sceneProject, /class="scene-project__lane-waveform-line"/);
  assert.match(sceneProject, /:data-rendered-clips="row\.clips\.length"/);
  assert.match(sceneProject, /class="scene-project__clip-waveform"/);
  assert.match(sceneProject, /:points="clip\.previewPoints"/);
  assert.match(sceneProject, /v-if="clip\.hasPreview"/);
  assert.match(sceneProject, /class="scene-project__clip-rhythm"/);
  assert.match(sceneProject, /v-for="tick in clip\.rhythmTicks"/);
  assert.match(sceneProject, /--rhythm-position/);
  assert.match(sceneProject, /:data-clip-rows="row\.clipRows \|\| 1"/);
  assert.match(sceneProject, /:data-overlap="row\.stack\?\.hasOverlap \? 'true' : 'false'"/);
  assert.match(sceneProject, /:data-overlap-count="row\.stack\?\.overlapCount \|\| 0"/);
  assert.match(sceneProject, /:data-stack-depth="row\.stack\?\.depth \|\| 1"/);
  assert.match(sceneProject, /class="scene-project__lane-stack-badge"/);
  assert.match(sceneProject, /role="status" :aria-label="row\.stack\.ariaLabel"/);
  assert.match(sceneProject, /class="scene-project__lane-inline-stack"/);
  assert.match(sceneProject, /:data-active="row\.stack\?\.hasOverlap \? 'true' : 'false'"/);
  assert.match(sceneProject, /role="status"\s*:aria-label="row\.stack\?\.ariaLabel \|\| '单层时间线，无重叠片段'"/);
  assert.match(sceneProject, /<em>叠放<\/em><strong>\{\{ timelineRowStackValue\(row\) \}\}<\/strong>/);
  assert.doesNotMatch(sceneProject, /<small><em>叠放<\/em><strong>\{\{ timelineRowStackValue\(row\) \}\}<\/strong><\/small>/);
  assert.match(sceneProject, /:data-overlap-count="clip\.overlapCount \|\| 0"/);
  assert.match(sceneProject, /:data-stack-depth="clip\.stackDepth \|\| 1"/);
  assert.doesNotMatch(sceneProject, /overlap-manager|scene-project__overlap-board|叠放管理/);
  assert.match(sceneProject, /:style="\{ '--clip-rows': row\.clipRows \|\| 1 \}"/);
  assert.match(sceneProject, /:data-layout-row="clip\.layoutRow"/);
  assert.match(sceneProject, /:data-layout-rows="clip\.layoutRows"/);
  assert.match(sceneProject, /:data-start-ms="clip\.startMs"/);
  assert.match(sceneProject, /:data-active-ms="clip\.activeMs"/);
  assert.match(sceneProject, /endMs:\s*startMs \+ activeMs/);
  assert.match(sceneProject, /rhythmSummary/);
  assert.match(sceneProject, /visibleRhythmSummary/);
  assert.match(sceneProject, /起止 \$\{formatControlCompactDuration\(startMs\)\}-\$\{formatControlCompactDuration\(startMs \+ activeMs\)\}/);
  assert.match(sceneProject, /\$\{span\} · \$\{formatControlCompactDuration\(durationMs\)\}×\$\{loopCount\}/);
  assert.match(sceneProject, /beginTimelineClipInteraction/);
  assert.match(sceneProject, /handleTimelinePointerMove/);
  assert.match(sceneProject, /class="scene-project__lane-clip"/);
  assert.match(sceneProject, /<em>\{\{ clip\.visibleRhythmSummary \}\}<\/em>/);
  assert.doesNotMatch(sceneProject, /<em>\{\{ clip\.rhythmSummary \}\}<\/em>/);
  assert.match(sceneProject, /@pointerdown\.stop="beginTimelineClipInteraction\(row, 'move', \$event, clip\.index\)"/);
  assert.match(sceneProject, /@click\.stop="selectTimelineRow\(row, clip\.index\)"/);
  assert.match(sceneProject, /selectTimelineRow\(row, clipIndex = null\)/);
  assert.match(sceneProject, /beginTimelineClipInteraction\(row, 'resize-start', \$event, clip\.index\)/);
  assert.match(sceneProject, /beginTimelineClipInteraction\(row, 'resize-end', \$event, clip\.index\)/);
  assert.match(sceneProject, /class="scene-project__clip-handle" data-edge="start"/);
  assert.match(sceneProject, /class="scene-project__clip-handle" data-edge="end"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__lane-position-control"/);
  assert.match(sceneProject, /class="scene-project__sidecar"/);
  assert.match(sceneProject, /class="scene-project__track-editor"/);
  assert.match(sceneProject, /class="scene-project__track-editor-stack"/);
  assert.match(sceneProject, /function syncTrackCellEditFromClips/);
  assert.match(sceneProject, /function replaceTrackCellClips/);
  assert.match(sceneProject, /function copySelectedTrackClip/);
  assert.match(sceneProject, /function splitSelectedTrackClip/);
  assert.match(sceneProject, /function deleteSelectedTrackClip/);
  assert.match(sceneProject, /selectedClipActionSummary/);
  assert.match(sceneProject, /canSplitSelectedTrackClip/);
  assert.match(sceneProject, /canDeleteSelectedTrackClip/);
  assert.match(sceneProject, /class="scene-project__clip-actions"/);
  assert.match(sceneProject, /aria-label="选中片段操作"/);
  for (const label of ['复制片段', '拆分片段', '删除片段']) assert.match(sceneProject, new RegExp(label));
  assert.doesNotMatch(sceneProject, /class="scene-project__clip-action-(?:drawer|board|panel|manager)"/);
  assert.match(sceneProject, /trackCellStartRangeSeconds\(selectedTrack\.cell\)/);
  assert.match(sceneProject, /updateTrackCellSeconds\(selectedTrack\.cell, 'startMs', \$event\.target\.value/);
  assert.match(sceneProject, /addPresetValue\('trackStartMs', trackCellValue\(selectedTrack\.cell, 'startMs'\)\)/);
  assert.match(sceneProject, /removePresetValue\('trackStartMs', trackCellValue\(selectedTrack\.cell, 'startMs'\)\)/);
  assert.match(sceneProject, /timelineRowPresetField\(kind\)/);
  assert.doesNotMatch(sceneProject, /class="scene-project__lane-actions"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__lane-action-drawer"/);
  assert.match(sceneProject, /拖片段改起点，拉两端改长度/);
  assert.match(sceneProject, /起点档/);
  assert.match(sceneProject, /常用起点/);
  assert.doesNotMatch(sceneProject, /adjustTimelineCell\(row, 'startMs', -500\)|adjustTimelineCell\(row, 'startMs', 500\)|adjustTimelineCell\(row, 'durationMs', -500\)|adjustTimelineCell\(row, 'durationMs', 500\)/);
  for (const label of ['片段动作', '提前 0.5s', '后移 0.5s', '缩短 0.5s', '拉长 0.5s']) assert.doesNotMatch(sceneProject, new RegExp(label));
  assert.match(sceneProject, /class="scene-project__material-shelf"/);
  assert.match(sceneProject, /class="scene-project__material-mini-rail"/);
  assert.match(sceneProject, /class="scene-project__material-mini-item"[\s\S]*role="listitem"[\s\S]*class="scene-project__material-mini-card"/);
  assert.match(sceneProject, /class="scene-project__material-mini-card"/);
  assert.match(sceneProject, /class="scene-project__material-mini-wave"/);
  assert.match(sceneProject, /class="scene-project__material-mini-copy"/);
  assert.match(sceneProject, /materialMiniMetaLabel/);
  assert.match(sceneProject, /class="scene-project__material-mini-meta"[\s\S]*materialMiniMetaLabel\(item\)/);
  assert.doesNotMatch(sceneProject, /class="scene-project__material-mini-card"[\s\S]{0,260}role="listitem"/);
  assert.match(sceneProject, /<strong>波形池<\/strong>/);
  assert.match(sceneProject, /class="scene-project__material-expand"/);
  assert.match(sceneProject, /{{ materialWorkbench\.expanded \? '收起' : \(remainingMaterialCardCount \? `更多 \$\{remainingMaterialCardCount\}` : '管理'\) }}/);
  assert.match(sceneProject, /class="scene-project__material-batch-actions"/);
  assert.match(sceneProject, /v-if="selectedBatchMaterialCount" class="scene-project__material-batch-actions"/);
  assert.match(sceneProject, /aria-label="已选波形快捷操作"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__material-tools"/);
  assert.doesNotMatch(sceneProject, /v-if="materialWorkbench\.expanded \|\| selectedBatchMaterialCount"|选择波形/);
  assert.match(sceneProject, /单击小卡选中/);
  assert.match(sceneProject, /拖到时间线追加/);
  assert.match(sceneProject, /@click="activateShelfMaterial\(item\)"/);
  assert.match(sceneProject, /:data-batch-selected="materialSelectedForBatch\(item\) \? 'true' : 'false'"/);
  assert.match(sceneProject, /@dragstart="startMaterialTimelineDrag\(\$event, item\)"/);
  assert.match(sceneProject, /@drop\.prevent\.stop="dropMaterialOnTimeline\(row, \$event\)"/);
  assert.doesNotMatch(sceneProject, />铺到轨道<\/button>|@click="assignSelectedShelfMaterial"|function assignSelectedShelfMaterial|已铺 \$\{plan\.length\} 轨|可铺 \$\{materialBatchAssignmentPlan\.value\.length\} 轨/);
  assert.match(sceneProject, /@click="previewSelectedMaterials"/);
  assert.match(sceneProject, /@click="hideSelectedShelfMaterials"/);
  assert.match(sceneProject, /@click="clearMaterialBatchSelection"/);
  assert.match(sceneProject, /@pointerenter="startMaterialNaturalPreview\(item, 'hover'\)"/);
  assert.match(sceneProject, /@pointerdown="startMaterialNaturalPreview\(item, 'press'\)"/);
  assert.match(sceneProject, /@focus="startMaterialNaturalPreview\(item, 'focus'\)"/);
  assert.match(sceneProject, /@pointerleave="clearMaterialNaturalPreview\(item\)"/);
  assert.match(sceneProject, /@blur="clearMaterialNaturalPreview\(item\)"/);
  assert.match(sceneProject, /@keydown="handleMaterialCardKeydown\(\$event, item\)"/);
  assert.match(sceneProject, /class="scene-project__material-preview-note"[\s\S]*预览 · 不输出/);
  assert.doesNotMatch(sceneProject, /<details class="scene-project__material-drawer"|展开波形池|class="scene-project__material-chip"|class="scene-project__material-check"|class="scene-project__material-detail/);
  assert.match(sceneProject, /class="scene-project__source-adapters"/);
  assert.match(sceneProject, /单击选中，拖到可接收的时间线追加\/叠放；杯体、灌肠和震动使用各自动作曲线。/);
  assert.match(sceneProject, /:data-state="materialChipState\(item\)"/);
  assert.match(sceneProject, /:data-preview="materialPreviewing\(item\) \? 'true' : 'false'"/);
  assert.match(sceneProject, /:data-preview-intent="materialPreviewIntent\(item\) \? \(materialWorkbench\.previewIntentSource \|\| 'natural'\) : 'none'"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__source-dock"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__source-tabs"/);
  assert.match(sceneProject, /class="scene-project__board"/);
  assert.match(sceneProject, /class="scene-project__fleet-strip"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__device-dock scene-project__device-dock--sidecar"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__device-board"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__device-card"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__track-chip"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__device-library"/);
  assert.match(sceneProject, /class="scene-project__track-editor"/);
  assert.match(sceneProject, /class="scene-project__track-editor-stack"/);
  assert.match(sceneProject, /class="scene-project__clip-source"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__option-pills"/);
  assert.match(sceneProject, /class="scene-project__value-picker"/);
  assert.match(sceneProject, /class="scene-project__value-picker scene-project__value-picker--feel"/);
  assert.match(sceneProject, /class="scene-project__value-picker scene-project__value-picker--compact"/);
  assert.match(sceneProject, /class="scene-project__value-stepper"/);
  assert.match(sceneProject, /class="scene-project__preset-drawer"/);
  assert.match(sceneProject, /<summary><span>常用档<\/span>/);
  assert.doesNotMatch(sceneProject, /<summary><span>档位库<\/span>|<summary><span>档位<\/span>|加入当前|删除当前档位|起点档位库/);
  assert.match(sceneProject, /class="scene-project__value-stepper"[\s\S]*@input="updateTrackCellSeconds/);
  assert.match(sceneProject, /class="scene-project__value-stepper"[\s\S]*@input="updateEngineeringPercent/);
  assert.match(sceneProject, /class="scene-project__value-range" type="range"[\s\S]*aria-label="拖动调整强弱手感"/);
  assert.match(sceneProject, /class="scene-project__value-range" type="range"[\s\S]*aria-label="拖动调整选中轨道片段时长"/);
  assert.doesNotMatch(sceneProject, />每圈|每圈时长|选中轨道每圈/);
  assert.match(sceneProject, /class="scene-project__value-range" type="range"[\s\S]*aria-label="拖动调整选中轨道循环次数"/);
  assert.match(sceneProject, /class="scene-project__value-range" type="range"[\s\S]*aria-label="拖动调整选中轨道起点"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__value-stepper"(?:(?!<\/div>)[\s\S])*<button/);
  assert.doesNotMatch(sceneProject, /class="scene-project__lane-stepper"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__value-stepper"(?:(?!<\/div>)[\s\S])*@change="/);
  assert.match(css, /\.scene-project__value-stepper label[\s\S]*position:\s*relative[\s\S]*grid-template-columns: minmax\(0, 1fr\) auto/);
  assert.doesNotMatch(css, /\.scene-project__lane-stepper/);
  assert.doesNotMatch(css, /\.scene-project__value-stepper label::before/);
  assert.match(css, /\.scene-project__value-stepper label > span[\s\S]*min-inline-size:\s*max-content/);
  assert.match(css, /\.scene-project__value-stepper\s*\{[^}]*grid-template-columns:\s*minmax\(124px, 1fr\) minmax\(76px, 98px\)/);
  assert.match(css, /\.scene-project__value-range:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--xn-green\)/s);
  assert.doesNotMatch(css, /\.scene-project__value-stepper button|\.scene-project__lane-stepper button/);
  assert.match(css, /\.scene-project \.scene-project__value-stepper input\[type='number'\][\s\S]*border:\s*0[\s\S]*font-size:\s*15px/);
  assert.match(css, /\.scene-project__track-editor \.scene-project__value-picker > header\s*\{[^}]*grid-template-columns:\s*minmax\(58px,\s*0\.42fr\) minmax\(0,\s*1fr\)/s);
  assert.match(sceneProject, /class="scene-project__preset-tools"/);
  assert.match(sceneProject, /addPresetValue\('trackDurationMs'/);
  assert.match(sceneProject, /removePresetValue\('trackDurationMs'/);
  assert.match(sceneProject, /addPresetValue\('strengthPercent'/);
  assert.match(sceneProject, /removePresetValue\('speedPercent'/);
  assert.match(sceneProject, /actuatorPercentChoices = computed/);
  assert.match(sceneProject, /updateEngineeringPercent\('strengthPercent'/);
  assert.match(sceneProject, /const cupChannels = Object\.freeze\(\['A', 'B', 'C'\]\)/);
  assert.match(sceneProject, /selectedTrackIsCupMotor\(selectedTrack\.cell\)/);
  assert.match(sceneProject, /selectedCupChannel\(selectedTrack\.cell\)/);
  assert.match(sceneProject, /@input="updateCupChannelPercent\(selectedCupChannel\(selectedTrack\.cell\), \$event\.target\.value\)"/);
  assert.match(sceneProject, /addPresetValue\('actuatorPercent', selectedCupChannelPercent\(selectedTrack\.cell\)\)/);
  assert.doesNotMatch(sceneProject, /class="scene-project__motor-values"|v-for="channel in cupChannels"/);
  assert.doesNotMatch(sceneProject, /updateLinkedDuration(?:Ms|Seconds)/);
  assert.match(sceneProject, /selectedTrackIsEnemaPump\(selectedTrack\.cell\)/);
  assert.match(sceneProject, /selectedTrackIsCunzhiMotion\(selectedTrack\.cell\)/);
  assert.match(sceneProject, /trackCellValue\(selectedTrack\.cell, 'durationMs'\)/);
  assert.doesNotMatch(sceneProject, /A\/B\/C 当前值|v-model\.number="linked\.cunzhiMotion\.valuePercent"/);
  assert.match(sceneProject, /class="scene-project__track-total"/);
  assert.doesNotMatch(sceneProject, /durationPresets = Object\.freeze|motionPresets = Object\.freeze/);
  assert.doesNotMatch(sceneProject, /trackCellCompactTimingLine/);
  assert.doesNotMatch(sceneProject, /selectTrackCell\(cell\)/);
  assert.match(sceneProject, /scene-project__state-button/);
  assert.match(sceneProject, /data-state="running"/);
  assert.match(sceneProject, /:data-state="previewActionState"/);
  assert.match(sceneProject, /PREVIEW_STOP_INTENT_GUARD_MS/);
  assert.match(sceneProject, /capturePreviewActionIntent/);
  assert.match(sceneProject, /previewStopIntentGuardUntil/);
  assert.match(sceneProject, /watch\(\(\) => previewRun\.value\?\.status \|\| 'idle'/);
  assert.match(sceneProject, /previous === 'running' && status !== 'running'/);
  assert.match(runtime, /SCENE_PREVIEW_RESTART_GUARD_MS/);
  assert.match(runtime, /sceneProjectPreviewRestartGuardUntil/);
  assert.match(runtime, /recent-scene-preview-stop-intent/);
  assert.match(sceneProject, /async function startVirtualPreview\(\)\s*\{[\s\S]*await nextTick\(\);[\s\S]*runtime\.startSceneProjectPreview/s);
  assert.match(sceneProject, /:open="\['running', 'stopped', 'completed'\]\.includes\(previewRun\?\.status\) \|\| !!\(state\.sceneProjectPreviewError \|\| localError \|\| draftState\.error \|\| state\.waveformProjectError \|\| plan\)"/);
  assert.match(sceneProject, /const previewActionDisabled = computed\(\(\) => \{\s*if \(previewRun\.value\?\.status === 'running'\) return false;/s);
  assert.match(sceneProject, /@pointerdown="capturePreviewActionIntent"/);
  assert.match(sceneProject, /@keydown="capturePreviewKeyboardIntent"/);
  assert.match(sceneProject, /@click="handlePreviewAction"/);
  assert.match(sceneProject, /const wasStopIntent = intent === 'stop' \|\| Date\.now\(\) < previewStopIntentGuardUntil\.value/);
  assert.match(sceneProject, /aria-busy/);
  assert.doesNotMatch(sceneProject, /class="scene-project__matrix(?:\s|"|-)/);
  assert.doesNotMatch(sceneProject, /class="scene-project__matrix-cell"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__matrix-fields"/);
  assert.match(sceneProject, /class="scene-project__templates scene-project__template-rail" data-layout="compact-template-rail"/);
  assert.match(sceneProject, /<summary aria-label="展开或收起推荐工程">/);
  assert.match(sceneProject, /class="scene-project__template-summary-values"/);
  assert.match(sceneProject, /class="scene-project__template-chip"/);
  assert.doesNotMatch(sceneProject, /scene-project__template-drawer|scene-project__template-grid|scene-project__template-card/);
  assert.doesNotMatch(sceneProject, /class="scene-project__arrangements/);
  assert.match(sceneProject, /class="scene-project__fleet-strip"/);
  assert.match(sceneProject, /class="scene-project__fleet-strip-card"/);
  assert.match(sceneProject, /:aria-label="`\$\{item\.label\}，\$\{item\.detail\}，当前 \$\{countText\(familyCount\(item\.key\)\)\}`"/);
  assert.match(sceneProject, /sceneDraft\.summary\?\.candidateSlotCount > 0[\s\S]*data-tone="blocked"[\s\S]*待证据/);
  assert.match(sceneProject, /随时间线/);
  assert.match(sceneProject, /设备同步轨道/);
  assert.doesNotMatch(sceneProject, /增减设备；通道同步到时间线。/);
  assert.doesNotMatch(sceneProject, /增减具体设备实例；通道会直接出现在下方时间线。/);
  assert.match(sceneProject, /class="scene-project__fleet-strip-profile"/);
  assert.match(sceneProject, /shortLabel:\s*'DG 电击'/);
  assert.match(sceneProject, /shortLabel:\s*'YCY EMS'/);
  assert.match(sceneProject, /shortLabel:\s*'YCY 杯'/);
  assert.match(sceneProject, /shortLabel:\s*'YCY 灌肠'/);
  assert.match(sceneProject, /:data-short-label="item\.shortLabel \|\| item\.label"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__fleet scene-project__fleet--dock"|class="scene-project__fleet-card"|class="scene-project__generation-row"/);
  assert.doesNotMatch(sceneProject, /class="scene-project__devices"/);
  assert.match(sceneProject, /class="scene-project__blocked-lane"/);
  assert.match(sceneProject, /fleetLimits = Object\.freeze/);
  assert.match(sceneProject, /changeProfileCount\(item\.key, profile\.profileId, 1\)/);
  assert.match(sceneProject, /familyCount\(item\.key\) >= fleetLimits\[item\.key\]\.max/);
  assert.match(sceneProject, /profileCount\('cup', 'ycy\.cup\.v1'\)/);
  assert.match(sceneProject, /profileCount\('enema', 'ycy\.enema\.v1'\)/);
  assert.match(sceneProject, /功能映射待核验/);
  assert.doesNotMatch(sceneProject, /二代候选|三代候选|计划候选|通道轨道|<legend>输出通道/);
  assert.match(sceneProject, /class="scene-project__lane-group-channel"/);
  assert.match(sceneProject, /toggleGroupBadgeChannel\(badge, \$event\)/);
  assert.doesNotMatch(sceneProject, /toggleElectricalChannel\(channel\)|const channelOptions|>A 轨<|>B 轨</);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane\s*\{[^}]*min-height:\s*calc\(68px \+ \(var\(--clip-rows, 1\) \* 30px\)\)/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane-canvas\s*\{[^}]*min-height:\s*calc\(42px \+ \(var\(--clip-rows, 1\) \* 30px\)\)/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane-clip\s*\{[^}]*top:\s*calc\(10px \+ \(var\(--clip-row, 0\) \* 25px\)\)/s);
  assert.match(sceneProject, /activeLatency.*lowest-safe-latency|最低安全延迟/);
  assert.match(sceneProject, /buildWorkspaceSceneProjectV2/);
  assert.match(sceneProject, /不含实体设备标识/);
  assert.match(sceneProject, /类型检查只提示兼容差异/);
  assert.match(sceneProject, /<details class="scene-project__advanced">/);
  assert.doesNotMatch(sceneProject, /<details class="scene-project__advanced" open/);
  assert.doesNotMatch(sceneProject, /v-model="fleet\[[^\]]+\]\.profile"|class="scene-project__profile-select"/);
  assert.match(sceneProject, /emit\('request-materials', source\)/);
  assert.doesNotMatch(sceneProject, /<summary><label><input[^>]+role="switch"/);
  assert.match(sceneProject, /完整/);
  assert.match(sceneProject, /部分兼容/);
  assert.match(sceneProject, /暂不可用/);
  assert.doesNotMatch(sceneProject, /场景与目标|仅编译预览|编译预览|加入设备/);
  assert.doesNotMatch(sceneProject, /playWaveform|playYcy|playDglab|startOutput|execute/);
  const sceneProjectTemplate = sceneProject.slice(sceneProject.indexOf('<template>'));
  assert.doesNotMatch(sceneProjectTemplate, /\b(?:deviceId|targetId|bluetoothAddress|bleAddress|token|secret|apiKey)\b/i);
  assert.doesNotMatch(sceneProjectTemplate, /\b(?:endpointUrl|endpointURL|remoteEndpoint|physicalEndpoint)\b/i);
  assert.match(css, /\.scene-project__metrics/);
  assert.match(css, /\.scene-project__command-hero/);
  assert.match(sceneProject, /class="scene-project__command-hero" data-layout="compact-task-spine"/);
  assert.match(css, /\.scene-project__command-hero\s*\{[^}]*grid-template-columns:\s*minmax\(240px,\s*1fr\)[^}]*align-items:\s*center/s);
  assert.doesNotMatch(css, /\.scene-project__command-hero\s*\{[^}]*align-items:\s*stretch/s);
  assert.match(css, /max-width:\s*1100px[\s\S]*\.scene-project__command-hero\s*\{[^}]*"focus actions"[\s\S]*"track stats"/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.scene-project__command-hero\s*\{[^}]*"focus"[\s\S]*"track"[\s\S]*"actions"[\s\S]*"stats"/s);
  assert.match(css, /\.scene-project__timeline-toolbar\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto[\s\S]*justify-self:\s*end/s);
  assert.match(css, /\.scene-project__history-dock\s*\{[^}]*border-radius:\s*999px/is);
  assert.match(css, /\.scene-project__timeline-tool\s*\{[^}]*display:\s*inline-flex/s);
  assert.match(css, /\.scene-project__timeline-tool--version/);
  assert.match(css, /\.scene-project__version-panel\s*\{/);
  assert.match(css, /\.scene-project__version-save\s*\{[^}]*grid-template-columns:\s*minmax\(130px,\s*1fr\) auto/s);
  assert.match(css, /\.scene-project__version-list\s*\{[^}]*max-height:\s*136px/s);
  assert.doesNotMatch(css, /\.scene-project__timeline-tool--disabled|\.scene-project__version-(?:drawer|page|manager|board)/);
  assert.match(css, /max-width:\s*820px[\s\S]*\.scene-project__timeline > header,[\s\S]*\.scene-project__timeline > header:has\(> button\)\s*\{[^}]*grid-template-columns:\s*20px minmax\(0,\s*1fr\)/s);
  assert.match(css, /max-width:\s*820px[\s\S]*\.scene-project__timeline-toolbar\s*\{[^}]*grid-column:\s*1 \/ -1[\s\S]*justify-self:\s*stretch/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__timeline-toolbar\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.scene-project__history-live/);
  assert.match(css, /\.scene-project__history-buttons/);
  assert.doesNotMatch(css, /\.scene-project__history-(?:drawer|page|manager|board)/);
  assert.doesNotMatch(css, /\.scene-project__timeline\[data-layout=['"]timeline-theater-canvas['"]\]\s*>\s*header\s+span\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\.scene-project__timeline\[data-layout=['"]timeline-theater-canvas['"]\]\s*>\s*header\s*>\s*div\s*>\s*span\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\.scene-project__xiaonian-projection/);
  assert.match(css, /\.scene-project__xiaonian-projection\[data-tone='blocked'\]/);
  assert.match(css, /\.scene-project__xiaonian-next/);
  assert.match(css, /\.scene-project__xiaonian-projection\s*\{[^}]*display:\s*inline-flex/s);
  assert.match(css, /\.scene-project__xiaonian-projection\s*\{[^}]*border-radius:\s*999px/s);
  assert.doesNotMatch(css, /\.scene-project__xiaonian-projection\s*\{[^}]*grid-template-areas/s);
  assert.doesNotMatch(css, /\.scene-project__xiaonian-projection\s*\{[^}]*min-height:\s*4[026]px/s);
  assert.doesNotMatch(css, /\.scene-project__xiaonian-projection header/);
  assert.match(css, /\.scene-project__xiaonian-projection span\s*\{[^}]*font-size:\s*9px[\s\S]*white-space:\s*nowrap/s);
  assert.match(css, /\.scene-project__command-stats/);
  assert.match(css, /\.scene-project__command-secondary-row/);
  assert.match(css, /\.scene-project__command-chat/);
  assert.match(css, /\.scene-project__command-secondary:focus-visible/);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__command-secondary:not\(\.scene-project__command-chat\)\s*\{[^}]*display:\s*none/s);
  assert.match(sceneProject, /scene-project__command-safe[\s\S]*不输出设备/);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__command-actions\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(0,\s*\.86fr\)/);
  assert.doesNotMatch(css, /\.scene-project__transport|\.scene-project__hero-title|\.scene-project__devices/);
  assert.match(css, /\.scene-project__material-shelf/);
  assert.match(css, /\.scene-project__material-mini-rail/);
  assert.match(css, /\.scene-project__material-mini-item/);
  assert.match(css, /\.scene-project__material-mini-item\[data-favorite='true'\]/);
  assert.match(css, /\.scene-project__material-mini-card/);
  assert.match(css, /\.scene-project__material-favorite/);
  assert.match(css, /\.scene-project__material-favorite\[data-active='true'\]/);
  assert.match(css, /\.scene-project__material-mini-wave/);
  assert.match(css, /\.scene-project__material-mini-copy/);
  assert.match(css, /\.scene-project__material-mini-meta/);
  assert.match(css, /\.scene-project__material-preview-note/);
  assert.match(css, /\.scene-project__material-duplicate-note/);
  assert.match(css, /\.scene-project__material-expand/);
  assert.match(css, /\.scene-project__material-batch-actions/);
  assert.match(css, /\.scene-project__material-grip/);
  assert.match(css, /\.scene-project__material-grip-dots/);
  assert.match(css, /\.scene-project__material-restore-all/);
  assert.match(css, /\.scene-project__material-mini-item\[data-drop-target='true'\]/);
  assert.match(css, /\.scene-project__material-mini-card\[data-batch-selected='true'\]/);
  assert.match(css, /\.scene-project__material-mini-card\[data-preview='true'\]/);
  assert.match(css, /\.scene-project__material-mini-card\[data-preview-intent='press'\]/);
  assert.match(css, /\.scene-project__material-title/);
  assert.match(css, /\.scene-project__material-header-tools/);
  assert.match(css, /\.scene-project__material-batch-actions\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) repeat\(3, auto\)/s);
  assert.doesNotMatch(css, /\.scene-project__material-batch-actions\s*\{[^}]*grid-area:\s*sources/s);
  assert.doesNotMatch(css, /\.scene-project__material-tools/);
  assert.doesNotMatch(css, /\.scene-project__material-mini-card:not\(\[data-state='selected'\]\)/);
  assert.doesNotMatch(css, /\.scene-project__material-drawer|\.scene-project__material-rail|\.scene-project__material-chip|\.scene-project__material-select|\.scene-project__material-controls|\.scene-project__material-check|\.scene-project__material-detail/);
  assert.doesNotMatch(css, /max-width:\s*480px[\s\S]*\.scene-project__material-mini-copy em\s*\{[^}]*display:\s*none/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-mini-rail\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-grip\s*\{[^}]*position:\s*absolute/s);
  assert.match(css, /\.scene-project__source-adapters/);
  assert.doesNotMatch(css, /\.scene-project__source-dock/);
  assert.doesNotMatch(css, /\.scene-project__source-tabs/);
  assert.match(css, /\.scene-project__clip-source/);
  assert.match(css, /\.scene-project__clip-actions/);
  assert.match(sceneProject, /selectedObjectLens = computed/);
  assert.match(sceneProject, /class="scene-project__selected-object-lens"/);
  assert.match(sceneProject, /data-layout="selected-object-lens"/);
  assert.match(sceneProject, /class="scene-project__object-wave"/);
  assert.match(sceneProject, /class="scene-project__object-metrics"/);
  assert.match(sceneProject, /class="scene-project__object-rhythm"/);
  assert.match(sceneProject, /selectedObjectLens\.previewPoints/);
  assert.match(sceneProject, /selectedObjectLens\.metrics/);
  assert.match(sceneProject, /selectedObjectLens\.rhythmSummary/);
  assert.doesNotMatch(sceneProject, /scene-project__object-lens-(?:drawer|board|manager)/);
  assert.match(css, /\.scene-project__selected-object-lens\s*\{[^}]*display:\s*grid[\s\S]*border-radius:\s*12px/s);
  assert.match(css, /\.scene-project__object-wave\s*\{[^}]*height:\s*24px/s);
  assert.match(css, /\.scene-project__object-wave polyline\s*\{[^}]*vector-effect:\s*non-scaling-stroke/s);
  assert.match(css, /\.scene-project__object-metrics\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.scene-project__object-metrics dd\s*\{[^}]*font-variant-numeric:\s*tabular-nums/s);
  assert.match(css, /\.scene-project__selected-object-lens \.scene-project__object-rhythm\s*\{[^}]*font-variant-numeric:\s*tabular-nums/s);
  assert.doesNotMatch(css, /\.scene-project__object-lens-(?:drawer|board|manager)/);
  assert.match(css, /\.scene-project__clip-actions\s*\{[^}]*grid-template-columns:\s*minmax\(76px,\s*0\.62fr\) minmax\(0,\s*1fr\)[^}]*border-radius:\s*999px/s);
  assert.match(css, /\.scene-project__clip-actions > div\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.scene-project__clip-actions button\s*\{[^}]*min-height:\s*24px/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__clip-actions button\s*\{[^}]*min-height:\s*44px/s);
  assert.doesNotMatch(css, /\.scene-project__clip-action-(?:drawer|board|panel|manager)/);
  assert.doesNotMatch(css, /\.scene-project__option-pills|\.scene-project__edit-group/);
  assert.match(css, /\.scene-project__value-picker/);
  assert.match(css, /\.scene-project__value-range/);
  assert.doesNotMatch(css, /\.scene-project__lane-range/);
  assert.match(css, /\.scene-project__value-stepper/);
  assert.match(css, /\.scene-project__value-stepper\s*\{[^}]*box-shadow:/s);
  assert.match(css, /\.scene-project__value-stepper label\s*\{[^}]*border:\s*1px solid color-mix\(in srgb, var\(--xn-green\) 30%/s);
  assert.match(css, /\.scene-project__track-editor \.scene-project__value-picker > header\s*\{[^}]*grid-template-columns:\s*minmax\(58px,\s*0\.42fr\) minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.scene-project__sidecar \.scene-project__preset-drawer > summary\s*\{[^}]*min-height:\s*26px/s);
  assert.match(css, /\.scene-project__preset-drawer/);
  assert.match(css, /\.scene-project__preset-tools/);
  assert.match(css, /\.scene-project__preset-cloud/);
  assert.doesNotMatch(css, /\.scene-project__rail-control|\.scene-project__preset-strip/);
  assert.doesNotMatch(css, /\.scene-project__material-dock/);
  assert.match(css, /\.scene-project__board/);
  assert.doesNotMatch(css, /\.scene-project__device-dock|\.scene-project__fleet--dock|\.scene-project__fleet-card|\.scene-project__generation-row/);
  assert.match(css, /\.scene-project__fleet-strip/);
  assert.match(css, /\.scene-project__templates/);
  assert.match(css, /\.scene-project__templates > summary/);
  assert.match(css, /\.scene-project__template-rail:not\(\[open\]\) \.scene-project__template-rail-grid\s*\{\s*display:\s*none;\s*\}/);
  assert.match(css, /\.scene-project__template-rail-grid/);
  assert.match(css, /\.scene-project__template-chip/);
  assert.match(css, /\.scene-project__template-rail-grid\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(132px,\s*168px\)\)/s);
  assert.match(css, /\.scene-project__template-rail-grid\s*\{[^}]*justify-content:\s*start/s);
  assert.match(css, /max-width:\s*900px[\s\S]*\.scene-project__template-rail-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.scene-project__template-chip\s*\{[^}]*min-height:\s*54px[\s\S]*grid-template-areas:[^}]*"wave kicker"[^}]*"wave title"/s);
  assert.doesNotMatch(css, /\.scene-project__template-(?:drawer|grid|card)/);
  assert.match(sceneProject, /class="scene-project__default-summary"/);
  assert.match(css, /\.scene-project__sidecar\[data-layout='selected-object-dock'\]/);
  assert.match(css, /\.scene-project__default-dock/);
  assert.match(css, /\.scene-project__default-head/);
  assert.match(css, /\.scene-project__default-summary/);
  assert.match(css, /\.scene-project__default-chip-strip/);
  assert.match(css, /\.scene-project__default-chip-strip\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.scene-project__default-chip-strip\s*\{[^}]*grid-template-columns:\s*1fr/s);
  assert.match(css, /\.scene-project__default-dock \.scene-project__value-picker > header\s*\{[^}]*min-height:\s*21px[\s\S]*grid-template-columns:\s*minmax\(42px,\s*0\.34fr\) minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.scene-project__default-dock \.scene-project__preset-drawer > summary\s*\{[^}]*position:\s*absolute[\s\S]*width:\s*24px/s);
  assert.match(css, /\.scene-project__default-dock \.scene-project__preset-drawer > summary em\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\.scene-project__sidecar \.scene-project__track-editor \.scene-project__value-picker > header\s*\{[^}]*min-height:\s*34px[\s\S]*grid-template-columns:\s*minmax\(50px,\s*0\.36fr\) minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.scene-project__sidecar \.scene-project__track-editor \.scene-project__preset-drawer > summary\s*\{[^}]*position:\s*absolute[\s\S]*width:\s*74px/s);
  assert.match(css, /\.scene-project__sidecar \.scene-project__track-editor \.scene-project__preset-drawer > summary\s*\{[^}]*grid-template-rows:\s*9px 9px/s);
  assert.doesNotMatch(css, /\.scene-project__sidecar \.scene-project__track-editor \.scene-project__preset-drawer > summary span,\s*\.scene-project__sidecar \.scene-project__track-editor \.scene-project__preset-drawer > summary em\s*\{\s*display:\s*none/s);
  assert.match(css, /\.scene-project__default-translation\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
  assert.doesNotMatch(css, /\.scene-project__sidecar-panel--controls|\.scene-project__control-deck|\.scene-project__quick|\.scene-project__deck-head|\.scene-project__feeling-rails|\.scene-project__timing-grid|\.scene-project__duration/);
  assert.match(sceneProject, /class="scene-project__sidecar-panel scene-project__review-dock"/);
  assert.match(sceneProject, /class="scene-project__sidecar-summary-values scene-project__review-summary-values"/);
  assert.match(sceneProject, /class="scene-project__review-body"/);
  assert.match(css, /\.scene-project__review-dock > summary\s*\{[^}]*min-height:\s*30px[\s\S]*grid-template-columns:\s*minmax\(28px,\s*0\.22fr\) minmax\(0,\s*1fr\) 12px/s);
  assert.match(css, /\.scene-project__review-summary-values\s*\{[^}]*flex-wrap:\s*nowrap[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.scene-project__review-summary-values em\s*\{[^}]*flex:\s*0 1 auto[\s\S]*min-width:\s*0[\s\S]*min-height:\s*16px[\s\S]*overflow:\s*hidden[\s\S]*font-size:\s*6\.5px[\s\S]*text-overflow:\s*ellipsis/s);
  assert.doesNotMatch(css, /\.scene-project__review-summary-values\s*\{[^}]*flex-wrap:\s*wrap[\s\S]*overflow:\s*visible/s);
  assert.doesNotMatch(css, /\.scene-project__review-summary-values em\s*\{[^}]*min-width:\s*max-content[\s\S]*overflow:\s*visible[\s\S]*text-overflow:\s*clip/s);
  assert.match(css, /\.scene-project__review-body\s*\{[^}]*display:\s*grid/s);
  assert.doesNotMatch(sceneProject, /scene-project__sidecar-panel--preview|scene-project__sidecar-panel--compatibility/);
  assert.doesNotMatch(css, /\.scene-project__sidecar-panel--preview|\.scene-project__sidecar-panel--compatibility/);
  assert.doesNotMatch(css, /\.scene-project__arrangements/);
  assert.doesNotMatch(css, /\.scene-project__device-card/);
  assert.doesNotMatch(css, /\.scene-project__track-chip/);
  assert.doesNotMatch(css, /\.scene-project__track-chips/);
  assert.doesNotMatch(css, /\.scene-project__device-library/);
  assert.match(css, /\.scene-project__lane\[data-selected='true'\]/);
  assert.match(css, /\.scene-project__lane-group/);
  assert.match(css, /\.scene-project__lane-group-head/);
  assert.match(css, /\.scene-project__lane-group-status/);
  assert.match(css, /\.scene-project__lane-group-channels/);
  assert.match(sceneProject, /aria-label="设备时间窗与通道选择"/);
  assert.match(css, /\.scene-project__lane-group\s*\{[^}]*grid-template-columns:\s*1fr/s);
  assert.match(css, /\.scene-project__lane-group-head\s*\{[^}]*grid-template-columns:\s*minmax\(150px, 0\.72fr\) auto minmax\(0, 1fr\)/s);
  assert.doesNotMatch(css, /\.scene-project__lane-group\s*\{[^}]*grid-template-columns:\s*minmax\(132px, 0\.18fr\) minmax\(0, 1fr\)/s);
  assert.doesNotMatch(css, /\.scene-project__lane-group-head\s*\{[^}]*grid-template-columns:\s*minmax\(124px, 0\.28fr\) minmax\(0, 1fr\)/s);
  assert.doesNotMatch(css, /\.scene-project__device-workbench|\.scene-project__device-bus|\.scene-project__channel-deck|\.scene-project__channel-map/);
  assert.match(sceneProject, />设备时间窗<\/em>/);
  assert.doesNotMatch(css, /grid-template-columns:\s*minmax\(120px, 0\.46fr\) minmax\(230px, 0\.72fr\) minmax\(170px, 1fr\)/);
  assert.match(css, /\.scene-project__value-picker--mini/);
  assert.match(css, /\.scene-project__lane-stack\s*\{[^}]*grid-template-columns:\s*1fr/s);
  assert.match(css, /\.scene-project__lane-stack:not\(\.scene-project__lane-stack--nle\)\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  const bareLaneStackBlocks = [...css.matchAll(/(?:^|\n)\.scene-project__lane-stack\s*\{(?<body>[^}]*)\}/g)];
  assert.ok(bareLaneStackBlocks.length > 0, 'bare lane stack rule should exist as the single-column base');
  for (const block of bareLaneStackBlocks) {
    assert.doesNotMatch(block.groups.body, /repeat\(2,\s*minmax\(0,\s*1fr\)\)/, 'bare NLE lane stack must not inherit the non-NLE two-column rule');
  }
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane\s*\{[^}]*position:\s*relative/s);
  assert.doesNotMatch(css, /\.scene-project__lane-stack--nle \.scene-project__lane\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane > header\s*\{[^}]*z-index:\s*1/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane > header\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane-canvas\s*\{[^}]*z-index:\s*2/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane-canvas\s*\{[^}]*pointer-events:\s*auto/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane-clip\s*\{[^}]*z-index:\s*8\s*!important/s);
  assert.match(css, /\.scene-project__lane-stack--nle \.scene-project__lane-clip\s*\{[^}]*pointer-events:\s*auto/s);
  assert.match(sceneProject, /:aria-label="`轨道参数：波形 \$\{timelineRowMaterial\(row\)\}，起点 \$\{timelineRowStartValue\(row\)\}，循环 \$\{timelineRowLoopValue\(row\)\}，倒计时 \$\{timelineRowCountdownValue\(row\)\}，叠放 \$\{timelineRowStackValue\(row\)\}`"/);
  assert.match(sceneProject, /function compactTrackBadgeLabel\(label = ''\)/);
  for (const compactLabel of [`'E 电输出': 'E'`, `'M 震动': 'M'`, `'括约肌压力': '内压'`, `'踮脚压力': '脚压'`, `'固件玩法': '玩法'`, `'蠕动泵': '蠕泵'`]) {
    assert.match(sceneProject, new RegExp(compactLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(sceneProject, /shortLabel:\s*compactTrackBadgeLabel\(row\.trackLabel \|\| row\.detail\)/);
  assert.match(sceneProject, /<strong :title="badge\.label">\{\{ badge\.shortLabel \|\| badge\.label\.replace\(' 通道', ''\) \}\}<\/strong>/);
  assert.match(css, /\.scene-project__lane\[data-endpoint='vibration\.power'\] \.scene-project__lane-clip\s*\{[^}]*var\(--scene-command-pink\)/s);
  assert.match(css, /\.scene-project__lane\[data-endpoint='electrical\.envelope'\] \.scene-project__lane-current\s*\{[^}]*var\(--xn-amber\)/s);
  assert.match(css, /\.scene-project__lane\[data-endpoint='vibration\.power'\] \.scene-project__lane-current\s*\{[^}]*var\(--scene-command-pink\)/s);
  assert.match(css, /\.scene-project__lane-canvas \.scene-project__lane-waveform\s*\{[^}]*width:\s*100%[^}]*height:\s*100%/s);
  assert.match(css, /\.scene-project__lane-canvas \.scene-project__lane-waveform-line\s*\{[^}]*stroke:\s*var\(--xn-green\)/s);
  assert.match(css, /\.scene-project__clip-waveform\s*\{[^}]*position:\s*absolute[\s\S]*pointer-events:\s*none/s);
  assert.match(css, /\.scene-project__clip-waveform polyline\s*\{[^}]*vector-effect:\s*non-scaling-stroke/s);
  assert.match(css, /\.scene-project__clip-rhythm\s*\{[^}]*position:\s*absolute[\s\S]*pointer-events:\s*none/s);
  assert.match(css, /\.scene-project__clip-rhythm i\s*\{[^}]*left:\s*var\(--rhythm-position\)/s);
  assert.match(css, /\.scene-project__clip-rhythm i\[data-kind='loop'\]\s*\{[^}]*var\(--scene-command-pink\)/s);
  assert.match(css, /\.scene-project__clip-rhythm i\[data-kind='edge'\]\s*\{/);
  assert.match(css, /\.scene-project__clip-content strong,[\s\S]*\.scene-project__clip-content em\s*\{[^}]*z-index:\s*2/s);
  assert.match(css, /\.scene-project__lane\[data-overlap='true'\] \.scene-project__lane-canvas\s*\{/);
  assert.match(css, /\.scene-project__lane-stack-badge\s*\{/);
  assert.match(css, /\.scene-project__lane-stack-badge strong,/);
  assert.match(css, /\.scene-project__lane-inline-stack\s*\{/);
  assert.match(css, /\.scene-project__lane-inline-stack\[data-active='true'\]\s*\{/);
  assert.match(css, /\.scene-project__lane-inline-meta\s*\{[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane > header\s*\{[^}]*grid-template-columns:\s*minmax\(54px,\s*1fr\) auto/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane-inline-meta small\s*\{[^}]*display:\s*grid/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane\s*\{[^}]*min-height:\s*calc\(58px \+ \(var\(--clip-rows, 1\) \* 26px\)\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane-canvas\s*\{[^}]*min-height:\s*calc\(26px \+ \(var\(--clip-rows, 1\) \* 26px\)\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-group-head\[data-layout='compact-score-head'\]\s*\{[^}]*grid-template-columns:\s*minmax\(74px,\s*0\.34fr\) minmax\(0,\s*1fr\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-group-head\[data-layout='compact-score-head'\] \.scene-project__lane-group-channel\s*\{[^}]*max-width:\s*52px/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane > header\s*\{[^}]*grid-template-columns:\s*minmax\(42px,\s*1fr\) auto minmax\(76px,\s*auto\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane-inline-meta small\s*\{[^}]*display:\s*none\s*!important/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-inline-stack\s*\{[^}]*max-width:\s*76px/s);
  assert.doesNotMatch(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-inline-stack em\s*\{[^}]*display:\s*none/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane\s*\{[^}]*min-height:\s*calc\(62px \+ \(var\(--clip-rows, 1\) \* 30px\)\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__lane-stack--nle \.scene-project__lane-canvas\s*\{[^}]*min-height:\s*calc\(44px \+ \(var\(--clip-rows, 1\) \* 30px\)\)/s);
  assert.match(css, /\.scene-project__lane\s*\{[^}]*border-radius:\s*0/s);
  assert.doesNotMatch(css, /\.scene-project__lane\s*\{[^}]*grid-template-columns:\s*minmax\(72px, 0\.26fr\) minmax\(0, 1fr\)/s);
  assert.match(css, /\.scene-project__lane-current/);
  assert.match(css, /\.scene-project__lane-inline-meta\s*\{[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/s);
  assert.doesNotMatch(css, /\.scene-project__lane-meta-strip|\.scene-project__lane-current-controls|\.scene-project__lane-preset-drawer|\.scene-project__lane-position-control/);
  assert.match(css, /\.scene-project__track-editor-stack/);
  assert.match(css, /\.scene-project__track-editor \.scene-project__value-picker/);
  assert.doesNotMatch(css, /\.scene-project__lane-preset-tools--quad|\.scene-project__lane-action-drawer/);
  assert.match(css, /\.scene-project__ruler i\s*\{[^}]*left:\s*calc\(100% \* var\(--timeline-position\)\)/s);
  assert.doesNotMatch(css, /grid-template-columns:\s*var\(--timeline-label-width\) minmax\(0, 1fr\)|grid-template-columns:\s*minmax\(124px, 0\.22fr\) minmax\(0, 1fr\)/);
  assert.match(css, /\.scene-project__lane-clip/);
  assert.match(css, /\.scene-project__lane-clip\[data-selected='true'\]/);
  assert.match(css, /\.scene-project__clip-handle/);
  assert.match(css, /\.scene-project\[data-timeline-dragging='true'\]/);
  assert.match(sceneProject, /TIMELINE_MAGNETIC_SNAP_MIN_MS/);
  assert.match(sceneProject, /TIMELINE_MAGNETIC_SNAP_MAX_MS/);
  assert.match(sceneProject, /TIMELINE_DRAG_EXTEND_MIN_MS/);
  assert.match(sceneProject, /TIMELINE_DRAG_EXTEND_MAX_MS/);
  assert.match(sceneProject, /function timelineSnapAnchorsForCell\(cell, activeClipIndex = -1\)/);
  assert.match(sceneProject, /function resolveTimelineMagneticSnap\(cell, proposedMs, totalMs, activeClipIndex = -1, edge = 'start'\)/);
  assert.match(sceneProject, /function timelineDragExtensionHorizonMs\(drag\)/);
  assert.match(sceneProject, /function timelineSnapGuideForRow\(row\)/);
  assert.match(sceneProject, /const maxStartMs = Math\.max\(0, timelineDragExtensionHorizonMs\(drag\) - drag\.activeMs\)/);
  assert.match(sceneProject, /class="scene-project__snap-guide"/);
  assert.match(sceneProject, /:data-snap-state="timelineSnapGuideForRow\(row\) \? 'magnetic' : 'none'"/);
  assert.match(css, /\.scene-project__lane\[data-snap-state='magnetic'\] \.scene-project__lane-canvas/);
  assert.match(css, /\.scene-project__snap-guide\s*\{[^}]*left:\s*calc\(var\(--snap-position\) - 1px\)[\s\S]*z-index:\s*16/s);
  assert.match(css, /\.scene-project__snap-guide strong,[\s\S]*\.scene-project__snap-guide em\s*\{[^}]*white-space:\s*nowrap/s);
  assert.doesNotMatch(sceneProject, /提前 0\.5s|后移 0\.5s|缩短 0\.5s|拉长 0\.5s/);
  assert.match(css, /\.scene-project__clip-handle\s*\{[^}]*cursor:\s*ew-resize/s);
  assert.match(css, /\.scene-project__lane-clip\s*\{[^}]*touch-action:\s*none/s);
  assert.doesNotMatch(css, /\.scene-project__lane-actions/);
  assert.match(css, /\.scene-project__track-editor/);
  assert.match(css, /\.scene-project__material-mini-rail\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(78px,\s*92px\)\)/s);
  assert.match(sceneProject, /class="scene-project__material-title"[^>]*:title="materialShelfHint"[^>]*:aria-label="`波形池，\$\{materialShelfHint\}`"/);
  assert.match(css, /\.scene-project__material-title small\s*\{[^}]*display:\s*none\s*!important/s);
  assert.match(sceneProject, /class="scene-project__source-adapters" data-layout="compact-intake-chips"/);
  assert.match(sceneProject, /class="scene-project__source-adapter-chip"/);
  assert.match(sceneProject, /class="scene-project__source-adapter-mark"/);
  assert.match(css, /\.scene-project__material-shelf\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[\s\S]*"summary"[\s\S]*"mini"/s);
  assert.match(css, /\.scene-project__material-shelf\[data-expanded='true'\]\s*\{[^}]*"summary"[\s\S]*"mini"/s);
  assert.doesNotMatch(css, /\.scene-project__material-shelf\s*\{[^}]*"summary mini sources"/s);
  assert.doesNotMatch(css, /"summary sources"/);
  assert.doesNotMatch(css, /\.scene-project__material-shelf\[data-expanded='true'\]\s*\{[^}]*tools/s);
  assert.match(css, /\.scene-project__material-mini-item\s*\{[^}]*width:\s*min\(92px,\s*100%\)/s);
  assert.doesNotMatch(css, /\.scene-project__material-mini-rail\s*\{[^}]*repeat\(auto-fill,\s*minmax\(118px,\s*1fr\)\)/s);
  assert.match(css, /\.scene-project__source-adapters\s*\{[^}]*border-radius:\s*999px[^}]*background:/s);
  assert.match(css, /\.scene-project__source-adapters\s*\{[^}]*max-width:\s*168px/s);
  assert.match(css, /\.scene-project__source-adapters button\s*\{[^}]*min-height:\s*28px[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[^}]*border-radius:\s*999px/s);
  assert.match(css, /\.scene-project__source-adapter-mark/);
  assert.doesNotMatch(css, /\.scene-project__source-adapters button\s*\{[^}]*min-height:\s*44px[^}]*border-radius:\s*12px/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-batch-actions\s*\{[^}]*grid-column:\s*1 \/ -1[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)[^}]*min-height:\s*44px/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-batch-actions button\s*\{[^}]*min-height:\s*38px/s);
  assert.match(css, /\.native-page\.waveform-workspace\s*\{[^}]*width:\s*min\(1740px,\s*100vw\)[^}]*max-width:\s*100%[^}]*padding-inline:\s*clamp\(14px,\s*2\.4vw,\s*34px\)/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.native-page\.waveform-workspace\s*\{[^}]*width:\s*100vw[^}]*max-width:\s*100vw[^}]*padding-inline:\s*8px[^}]*overflow-x:\s*clip/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.waveform-workspace__body,[\s\S]*\.scene-project__board-shell,[\s\S]*\.scene-project__timeline,[\s\S]*\.scene-project__sidecar\s*\{[^}]*width:\s*100%[^}]*max-width:\s*100%[^}]*min-width:\s*0/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.scene-project__command-hero,[\s\S]*\.scene-project__board-shell,[\s\S]*\.scene-project__lane-group-head\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.scene-project__surface::after\s*\{[^}]*repeating-linear-gradient\(90deg[\s\S]*repeating-linear-gradient\(0deg/s);
  assert.match(css, /\.scene-project__board-shell\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) clamp\(224px,\s*12\.8vw,\s*258px\)/s);
  assert.match(css, /\.scene-project__board\[data-layout='timeline-theater'\]\s*\{[^}]*gap:\s*7px/s);
  assert.match(css, /\.scene-project__board\[data-layout='timeline-theater'\] > header\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\.scene-project__board-shell\[data-layout='canvas-dominant-stage'\]\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) clamp\(214px,\s*11\.8vw,\s*244px\)[^}]*gap:\s*9px/s);
  assert.match(css, /\.scene-project__timeline\[data-layout='timeline-theater-canvas'\]\s*\{[^}]*gap:\s*6px[^}]*padding:\s*8px/s);
  assert.match(css, /\.scene-project__timeline\[data-layout='timeline-theater-canvas'\] \.scene-project__lane-stack--nle \.scene-project__lane-canvas\s*\{[^}]*min-height:\s*calc\(52px \+ \(var\(--clip-rows,\s*1\) \* 38px\)\)/s);
  assert.match(css, /min-width:\s*1440px[\s\S]*\.scene-project__board-shell\[data-layout='canvas-dominant-stage'\]\s*\{[^}]*clamp\(208px,\s*11vw,\s*236px\)/s);
  assert.doesNotMatch(css, /clamp\(232px,\s*18vw,\s*268px\)/);
  assert.doesNotMatch(css, /clamp\(248px,\s*20vw,\s*304px\)/);
  assert.doesNotMatch(css, /clamp\(244px,\s*14\.5vw,\s*286px\)/);
  assert.doesNotMatch(css, /\.scene-project__board-shell\s*\{[^}]*minmax\(320px,\s*0\.46fr\)/s);
  assert.doesNotMatch(css, /source-gallery|card-board|scene-project__gallery-board|scene-project__source-gallery/);
  assert.match(css, /\.scene-project__sidecar \.scene-project__default-dock/);
  assert.match(css, /\.scene-project__state-button/);
  assert.match(css, /scenePreviewStateSweep/);
  assert.match(css, /scenePreviewSpin/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*scene-project__state-button/);
  assert.match(waveformWorkspaceBrowser, /async function clickCompatibilityCheck\(page, label\)/);
  assert.match(waveformWorkspaceBrowser, /async function visibleElementHandle\(page, locator, label\)/);
  assert.match(waveformWorkspaceBrowser, /async function clickVerified\(page, locator, label\)/);
  assert.match(waveformWorkspaceBrowser, /const projectVersionStorageKey = 'xiaonian\.signalLoom\.projectVersions\.v1'/);
  assert.match(waveformWorkspaceBrowser, /async function assertLocalProjectVersionFlow\(page, historyDock, historyMessage, width, theme\)/);
  assert.match(waveformWorkspaceBrowser, /storedProjectVersionAudit/);
  assert.match(waveformWorkspaceBrowser, /保存本机版本/);
  assert.match(waveformWorkspaceBrowser, /恢复本地项目版本|restore local project version/);
  assert.match(waveformWorkspaceBrowser, /page\.reload\(\{ waitUntil: 'domcontentloaded' \}\)/);
  assert.match(waveformWorkspaceBrowser, /projectVersionStorageKey\]/);
  assert.doesNotMatch(waveformWorkspaceBrowser, /assert\.match\(freshTimelineToolbarText, \/版本待接|disabled version placeholder should be visible|phone timeline toolbar should not expose hidden disabled version copy/);
  assert.match(waveformWorkspaceBrowser, /async function pointerClickVerified\(page, locator, label\)/);
  assert.match(waveformWorkspaceBrowser, /stayed disabled before pointer click/);
  assert.match(waveformWorkspaceBrowser, /!\(element instanceof HTMLButtonElement\) \|\| !element\.disabled/);
  assert.match(waveformWorkspaceBrowser, /const handles = await locator\.elementHandles\(\)/);
  assert.match(waveformWorkspaceBrowser, /rect\.width > 0 && rect\.height > 0/);
  assert.match(waveformWorkspaceBrowser, /return handle;\n\}/);
  assert.match(waveformWorkspaceBrowser, /const handle = await assertCenterClickable\(page, locator, label\)/);
  assert.match(waveformWorkspaceBrowser, /await page\.mouse\.click\(point\.x, point\.y\)/);
  assert.match(waveformWorkspaceBrowser, /handle\.evaluate\(\(element\) =>/);
  assert.match(waveformWorkspaceBrowser, /element\.click\(\)/);
  assert.match(waveformWorkspaceBrowser, /async function dragMaterialCardToTimeline\(page, materialCard, targetCanvas, label\)/);
  assert.match(waveformWorkspaceBrowser, /new DataTransfer\(\)/);
  assert.match(waveformWorkspaceBrowser, /\[source, 'dragstart'/);
  assert.match(waveformWorkspaceBrowser, /\[target, 'dragover'/);
  assert.match(waveformWorkspaceBrowser, /\[target, 'drop'/);
  assert.match(waveformWorkspaceBrowser, /new DragEvent\(type, init\)/);
  assert.match(waveformWorkspaceBrowser, /\.scene-project__compatibility/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, historyDock\.getByRole\('button', \{ name: \/撤销 套用 三设备错峰\/ \}\), 'workspace history undo'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, historyDock\.getByRole\('button', \{ name: \/重做 套用 三设备错峰\/ \}\), 'workspace history redo'\)/);
  assert.match(waveformWorkspaceBrowser, /重 套模板/);
  assert.doesNotMatch(waveformWorkspaceBrowser, /textContent\?\.includes\('已重做：套用 三设备错峰'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, firstTimelineMaterial\.locator\('\.scene-project__material-mini-card'\), 'first timeline material card selection'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, secondTimelineMaterial\.locator\('\.scene-project__material-mini-card'\), 'second timeline material card selection'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, secondAddedClip, 'second added timeline clip selection'\)/);
  assert.match(waveformWorkspaceBrowser, /const waitForTargetLaneClipCount = async/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, clipActions\.getByRole\('button', \{ name: '复制片段' \}\), 'copy selected timeline clip'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, clipActions\.getByRole\('button', \{ name: '拆分片段' \}\), 'split selected timeline clip'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, clipActions\.getByRole\('button', \{ name: '删除片段' \}\), 'delete selected timeline clip'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, historyDock\.getByRole\('button', \{ name: \/撤销 \.\*删除片段\/ \}\), 'undo selected timeline clip delete'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, postLayCandidate\.locator\('\.scene-project__material-mini-card'\), 'post-lay material mini card selection'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, materialBatchActions\.getByRole\('button', \{ name: '预览' \}\), 'selected material preview action'\)/);
  assert.match(waveformWorkspaceBrowser, /clickVerified\(page, materialBatchActions\.getByRole\('button', \{ name: '移出' \}\), 'selected material hide action'\)/);
  assert.match(waveformWorkspaceBrowser, /pointerClickVerified\(page, startButton, 'virtual preview start'\)/);
  assert.match(waveformWorkspaceBrowser, /async function clickRunningPreviewStop/);
  assert.match(waveformWorkspaceBrowser, /clickRunningPreviewStop\(page, 'virtual preview stop'\)/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_CLEAN_SPLIT/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_SINGLE_PROCESS/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_LOW_MEMORY/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_CHILD/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_APPEND_OUTPUT/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_SKIP_MATRIX/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_SKIP_EXTRAS/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_MAX_CHILD_RSS_MB/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_CHILD_OLD_SPACE_MB/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_RENDERER_OLD_SPACE_MB/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_DEEP_INTERACTIONS/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_DEEP_POINTS/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_CLEANUP_ONLY/);
  assert.match(waveformWorkspaceBrowser, /process\.argv\.includes\('--cleanup-only'\)/);
  assert.match(waveformWorkspaceBrowser, /process\.argv\.includes\('--keep-output'\)/);
  assert.match(waveformWorkspaceBrowser, /XIAONIAN_VERIFY_KEEP_OUTPUT/);
  assert.match(waveformWorkspaceBrowser, /if \(!keepOutputOnCleanup\) fs\.rmSync\(outputRoot, \{ recursive: true, force: true \}\)/);
  assert.match(waveformWorkspaceBrowser, /const os = require\('node:os'\)/);
  assert.match(waveformWorkspaceBrowser, /hostTotalMemoryMb/);
  assert.match(waveformWorkspaceBrowser, /hostParallelism/);
  assert.match(waveformWorkspaceBrowser, /defaultFastCleanSplitConcurrency/);
  assert.match(waveformWorkspaceBrowser, /defaultDeepInteractionPoints/);
  assert.match(waveformWorkspaceBrowser, /function normalizeDeepInteractionMode/);
  assert.match(waveformWorkspaceBrowser, /function parseDeepInteractionPoints/);
  assert.match(waveformWorkspaceBrowser, /function shouldRunDeepWorkspaceInteraction/);
  assert.match(waveformWorkspaceBrowser, /function plannedDeepInteractionCount/);
  assert.match(waveformWorkspaceBrowser, /function optionalPositiveInteger/);
  assert.match(waveformWorkspaceBrowser, /function processTreePids/);
  assert.match(waveformWorkspaceBrowser, /function processRowsWithArgs/);
  assert.match(waveformWorkspaceBrowser, /function verifierDescendantPids/);
  assert.match(waveformWorkspaceBrowser, /function peerVerifierProcessPids/);
  assert.match(waveformWorkspaceBrowser, /function signalProcessTree/);
  assert.match(waveformWorkspaceBrowser, /async function settleVerifierCleanup/);
  assert.match(waveformWorkspaceBrowser, /function installParentTerminationCleanup/);
  assert.match(waveformWorkspaceBrowser, /function runCleanupOnly/);
  assert.match(waveformWorkspaceBrowser, /async function closeVerifierResources/);
  assert.match(waveformWorkspaceBrowser, /function runCleanSplitChild/);
  assert.match(waveformWorkspaceBrowser, /async function runCleanSplitMatrix/);
  assert.match(waveformWorkspaceBrowser, /function processTreeRssMb/);
  assert.match(waveformWorkspaceBrowser, /--max-old-space-size=\$\{childOldSpaceMb\}/);
  assert.match(waveformWorkspaceBrowser, /--js-flags=--max-old-space-size=\$\{rendererOldSpaceMb\}/);
  assert.match(waveformWorkspaceBrowser, /lowMemoryCompatibilityMode \? lowMemoryConcurrency : defaultFastCleanSplitConcurrency/);
  assert.match(waveformWorkspaceBrowser, /lowMemoryCompatibilityMode \? 2048 : 0/);
  assert.match(waveformWorkspaceBrowser, /lowMemoryCompatibilityMode \? 512 : 1536/);
  assert.match(waveformWorkspaceBrowser, /lowMemoryCompatibilityMode \? 128 : 384/);
  assert.match(waveformWorkspaceBrowser, /const concurrency = Math\.min\(cleanSplitConcurrency, Math\.max\(1, tasks\.length\)\)/);
  assert.match(waveformWorkspaceBrowser, /Promise\.allSettled\(batch\.map\(\(task\) => runCleanSplitChild\(task\.label, task\.env\)\)\)/);
  assert.match(waveformWorkspaceBrowser, /installParentTerminationCleanup\(\)/);
  assert.match(waveformWorkspaceBrowser, /const checkpoint = await settleVerifierCleanup/);
  assert.match(waveformWorkspaceBrowser, /remainingVerifierDescendants/);
  assert.match(waveformWorkspaceBrowser, /clean-split cleanup left \$\{checkpoint\.remainingVerifierDescendants\} verifier descendant process\(es\) after batch/);
  assert.match(waveformWorkspaceBrowser, /mode: lowMemoryCompatibilityMode \? 'low-memory-split' : 'full-speed-clean-split'/);
  assert.match(waveformWorkspaceBrowser, /concurrency,/);
  assert.match(waveformWorkspaceBrowser, /hostParallelism,/);
  assert.match(waveformWorkspaceBrowser, /hostTotalMemoryMb,/);
  assert.match(waveformWorkspaceBrowser, /childOldSpaceMb,/);
  assert.match(waveformWorkspaceBrowser, /rendererOldSpaceMb,/);
  assert.match(waveformWorkspaceBrowser, /matrixChildren: shouldRunMatrix \? widths\.length \* themes\.length \* sources\.length : 0/);
  assert.match(waveformWorkspaceBrowser, /deepInteractions: \{[\s\S]*mode: deepInteractionMode[\s\S]*matrixChildren: plannedDeepInteractionCount\(\)/);
  assert.match(waveformWorkspaceBrowser, /rssCap: maxChildRssMb > 0 \? 'enforced' : 'report-only'/);
  assert.match(waveformWorkspaceBrowser, /theoreticalConcurrentRssCapMb: maxChildRssMb > 0 \? maxChildRssMb \* concurrency : null/);
  assert.match(waveformWorkspaceBrowser, /cleanupCheckpoints/);
  assert.match(waveformWorkspaceBrowser, /perChildBrowserBackendFinally: true/);
  assert.match(waveformWorkspaceBrowser, /parentBatchGc: true/);
  assert.match(waveformWorkspaceBrowser, /parentTerminationCleanup: true/);
  assert.match(waveformWorkspaceBrowser, /residualVerifierDescendantCheck: true/);
  assert.equal(packageJson.scripts['verify:waveform-workspace:browser'], 'node scripts/run-waveform-workspace-browser-verifier.js');
  assert.equal(packageJson.scripts['verify:waveform-workspace:browser:preview'], 'node scripts/run-waveform-workspace-browser-verifier.js --profile=preview');
  assert.equal(packageJson.scripts['verify:waveform-workspace:browser:raw'], 'node scripts/verify-waveform-workspace-browser.js');
  assert.equal(packageJson.scripts['verify:waveform-workspace:browser:exhaustive'], 'node scripts/run-waveform-workspace-browser-verifier.js --profile=exhaustive');
  assert.equal(packageJson.scripts['verify:waveform-workspace:browser:clean'], 'node scripts/verify-waveform-workspace-browser.js --cleanup-only');
  assert.match(waveformWorkspaceBrowserRunner, /profile:\s*'full'/);
  assert.match(waveformWorkspaceBrowserRunner, /lowMemory:\s*false/);
  assert.match(waveformWorkspaceBrowserRunner, /skipBuild:\s*false/);
  assert.match(waveformWorkspaceBrowserRunner, /skipPreCleanup:\s*false/);
  assert.match(waveformWorkspaceBrowserRunner, /if \(!\['full', 'exhaustive', 'preview'\]\.includes\(result\.profile\)\)/);
  assert.match(waveformWorkspaceBrowserRunner, /if \(arg === '--skip-build'\)/);
  assert.match(waveformWorkspaceBrowserRunner, /if \(arg === '--low-memory'\)/);
  assert.match(waveformWorkspaceBrowserRunner, /if \(arg === '--skip-pre-cleanup'\)/);
  assert.match(waveformWorkspaceBrowserRunner, /const preCleanupArgs = \[verifierScript, '--cleanup-only'\]/);
  assert.match(waveformWorkspaceBrowserRunner, /const cleanupArgs = \[verifierScript, '--cleanup-only', '--keep-output'\]/);
  assert.match(waveformWorkspaceBrowserRunner, /function npmCommand\(\)/);
  assert.match(waveformWorkspaceBrowserRunner, /function runCommand\(command, args, envPatch = \{\}\)/);
  assert.match(waveformWorkspaceBrowserRunner, /options\.profile === 'preview'/);
  assert.match(waveformWorkspaceBrowserRunner, /envPatch\.XIAONIAN_VERIFY_WIDTHS = '1440'/);
  assert.match(waveformWorkspaceBrowserRunner, /envPatch\.XIAONIAN_VERIFY_THEMES = 'light'/);
  assert.match(waveformWorkspaceBrowserRunner, /envPatch\.XIAONIAN_VERIFY_SOURCES = 'library'/);
  assert.match(waveformWorkspaceBrowserRunner, /envPatch\.XIAONIAN_VERIFY_SKIP_EXTRAS = '1'/);
  assert.match(waveformWorkspaceBrowserRunner, /envPatch\.XIAONIAN_VERIFY_DEEP_INTERACTIONS = 'none'/);
  assert.match(waveformWorkspaceBrowserRunner, /if \(!options\.skipPreCleanup\) await runNode\(preCleanupArgs\)/);
  assert.match(waveformWorkspaceBrowserRunner, /if \(!options\.skipBuild && !process\.env\.XIAONIAN_FRONTEND_URL\)/);
  assert.match(waveformWorkspaceBrowserRunner, /await runCommand\(npmCommand\(\), \['run', 'build', '--', '--mode', 'production'\]\)/);
  assert.match(waveformWorkspaceBrowserRunner, /async function cleanupAndAssert\(\)/);
  assert.match(waveformWorkspaceBrowserRunner, /finally \{\n\s+await cleanupAndAssert\(\);/);
  assert.match(waveformWorkspaceBrowserRunner, /remainingProjectScopedResidues/);
  assert.match(waveformWorkspaceBrowserRunner, /remainingWrapperDescendants/);
  assert.match(waveformWorkspaceBrowserRunner, /XIAONIAN_VERIFY_CLEAN_SPLIT/);
  assert.match(waveformWorkspaceBrowserRunner, /XIAONIAN_VERIFY_LOW_MEMORY: options\.lowMemory \? '1' : '0'/);
  assert.match(waveformWorkspaceBrowserRunner, /XIAONIAN_VERIFY_DEEP_INTERACTIONS = 'all'/);
  assert.match(waveformWorkspaceBrowserRunner, /waveform browser verification cleanup left project-scoped residual process\(es\)/);
  assert.match(waveformWorkspaceBrowser, /await closeVerifierResources\(browser, backend, 'waveform-workspace-browser-complete'\)/);
  assert.match(waveformWorkspaceBrowser, /extras continuous\+zoom\+intake\+mutations/);
  assert.match(waveformWorkspaceBrowser, /if \(cleanSplitParent\)[\s\S]*await runCleanSplitMatrix\(\);[\s\S]*return;/);
  assert.match(waveformWorkspaceBrowser, /if \(shouldRunMatrix\)[\s\S]*for \(const width of widths\)[\s\S]*for \(const theme of themes\)[\s\S]*for \(const source of sources\)/);
  assert.match(waveformWorkspaceBrowser, /source === 'library' && shouldRunDeepWorkspaceInteraction\(width, theme, source\)/);
  assert.match(waveformWorkspaceBrowser, /library layout-only @ \$\{width\}px \$\{theme\}/);
  assert.match(waveformWorkspaceBrowser, /layout-only library shards must keep recommended projects closed by default/);
  assert.match(waveformWorkspaceBrowser, /if \(shouldRunExtras\)[\s\S]*continuous resize[\s\S]*125% zoom[\s\S]*JSON file intake[\s\S]*CUNZHI01 fail-closed mutation control/s);
  assert.match(waveformWorkspaceBrowser, /增加YCY 飞机杯 V2\(\?: 三通道\)\? 数量/);
  assert.match(waveformWorkspaceBrowser, /增加YCY 飞机杯 V1\(\?: 三通道\)\? 数量/);
  assert.match(waveformWorkspaceBrowser, /YCY 飞机杯 V1\(\?: 三通道\)\? #1/);
  assert.match(waveformWorkspaceBrowser, /\(\?:YCY 飞机杯 V1\(\?: 三通道\)\?\|飞机杯V1\) #1/);
  assert.match(waveformWorkspaceBrowser, /scene-project__review-dock > summary[\s\S]*待证据/);
  assert.match(waveformWorkspaceBrowser, /staleReviewPanels = Array\.from\(document\.querySelectorAll\('\.scene-project__sidecar-panel--preview, \.scene-project__sidecar-panel--compatibility'\)\)\.length/);
  assert.match(waveformWorkspaceBrowser, /assert\.equal\(geometry\.staleReviewPanels,\s*0/);
  assert.doesNotMatch(waveformWorkspaceBrowser, /locator\('\.scene-project__sidecar-panel--(?:preview|compatibility)'\)|scene-project__sidecar-panel--(?:preview|compatibility) > summary/);
  assert.doesNotMatch(waveformWorkspaceBrowser, /getByRole\('button', \{ name: '检查类型兼容性' \}\)/);
  assert.doesNotMatch(waveformWorkspaceBrowser, /historyDock\.getByRole\('button', \{ name: \/撤销 套用 三设备错峰\/ \}\)\.click\(\)|historyDock\.getByRole\('button', \{ name: \/重做 套用 三设备错峰\/ \}\)\.click\(\)/);
  assert.doesNotMatch(waveformWorkspaceBrowser, /(firstTimelineMaterial|secondTimelineMaterial|postLayCandidate)\.locator\('\.scene-project__material-mini-card'\)\.click\(\)|secondAddedClip\.click\(\)|materialBatchActions\.getByRole\('button', \{ name: '预览' \}\)\.click\(\)|materialBatchActions\.getByRole\('button', \{ name: '移出' \}\)\.click\(\)|startButton\.click\(\)|stopButton\.click\(\)/);
  assert.doesNotMatch(waveformWorkspaceBrowser, /\.dragTo\(targetLaneCanvas/);
  assert.doesNotMatch(css, /\.scene-project__matrix/);
  assert.match(css, /max-width:\s*700px[\s\S]*\.scene-project__template-rail-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__template-rail-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /max-width:\s*700px[\s\S]*\.scene-project__template-chip\s*\{[^}]*min-height:\s*50px[^}]*grid-template-columns:\s*24px minmax\(0,\s*1fr\)[^}]*grid-template-areas:\s*"wave kicker"\s*"wave title"/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__template-chip\s*\{[^}]*min-height:\s*48px[^}]*grid-template-columns:\s*20px minmax\(0,\s*1fr\)[^}]*grid-template-areas:\s*"wave kicker"\s*"wave title"/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__template-wave\s*\{[^}]*min-height:\s*30px[^}]*gap:\s*1px/s);
  assert.doesNotMatch(css, /max-width:\s*(?:700|480)px[\s\S]*\.scene-project__template-chip\s*\{[^}]*grid-template-areas:\s*"kicker"\s*"title"\s*"wave"/s);
  assert.match(css, /\.scene-project__sync/);
  assert.match(css, /\.scene-project__sync-grid/);
  assert.match(css, /\.scene-project__sync-slots/);
  assert.match(css, /\.scene-project__sidecar-summary-values em\[data-tone='blocked'\]\s*\{[^}]*var\(--xn-amber\)/s);
  assert.match(css, /\.scene-project__fleet/);
  assert.match(css, /\.scene-project__sampling-policy/);
  assert.match(css, /\.scene-project__result-targets/);
  assert.match(sceneProject, /class="scene-project__fleet-strip" data-layout="compact-routing-rail"/);
  assert.match(sceneProject, /class="scene-project__lane-group-head" data-layout="compact-score-head"/);
  assert.match(css, /\.scene-project__fleet-strip\[data-layout='compact-routing-rail'\]\s*\{[^}]*grid-template-columns:\s*minmax\(42px,\s*auto\) minmax\(0,\s*1fr\)[^}]*padding:\s*2px 4px/s);
  assert.match(css, /\.scene-project__fleet-strip-list\s*\{[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(css, /\.scene-project__fleet-strip-profile > button:first-child:disabled,[\s\S]*\.scene-project__fleet-strip-profile > button:last-child:disabled\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\.scene-project__lane-group-head\[data-layout='compact-score-head'\]\s*\{[^}]*min-height:\s*32px[^}]*grid-template-columns:\s*minmax\(100px,\s*\.32fr\) auto minmax\(0,\s*1fr\)/s);
  assert.match(css, /\.scene-project__lane-group-status em\s*\{[^}]*display:\s*none/s);
  assert.match(waveformWorkspaceBrowser, /fleetStripLayout: fleetStrip\?\.getAttribute\('data-layout'\)/);
  assert.match(waveformWorkspaceBrowser, /firstLaneGroupHeadLayout: firstLaneGroupHead\?\.getAttribute\('data-layout'\)/);
  assert.match(waveformWorkspaceBrowser, /assert\.equal\(geometry\.fleetStripLayout,\s*'compact-routing-rail'/);
  assert.match(waveformWorkspaceBrowser, /assert\.equal\(geometry\.firstLaneGroupHeadLayout,\s*'compact-score-head'/);
  assert.match(css, /\.scene-project__fleet-strip-title strong\s*\{[^}]*font-size:\s*0[^}]*line-height:\s*1/s);
  assert.match(css, /\.scene-project__fleet-strip-title strong::after\s*\{[^}]*content:\s*attr\(data-short-label\)[^}]*font-size:\s*8px/s);
  assert.doesNotMatch(css, /max-width:\s*1500px[\s\S]*\.scene-project__fleet-strip-title strong\s*\{[^}]*font-size:\s*0/s);
  assert.match(css, /max-width:\s*1100px[\s\S]*\.scene-project__board-shell\[data-layout='canvas-dominant-stage'\]\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__source-adapters\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-shelf\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-shelf\s*\{[^}]*"summary"[\s\S]*"mini"/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-shelf\[data-expanded='true'\]\s*\{[^}]*"summary"[\s\S]*"mini"/s);
  assert.doesNotMatch(css, /max-width:\s*480px[\s\S]*\.scene-project__material-shelf\[data-expanded='true'\]\s*\{[^}]*tools/s);
  assert.doesNotMatch(css, /max-width:\s*480px[\s\S]*"summary sources"/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-shelf > header\s*\{[^}]*grid-area:\s*summary[^}]*border-bottom:\s*1px/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-mini-rail\s*\{[^}]*grid-area:\s*mini/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-batch-actions\s*\{[^}]*grid-column:\s*1 \/ -1/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__source-adapters\s*\{[^}]*grid-column:\s*1 \/ -1/s);
  assert.doesNotMatch(css, /max-width:\s*480px[\s\S]*\.scene-project__source-adapters\s*\{[^}]*grid-area:\s*sources/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-batch-actions\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__source-adapters button\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__material-shelf\s*\{\s*order:\s*1;\s*\}[\s\S]*\.scene-project__ruler\s*\{\s*order:\s*2;\s*\}[\s\S]*\.scene-project__lanes\s*\{\s*order:\s*3;\s*\}[\s\S]*\.scene-project__fleet-strip\s*\{\s*order:\s*4;\s*\}[\s\S]*\.scene-project__templates\s*\{\s*order:\s*5;\s*\}/s);
  assert.match(css, /max-width:\s*480px[\s\S]*\.scene-project__command-actions\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(0,\s*\.86fr\)/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*scene-project__lane-clip/);
  assert.doesNotMatch(css, /prefers-reduced-motion: reduce[\s\S]*scene-project__lane-preset-drawer/);
});

test('durable docs define XiaoNian as a professional tactile composition workbench, not a remote', () => {
  const durableDocs = [
    requirementsCharter,
    longTermPlan,
    roadmap,
    managedLedger,
    signalLoomDesign,
    signalLoomMaster,
    verificationMatrix,
  ].join('\n');
  for (const required of [
    '专业级体感编排工作台',
    '不是遥控器',
    '不是参数面板',
    '时间线画布',
    '波形形状',
    '节奏',
    '强弱',
    '拖到时间线',
    '拉长',
    '叠加',
    '对齐',
    '循环',
    '预演',
    '选中对象检查器',
    '透明工程模板',
    '专业参数',
    '同一数据模型',
  ]) {
    assert.match(durableDocs, new RegExp(required));
  }
  for (const blockedPrimary of [
    '遥控器式换波形',
    '列表播放作为主流程',
    '参数面板优先',
    '黑盒播放按钮',
    '新手模式/专业模式',
    '巨型图库',
    '工程数字框作为默认主操作',
  ]) {
    assert.match(durableDocs, new RegExp(blockedPrimary));
  }
  assert.match(verificationMatrix, /2026-08-12 professional tactile workbench doctrine/);
  assert.match(verificationMatrix, /2026-08-13 official positioning and evidence boundary/);
  assert.match(durableDocs, /官方声明[\s\S]*证据等级|official-statement[\s\S]*evidence boundary/);
  assert.doesNotMatch(durableDocs, /行业第一|全球第一|响应速度较主流竞品提升约40%|4分12秒|缺陷率低于行业基准|拿格莱美|拿奥斯卡|承担 100% 的工程实现任务/);
});

test('durable docs keep Codex workflow skills plugins and external validation evidence-bound', () => {
  const durableDocs = [
    projectAgents,
    requirementsCharter,
    roadmap,
    managedLedger,
    verificationMatrix,
  ].join('\n');
  for (const required of [
    'Codex',
    '主开发阵地',
    '外部验证节点',
    '只读',
    '单向',
    'commit hash',
    '测试报告',
    '日志',
    '技能',
    '插件',
    'MCP',
    '官方文档',
    '本机',
    '当前运行证据',
  ]) {
    assert.match(durableDocs, new RegExp(required));
  }
  assert.match(verificationMatrix, /2026-08-12 Codex workflow\/toolchain boundary/);
  assert.doesNotMatch(durableDocs, /承担 100% 的工程实现任务|Claude Code（外部验证节点）|全量部署|安装核心工作流框架 OMX|npx skills add Meta-Architect|默认已安装能力清单/);
});

test('third-party bridge subview preserves legacy fields while delegating every real-device action', () => {
  assert.match(link, /v-else-if="view === 'bridge'" class="xn-link-subview"/);
  assert.match(link, /<span>DEVICE BRIDGE<\/span><strong>第三方设备桥<\/strong>/);
  assert.match(link, /@click="view = 'overview'">返回联动<\/button>/);
  for (const field of ['品牌', '传输', '协议', '桥 ID', 'Endpoint', '允许远程桥']) assert.match(link, new RegExp(field));
  for (const option of ['DG-Lab', 'Yokonex', 'WebSocket', 'HTTP', 'Mock', 'ST Bridge', 'YCY API-bridge']) assert.match(link, new RegExp(option));
  assert.match(link, /placeholder="桥接 Token（可选，保存后不回显）"/);
  assert.match(link, /class="xn-config-save" disabled title="等待主客户端">探活<\/button>/);
  assert.match(link, /class="xn-config-save" disabled title="等待主客户端">保存<\/button>/);
  assert.match(link, /等待主客户端：第三方设备桥的真机探活、保存与连接均由主客户端提供。/);
  assert.doesNotMatch(link, /device-adapters|probeThirdPartyBridge|saveThirdPartyBridge|apiPost|fetchJson/);
});

test('workspace source adapters are intake-only while standalone compatibility remains guarded', () => {
  assert.match(workspaceView, /<component :is="currentSource\.component" embedded intake-only \/>/);
  assert.match(workspaceView, /<small>加入统一时间线<\/small>/);
  assert.doesNotMatch(workspaceView, /兼容工具/);
  assert.match(waveform, /<div v-if="!props\.intakeOnly" class="wave-compatibility">/);
  assert.match(dglabReplay, /<div v-if="!props\.intakeOnly" class="source-compatibility">/);
  assert.match(ycyReplay, /<div v-if="!props\.intakeOnly" class="source-compatibility">/);
  assert.match(ycyReplay, /<section v-if="!props\.intakeOnly" class="ycy-audio" aria-label="麦克风跟随">/);
  assert.match(ycyReplay, /粘贴 JSON 或选择文件，加入后交给统一时间线选择设备/);
  assert.match(dglabReplay, /预览已生成。加入后继续在统一时间线选择设备。/);
  assert.doesNotMatch(waveform, /<component :is="intakeOnly \? 'details' : 'div'" class="wave-compatibility"/);
  assert.doesNotMatch(dglabReplay, /<component :is="intakeOnly \? 'details' : 'div'" class="source-compatibility"/);
  assert.doesNotMatch(ycyReplay, /<component :is="intakeOnly \? 'details' : 'div'" class="source-compatibility"/);
  assert.doesNotMatch(waveform, /<summary v-if="intakeOnly"><span>兼容试用<\/span>/);
  assert.doesNotMatch(dglabReplay, /<summary v-if="intakeOnly"><span>兼容回放<\/span>/);
  assert.doesNotMatch(ycyReplay, /<summary v-if="intakeOnly"><span>兼容回放<\/span>/);
});

test('standalone YCY audio and replay subview exposes local preview, confirmation, import, and stop without owning transports', () => {
  assert.match(ycyReplay, /aria-label="YCY 音频与录制"/);
  assert.match(ycyReplay, /<span>AUDIO \/ RECORDING<\/span><strong>音频与录制波形<\/strong>/);
  assert.match(ycyReplay, /v-if="!props\.intakeOnly" class="source-compatibility"/);
  assert.match(ycyReplay, /aria-label="麦克风跟随"/);
  assert.match(ycyReplay, /先试听电平，再确认设备动作/);
  assert.match(ycyReplay, /试听麦克风/);
  assert.match(ycyReplay, /确认跟随/);
  assert.match(ycyReplay, /停止麦克风/);
  assert.match(ycyReplay, /\['A', 'B', 'C'\]/);
  assert.match(ycyReplay, /const audioDeviceId = ref/);
  assert.match(ycyReplay, /v-model="audioDeviceId"/);
  assert.match(ycyReplay, /const blocker = computed[\s\S]*?if \(!selectedDeviceId\.value\) return '请选择 YCY 设备'/);
  assert.match(ycyReplay, /const audioBlocker = computed[\s\S]*?if \(!audioDeviceId\.value\) return '请选择 YCY 设备'/);
  assert.match(ycyReplay, /aria-label="YCY 播放设备"/);
  assert.match(ycyReplay, /Boolean\(state\.ycyReplayPlayback\) \|\| state\.ycyAudioPreviewing/);
  assert.match(ycyReplay, /录制 JSON/);
  assert.match(ycyReplay, /选择文件/);
  assert.match(ycyReplay, /导入并预览/);
  assert.match(ycyReplay, /预览已生成。再次点击确认按钮才会播放到设备。/);
  assert.match(ycyReplay, /PREVIEW/);
  assert.match(ycyReplay, /CONFIRM/);
  assert.match(ycyReplay, /再次点击才会输出/);
  assert.match(ycyReplay, /停止回放/);
  assert.match(ycyReplay, /ycyPause/);
  assert.match(ycyReplay, /class="ycy-replay__pause"/);
  assert.match(ycyReplay, /role="status" aria-live="polite"/);
  assert.match(ycyReplay, /定时暂停中/);
  assert.match(ycyReplay, /真实连接、BLE 与设备发现仍由主客户端负责/);
  assert.match(runtime, /importYcyRecordingJson/);
  assert.match(runtime, /playYcyReplay/);
  assert.match(runtime, /stopYcyReplay/);
  assert.match(runtime, /startYcyAudioPreview/);
  assert.match(runtime, /startYcyAudioFollow/);
  assert.match(runtime, /stopYcyAudioFollow/);
  assert.match(css, /\.ycy-replay__pause/);
  assert.match(css, /\.ycy-replay__confirm\[data-confirm='true'\]/);
  assert.doesNotMatch(ycyReplay, /WebSocket|MQTT|Token|apiKey|clientId|targetId|localhost\.run|ngrok/);
});

test('standalone Pulse format adapter exposes engineering preview, confirm, and stop without owning transports', () => {
  assert.match(dglabReplay, /aria-label="波形文件导入"/);
  assert.match(dglabReplay, /<span>FILE INTAKE<\/span><strong>导入波形<\/strong>/);
  assert.match(dglabReplay, /选择波形文件/);
  assert.match(dglabReplay, /粘贴文件内容/);
  assert.match(dglabReplay, /class="dglab-replay__engineering"/);
  assert.doesNotMatch(dglabReplay, /Pulse 文件安全预览样例/);
  assert.match(dglabReplay, /accept="\.pulse,\.json/);
  assert.match(dglabReplay, /加入时间线/);
  assert.match(dglabReplay, /runtime\.importPulseWaveform/);
  assert.match(dglabReplay, /v-if="!props\.intakeOnly" class="source-compatibility"/);
  assert.match(dglabReplay, /预览已生成。再次点击确认按钮才会播放到设备。/);
  assert.match(dglabReplay, /请先加入波形文件/);
  assert.match(dglabReplay, /导入波形正在播放/);
  assert.match(dglabReplay, /导入波形已停止/);
  assert.match(dglabReplay, /PREVIEW/);
  assert.match(dglabReplay, /CONFIRM/);
  assert.match(dglabReplay, /再次点击才会输出/);
  assert.match(dglabReplay, /停止回放/);
  assert.match(dglabReplay, /role="status" aria-live="polite"/);
  assert.match(dglabReplay, /文件只提供波形/);
  assert.match(runtime, /previewDglabPulseJson/);
  assert.match(runtime, /playDglabPulseReplay/);
  assert.match(runtime, /stopDglabReplay/);
  assert.match(css, /\.dglab-replay/);
  assert.match(css, /\.dglab-replay__confirm\[data-confirm='true'\]/);
  assert.doesNotMatch(dglabReplay, /WebSocket|MQTT|BLE|Token|apiKey|clientId|targetId|localhost\.run|ngrok/);
});

test('the retired three-column console does not return', () => {
  assert.doesNotMatch(app, /workspace|devices-pane|studio-pane|topbar/);
  assert.doesNotMatch(css, /grid-template-columns:\s*minmax\(250px,\s*292px\).*minmax\(390px,\s*1fr\).*minmax\(300px,\s*358px\)/s);
});

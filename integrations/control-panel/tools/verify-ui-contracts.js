#!/usr/bin/env node

const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const setupPath = path.join(root, 'frontend/src/views/SetupAssistantView.vue')
const setupInstallPath = path.join(root, 'frontend/src/components/setup/SetupInstallCard.vue')
const provisionPath = path.join(root, 'frontend/src/views/ProvisionWizardView.vue')
const petPath = path.join(root, 'frontend/src/components/GlobalXiaoNianPet.vue')
const realtimeHudPath = path.join(root, 'frontend/src/components/RealtimeControlHud.vue')
const waveformPath = path.join(root, 'frontend/src/components/WaveformStudio.vue')
const tavernHudPath = path.join(root, '../sillytavern/ui/extension.js')
const setup = fs.readFileSync(setupPath, 'utf8')
const setupInstall = fs.readFileSync(setupInstallPath, 'utf8')
const provision = fs.readFileSync(provisionPath, 'utf8')
const pet = fs.readFileSync(petPath, 'utf8')
const realtimeHud = fs.readFileSync(realtimeHudPath, 'utf8')
const waveform = fs.readFileSync(waveformPath, 'utf8')
const tavernHud = fs.readFileSync(tavernHudPath, 'utf8')

const failures = []
function assertContract(condition, message) {
  if (!condition) failures.push(message)
}

function sliceBetween(source, startNeedle, endNeedle) {
  const start = source.indexOf(startNeedle)
  const end = source.indexOf(endNeedle, start + startNeedle.length)
  if (start < 0 || end < 0) return ''
  return source.slice(start, end)
}

function readNumberConstant(source, name) {
  const match = source.match(new RegExp(`const\\s+${name}\\s*=\\s*([\\d_]+)`))
  if (!match) throw new Error(`Missing constant ${name}`)
  return Number(match[1].replace(/_/g, ''))
}

function countOccurrences(source, needle) {
  if (!needle) return 0
  return source.split(needle).length - 1
}

function readWelcomeLegalLines(source) {
  const block = source.match(/const\s+WELCOME_LEGAL_LINES\s*=\s*\[([\s\S]*?)\]/)
  if (!block) throw new Error('Missing WELCOME_LEGAL_LINES')
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1])
}

function readWelcomePinyin(source) {
  const block = source.match(/const\s+WELCOME_LEGAL_PINYIN:[^{]+{([\s\S]*?)\n}/)
  if (!block) throw new Error('Missing WELCOME_LEGAL_PINYIN')
  const pinyin = new Map()
  for (const match of block[1].matchAll(/([\u4e00-\u9fff]):\s*'([^']+)'/g)) {
    pinyin.set(match[1], match[2])
  }
  return pinyin
}

function pinyinBaseMs(length) {
  if (length <= 2) return 8
  if (length === 3) return 11
  if (length === 4) return 15
  return 19
}

function pinyinSettleMs(length) {
  if (!length) return 0
  if (length <= 2) return 3
  if (length === 3) return 5
  if (length === 4) return 8
  return 10
}

function pinyinDurationMs(pinyin, glyph) {
  const letters = Array.from(pinyin)
  const length = letters.length
  const baseMs = pinyinBaseMs(length)
  const glyphCode = glyph.codePointAt(0) || 0
  let cursorMs = 0
  for (let idx = 0; idx < letters.length; idx += 1) {
    const letterCode = letters[idx].codePointAt(0) || 0
    const rhythm = ((glyphCode + letterCode + idx * 7) % 7) - 3
    const breathing = idx === length - 1 ? Math.min(13, length * 2) : 0
    cursorMs += Math.max(8, baseMs + rhythm + breathing)
  }
  return cursorMs + pinyinSettleMs(length)
}

function computeLegalRevealMs(source) {
  const lines = readWelcomeLegalLines(source)
  const pinyin = readWelcomePinyin(source)
  const headlineCount = readNumberConstant(source, 'WELCOME_LEGAL_HEADLINE_COUNT')
  const charAnimationMs = readNumberConstant(source, 'WELCOME_LEGAL_CHAR_ANIMATION_MS')
  const charGapMs = readNumberConstant(source, 'WELCOME_LEGAL_CHAR_GAP_MS')
  const linePauseMs = readNumberConstant(source, 'WELCOME_LEGAL_LINE_PAUSE_MS')
  const bodyCharMs = readNumberConstant(source, 'WELCOME_LEGAL_BODY_CHAR_MS')
  const titleSettleMs = readNumberConstant(source, 'WELCOME_LEGAL_TITLE_SETTLE_MS')
  const punctuationPauseMs = readNumberConstant(source, 'WELCOME_LEGAL_PUNCTUATION_PAUSE_MS')
  const minComposeMs = readNumberConstant(source, 'WELCOME_LEGAL_MIN_COMPOSE_MS')
  let cursorMs = 0
  let lastDoneMs = 0
  let minPinyinCharMs = Infinity
  let maxPinyinCharMs = 0
  lines.forEach((line, lineIdx) => {
    if (lineIdx < headlineCount) {
      return
    }
    if (lineIdx === headlineCount) cursorMs = Math.max(cursorMs, titleSettleMs)
    for (const glyph of Array.from(line)) {
      const value = pinyin.get(glyph) || ''
      const typedMs = value ? Math.max(minComposeMs, pinyinDurationMs(value, glyph)) + charAnimationMs + charGapMs : bodyCharMs
      if (value) {
        minPinyinCharMs = Math.min(minPinyinCharMs, typedMs)
        maxPinyinCharMs = Math.max(maxPinyinCharMs, typedMs)
      }
      lastDoneMs = cursorMs + typedMs
      cursorMs += typedMs + (/[，。；、：；,.]/.test(glyph) ? punctuationPauseMs : 0)
    }
    cursorMs += linePauseMs
  })
  return {
    lastDoneMs,
    revealMs: cursorMs + bodyCharMs,
    minPinyinCharMs,
    maxPinyinCharMs,
  }
}

const welcome = sliceBetween(
  setup,
  '<section\n      v-if="welcomeCoverOpen"',
  '<section\n      v-if="!welcomeCoverOpen"',
)
const flowCockpit = sliceBetween(
  setup,
  '<section\n      v-if="!welcomeCoverOpen"\n      ref="flowDashboardRef"',
  '<div v-if="!welcomeCoverOpen && (!setupHeroCompact || setupHeroLoading)"',
)
const focusedPaneCss = sliceBetween(
  setup,
  ".flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__pane,",
  ".flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__head,",
)
const focusedCommandListCss = sliceBetween(
  setup,
  ".flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__command-list {",
  ".flow-panel[data-panel='stack'][data-view='focus'] .command-row__action,",
)
const installerProgressLogic = sliceBetween(
  setup,
  'function stopSillyTavernProgressPolling()',
  'async function loadSillyTavernInstallStatus()',
)
const petTemplate = sliceBetween(pet, '<template>', '</template>')
const provisionMounted = sliceBetween(provision, 'onMounted(async () => {', 'onUnmounted(() => {')

assertContract(
  provision.includes('label="MQTT 目标设备"')
    && provision.includes('使用已验证绑定（推荐）')
    && provision.includes("device.connected ? '在线' : '离线'"),
  'MQTT 接入必须在现有向导中列出已验证绑定及兼容设备的在线/离线事实，不能把首次认领或人工改绑藏到诊断页。',
)
assertContract(
  provision.includes("if (session.stage !== 'completed') return ''")
    && provision.includes("session.apply?.lastResult?.mqttDevice?.id || session.device?.mqttDeviceId")
    && provision.includes('return device?.connected ? device : null'),
  '选择 MQTT 目标不得冒充连接成功；只有已完成会话且设备当前在线才能显示 MQTT 已连接。',
)
assertContract(
  provision.includes('/mqtt-target')
    && provision.includes('mqttDeviceId: mqttTargetRequestId.value')
    && countOccurrences(provision, 'mqttDeviceId: operationMqttTarget') >= 2,
  '人工目标必须保存到后端，并由保存、连接和复查三条请求共同携带；长请求应冻结发起时的目标，刷新后不能退回前端猜测。',
)
assertContract(
  provision.includes('const confirmedTarget = currentSession.value.device.mqttDeviceId || AUTO_MQTT_TARGET')
    && provision.includes('selectedMqttTarget.value = confirmedTarget')
    && countOccurrences(provision, "currentSession.value?.id === editingSessionId") >= 2,
  'MQTT 目标保存失败必须恢复最后一次后端确认值，迟到响应也不能把用户切回另一会话。',
)
assertContract(
  provision.includes("error?.code === 'PROVISION_MQTT_IDENTITY_AMBIGUOUS'")
    && provision.includes("error?.code === 'PROVISION_MQTT_IDENTITY_CONFIRMATION_REQUIRED'")
    && provision.includes('await refreshContext()')
    && provision.includes('无需重复写入 Wi-Fi'),
  '首次单设备确认和多设备身份歧义都必须刷新候选并支持原地选择后复查，不能自动认领、要求关闭其它设备或重跑配网。',
)
assertContract(
  provision.includes("wifiForm.password = ''")
    && provision.includes("ElMessage.success('MQTT 已连接')"),
  'MQTT 成功后必须清空前端 Wi-Fi 密码，并只在后端确认上线后报告连接成功。',
)
assertContract(
  !provision.includes('context.value?.ble?.knownDevices?.[0] || scannedDevices.value[0]')
    && provision.includes("const selectedBleDeviceKey = ref('')")
    && provision.includes('const sessionKey = currentSession.value ? bleDeviceKey(currentSession.value.device)')
    && provision.includes('return devices.length === 1 ? devices[0] : null'),
  '多 BLE 设备时顶部操作必须跟随当前会话或用户选择；只有唯一候选可以自动聚焦，不能默认拿列表第一台。',
)
assertContract(
  provision.includes("currentSession.stage === 'completed' && !mqttDevice")
    && provision.includes("mqttDevice.value ? 'MQTT 已上线' : 'MQTT 已断开'")
    && provision.includes('MQTT 连接已中断；请重新连接，或返回设备管理恢复 BLE。'),
  '已完成会话的 MQTT 事实失效后必须显示断开和恢复动作，不能继续展示陈旧成功状态。',
)
assertContract(
  provision.includes('const CONTEXT_REFRESH_INTERVAL_MS = 2_000')
    && provision.includes('if (contextRefreshRequest) return contextRefreshRequest')
    && provision.includes('void refreshContext({ silent: true })')
    && provision.includes('if (document.hidden || provisionActionInProgress()) return')
    && provision.includes("document.addEventListener('visibilitychange', handleVisibilityChange)")
    && provision.includes("document.removeEventListener('visibilitychange', handleVisibilityChange)")
    && provisionMounted.indexOf("document.addEventListener('visibilitychange', handleVisibilityChange)")
      < provisionMounted.indexOf('await refreshContext()'),
  'MQTT 当前状态必须静默复查、请求去重并在后台或操作期间暂停，不能长期显示陈旧成功或放大请求。',
)
assertContract(
  provision.includes(':disabled="provisionActionInProgress()"')
    && provision.includes('const operationSessionId = currentSession.value.id')
    && provision.includes('result?.mqtt?.observed && stillViewingOperation'),
  '首配和复查运行中必须锁定会话切换，并将异步结果绑定到发起会话，不能把 A 的结果显示到 B。',
)
assertContract(
  provision.includes('const knownByKey = new Map<string, ProvisionDevice>()')
    && provision.includes('? { ...item, ...live }')
    && provision.includes(': { ...item, connected: false, mqttConnected: false }'),
  '实时 BLE 事实必须覆盖旧扫描记录；实时列表已无该设备时不得继续显示陈旧连接。',
)

assertContract(welcome.includes('XIAONIAN ATELIER'), '欢迎页需要保留更像品牌入口的 XIAONIAN ATELIER。')
assertContract(!setup.includes('welcome-cover--canonical') && !setup.includes('Canonical welcome layout') && !setup.includes('Visual rollback'), '欢迎页右侧必须锁定在首次改版前的基线，不能重新叠加 canonical/Hermes 回退覆盖。')
assertContract(welcome.includes('让剧情有体温') && welcome.includes('让设备懂分寸'), '欢迎页标题需要保留“体温 / 分寸”的核心表达。')
assertContract(welcome.includes('沉浸不是失控') && welcome.includes('可停止、可收回、可掌控'), '欢迎页解释文案需要回到沉浸与边界，不应暴露底层技术链路。')
assertContract(welcome.includes('<dt>窗口</dt>'), '右侧状态表应使用“窗口”，不要使用工程术语“视口”。')
assertContract(!/(视口|台在线|控制台弹窗|先让小念理解剧情|真机|提示词|高速上报|屏幕和传感器收进|安全链路)/.test(welcome), '欢迎页首屏不应出现工程腔、重复旧标题、技术链路或“真机”等旧口径。')
assertContract(welcome.includes('成年自愿，合法合规；边界先行，急停常在。'), '安全小卡需要保留正式、短句化的安全边界。')
assertContract(welcome.includes('class="welcome-cover__legal-meta"'), '逐字阅读确认应作为顶部淡标，不应重新变成大标题。')
assertContract(welcome.includes('class="welcome-cover__legal-read-note"'), '逐字阅读确认应在法律纸面页眉右侧，不应挤进主标题行。')
assertContract(setup.includes('请逐字阅读确认') && setup.includes('设备使用安全与责任声明'), '法律弹窗标题需要保留敬语式阅读要求和正式责任声明题名。')
assertContract(welcome.includes('class="welcome-cover__legal-backdrop"'), '法律声明必须使用独立背景层，不能继续直接浮在欢迎页内容上。')
assertContract(welcome.includes(':key="welcomeLegalSessionKey"') && setup.includes('welcomeLegalSessionKey.value += 1'), '每次打开法律声明都必须重建动画节点，避免 SPA/HMR 沿用已完成动画。')
assertContract(welcome.includes(':data-line="idx < WELCOME_LEGAL_HEADLINE_COUNT ? line.text : undefined"'), '只有静态标题可保留 data-line，正文不能再用隐藏占位撑版。')
assertContract(welcome.includes("'welcome-cover__legal-line--body': idx >= WELCOME_LEGAL_HEADLINE_COUNT"), '免责声明正文必须有独立 body 行类，不能继续套标题逐字布局。')
assertContract(welcome.includes('class="welcome-cover__legal-title-text"') && welcome.includes('v-if="idx < WELCOME_LEGAL_HEADLINE_COUNT"'), '免责声明标题必须静态渲染，不能再逐字打字。')
assertContract(welcome.includes('v-else class="welcome-cover__legal-text"') && welcome.includes('class="welcome-cover__legal-char"'), '免责声明正文必须逐字渲染，不能退回整行淡入。')
assertContract(!setup.includes('welcome-cover__legal-plain'), '免责声明正文不能退回整行淡入 plain block；正文必须逐字阅读。')
assertContract(setup.includes('.welcome-cover__legal-layer .welcome-cover__legal-lines > p::before,') && setup.includes('content: none !important;'), '免责声明正文必须关闭旧的 ::before 隐藏占位，避免正文被挤压。')
assertContract(setup.includes('inline-size: min(100%, 680px) !important;'), '免责声明正文需要保持居中的正式版心。')
assertContract(setup.includes('.welcome-cover__legal-layer .welcome-cover__legal-title-text') && setup.includes('animation: none !important;'), '免责声明主标题必须静态居中，不能带打字动画。')
assertContract(setup.includes('.welcome-cover__legal-lines > .welcome-cover__legal-line--headline {\n  text-align: center !important;'), '免责声明标题容器必须最终锁定居中。')
assertContract(setup.includes('.welcome-cover__legal-line--body .welcome-cover__legal-text') && setup.includes('position: static !important;'), '免责声明正文逐字容器必须使用正常文流，不能绝对定位压缩。')
assertContract(welcome.includes('v-if="welcomeLegalCharVisible(char)"'), '免责声明正文未轮到的字符不能提前挂载，否则会再次压缩在开头。')
assertContract(welcome.includes("'welcome-cover__legal-char--composing': welcomeLegalCharComposing(char)") && welcome.includes("'welcome-cover__legal-char--committed': welcomeLegalCharCommitted(char)"), '免责声明正文必须区分正在输入和已提交字符。')
assertContract(setup.includes('const welcomeLegalStartedAt = ref(Date.now())') && setup.includes('const welcomeLegalElapsedMs = computed'), '免责声明逐字阅读必须有独立的打开起点，不能沿用旧时间。')
assertContract(setup.includes('const WELCOME_LEGAL_CLOCK_MS = 16') && setup.includes('readGateClock.value = Date.now() }, WELCOME_LEGAL_CLOCK_MS'), '免责声明逐字阅读时钟需要跟随屏幕刷新，不能出现跳帧。')
assertContract(setup.includes('function welcomeLegalVisiblePinyin') && welcome.includes('welcomeLegalVisiblePinyin(char)'), '免责声明拼音候选必须随当前字逐步上屏。')
assertContract(setup.includes('const WELCOME_LEGAL_MIN_COMPOSE_MS = 40') && setup.includes('Math.max(WELCOME_LEGAL_MIN_COMPOSE_MS, pinyinTiming.totalMs)'), '每个拼音组合态必须至少跨过一个刷新周期，否则候选框会看不见。')
assertContract(setup.includes('.welcome-cover__legal-line--body .welcome-cover__legal-char {\n  display: inline !important;') && setup.includes('width: auto !important;'), '已提交正文字符必须回到正常文流，不能继续 0 宽挤压。')
assertContract(setup.includes('.welcome-cover__legal-line--body .welcome-cover__legal-char--composing') && setup.includes('width: 0 !important;'), '只有当前输入中的字符可以是 0 宽光标位。')
assertContract(setup.includes('text-indent: -2.35em !important;'), '免责声明正文应使用正式编号悬挂缩进，但必须建立在全宽版心上。')
assertContract(setup.includes('min-height: 2.05em !important;') && setup.includes('min-height: 4.36em !important;'), '免责声明正文需要预留完成态行高，输入时不能推动纸面与确认按钮跳动。')
assertContract(setup.includes('padding: clamp(4px, .6svh, 7px) clamp(20px, 3.2vw, 34px) 0 !important;'), '法律正文版心必须有独立左右留白，不能贴纸面边缘。')
assertContract(setup.includes('.welcome-cover__legal-line--body .welcome-cover__legal-glyph {\n  display: inline-block !important;\n  width: auto !important;\n  min-width: .78em !important;') && setup.includes('text-indent: 0 !important;'), '字符不得继承段落的负缩进并变成 0 宽黑块。')
assertContract(setup.includes('#fffefb !important;') && setup.includes('backdrop-filter: blur(26px) saturate(1.3) brightness(1.06) !important;'), '法律正文必须使用独立微暖白纸，同时保留外层半透明玻璃承载质感。')
assertContract(setup.includes('border-radius: 2px !important;') && setup.includes('border-top: 3px solid #27231f !important;'), '法律正文纸面需要保持正式文件的克制边界，不能做成圆润气泡卡片。')
assertContract(setup.includes('0 7px 18px rgba(21, 17, 13, .11)') && !setup.includes('0 18px 42px rgba(21, 17, 13, .18) !important;'), '法律纸面必须贴合玻璃承载层，不能恢复成悬浮感过强的嵌套卡片。')
assertContract(setup.includes("grid-template-rows: minmax(0, 1fr) auto !important;") && setup.includes('.setup-page--welcome > .setup-footer-tag'), '欢迎主卡必须占据可用高度，版本栏只能贴底低调承接。')
assertContract(setup.includes('transform: translateY(clamp(-10px, -1svh, -6px));') && setup.includes('min-height: clamp(54px, 7.6svh, 70px) !important;'), '桌面欢迎页需要保持轻微上移的光学中心，并压低步骤带的视觉优先级。')
assertContract(setup.includes('height: 100% !important;') && setup.includes('max-height: 100% !important;'), '欢迎页必须跟随可用容器高度，不能再用固定视口减值造成缩放断层。')
assertContract(setup.includes('padding: 8px 8px 0 !important;'), '小窗口欢迎页必须覆盖通用页面的 120px 底栏预留，避免圈章和步骤区被压缩重叠。')
assertContract(setup.includes('.setup-page--welcome .welcome-cover__ribbon {\n    flex: 0 0 auto !important;\n    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;\n    overflow-x: hidden !important;'), '手机欢迎页必须让四个步骤同屏完整出现，不能把最后一项藏进横向滚动。')
assertContract(setup.includes('@media (max-width: 640px)') && setup.includes('height: clamp(58px, 10svh, 70px) !important;'), '窄屏欢迎页应通过连续 clamp 比例收紧，不能再以 620px 高度断点突然换档。')
assertContract(!setup.includes('@media (max-width: 520px) and (max-height: 620px)'), '欢迎页不应保留会在 620/621px 之间突变的旧高度断点。')
assertContract(setup.includes('top: .88em !important;'), '拼音候选框必须紧贴当前输入位置，不能与正文脱节。')
assertContract(setup.includes('padding-bottom: clamp(38px, 6svh, 46px) !important;'), '最后一条安全声明必须为拼音候选框预留纸面空间，不能沉到确认按钮下方。')
assertContract(setup.includes('@media (min-width: 481px) and (max-width: 760px)') && setup.includes('grid-template-columns: minmax(0, 1fr) minmax(138px, .68fr) !important;'), '中等窗口必须共用一套稳定双栏，避免 520/521px 之间突然换位。')
assertContract(setup.includes('--legal-grid-x: 24px;') && setup.includes('calc(var(--legal-grid-x) * 4)') && setup.includes('calc(var(--legal-grid-y) * 4)'), '免责声明玻璃外壳需要保留与欢迎主卡呼应的大小双层网格。')
assertContract(setup.includes('radial-gradient(ellipse 72% 76% at 50% 54%'), '免责声明网格需要在正式纸面中心柔和渐隐，不能成为喧宾夺主的工程背景。')
assertContract(setup.includes('color: #fff9ef !important;'), '法律确认按钮在深色主题下也必须保持清晰对比。')
assertContract(setup.includes('.welcome-cover__legal-read-note {\n  position: absolute;'), '逐字阅读淡标不能回到正文文流，否则会把免责声明主标题挤偏。')
assertContract(setup.includes('.setup-page--welcome .welcome-cover__legal-close {\n  position: absolute !important;') && setup.includes('left: auto !important;'), '免责声明关闭按钮必须固定在玻璃外壳右上角，不能被通用子元素规则挤回正文流。')
assertContract(setup.includes('.setup-page--welcome .welcome-cover__legal-meta {\n    justify-content: space-between !important;'), '窄屏法律页眉必须让英文标识与阅读提示各守一侧，不能发生文字交叠。')
assertContract(setup.includes('let summaryRequest: Promise<any> | null = null') && setup.includes('if (summaryRequest === request) summaryRequest = null'), '同一页面并发刷新必须共享 onboarding 请求，不能放大酒馆与网关探测。')
assertContract(
  setup.includes("const aiConfigNeedsSync = computed(() => aiConfig.value?.syncRequired === true)")
    && setup.includes("const aiConfigLocalOnly = computed(() => aiConfig.value?.source === 'local'")
    && setup.includes("aiConfigNeedsSync.value ? '待同步'")
    && setup.includes("'本机可用'")
    && setup.includes('if (aiConfigNeedsSync.value) return false'),
  '控制端与酒馆模型未同源时必须显示待同步；酒馆离线时只能显示本机可用，不能冒充两端已同步。',
)
assertContract(
  setup.includes("aiConfig.value?.source !== 'sillytavern-pending-local'")
    && setup.includes("aiForm.apiKey = ''")
    && setup.includes(':placeholder="aiKeyPlaceholder"'),
  '只有同一服务的本地密钥可以留空沿用；切换模型服务必须清空密钥并明确要求重填。',
)
assertContract(
  setup.includes('剧情模型已同步到控制端与酒馆。')
    && !setup.includes('与酒馆配置相互独立。'),
  '模型保存反馈和旧版说明必须使用同源语义，不能继续宣称两套配置彼此独立。',
)
assertContract(setup.includes("document.addEventListener('visibilitychange', handlePageVisibilityChange)") && setup.includes("document.removeEventListener('visibilitychange', handlePageVisibilityChange)"), '设备接入页必须监听可见性并在卸载时清理，后台页面不能持续轮询。')
assertContract(setup.includes('function stopPagePolling()') && setup.includes('if (!pageIsVisible()) {\n    stopPagePolling()'), '页面隐藏时必须停止汇总与传感器兜底轮询。')
assertContract(setup.includes('let basePlaysLoaded = false') && setup.includes('if (basePlaysLoaded && !force) return'), '静态玩法目录加载成功后不应每五秒重复请求。')
assertContract(
  !setup.includes('/api/install/install-plugin')
    && !setupInstall.includes('/api/install/install-plugin'),
  '设备接入页与隐藏旧安装卡都不能再调用只支持已有酒馆的旧安装接口。',
)
for (const source of [setup, setupInstall]) {
  assertContract(
    source.includes('/api/install/sillytavern/provision')
      && source.includes("'managed'")
      && source.includes("'offline'"),
    '每个酒馆安装入口都必须接入统一 provision，并保留在线与离线两条明确路径。',
  )
}
assertContract(
  setup.includes('/api/install/sillytavern/progress')
    && setup.includes('sillyTavernInstallProgress.value.active')
    && setup.includes('不会静默切换来源'),
  '顶部酒馆接入必须显示真实安装阶段，并在离线包缺失时明确失败而不是静默联网。',
)
assertContract(
  setup.includes('let sillyTavernProgressGeneration = 0')
    && setup.includes('let sillyTavernInstallStatusGeneration = 0')
    && setup.includes('let sillyTavernProgressRequest:')
    && installerProgressLogic.includes('new AbortController()')
    && installerProgressLogic.includes('sillyTavernProgressRequest?.generation === generation')
    && installerProgressLogic.includes('generation !== sillyTavernProgressGeneration')
    && installerProgressLogic.includes('sillyTavernProgressRequest?.controller.abort()')
    && installerProgressLogic.includes('applySillyTavernProgressSnapshot(progress')
    && setup.includes('sillyTavernProgressIsStale(progress, options)')
    && setup.includes("progress.taskId === current.taskId")
    && installerProgressLogic.includes('window.setTimeout(')
    && !installerProgressLogic.includes('window.setInterval('),
  '酒馆安装进度必须单飞轮询，并以中止信号和代次同时拒绝旧响应回写。',
)
assertContract(
  setup.includes('const generation = ++sillyTavernInstallStatusGeneration')
    && setup.includes('generation !== sillyTavernInstallStatusGeneration')
    && setup.includes('sillyTavernInstallStatusRequest !== request')
    && setup.includes('sillyTavernInstallStatusRequest?.controller.abort()')
    && setup.includes("busy.value = 'install-plugin'\n  sillyTavernInstallStatusGeneration += 1"),
  '酒馆状态探测也必须在新安装开始时失效，旧终态不能停止新任务轮询。',
)
assertContract(
  setup.includes('function disposeSillyTavernInstallLifecycle()')
    && setup.includes('sillyTavernProvisionRequest?.controller.abort()')
    && setup.includes('disposeSillyTavernInstallLifecycle()')
    && setup.includes('lifecycleGeneration !== sillyTavernInstallLifecycleGeneration')
    && setup.includes('signal: controller.signal'),
  '页面卸载必须同时中止安装进度、状态探测与长 POST，延迟响应不得重新写入或启动轮询。',
)
assertContract(
  setup.includes('function reconcileSillyTavernProgress')
    && setup.includes('percent: Math.max(current.percent, progress.percent)')
    && setup.includes('sillyTavernProgressIsTerminal(current) && progress.active')
    && setup.includes('!sillyTavernActivityCheckResolved(current, progress)')
    && setup.includes("current.code === 'INSTALL_ACTIVITY_UNCERTAIN'")
    && setup.includes('return sillyTavernProgressIsRecovery(progress) ? 2000 : 500'),
  '同一安装任务必须保持阶段与百分比单调，终态不可复活，超时恢复态必须锁定并降频轮询。',
)
assertContract(
  setup.includes('let sillyTavernProgressAuthoritySequence = 0')
    && setup.includes('let sillyTavernProgressAppliedAuthority = 0')
    && setup.includes('function commitSillyTavernProgressAuthority')
    && setup.includes('authority < sillyTavernProgressAppliedAuthority')
    && installerProgressLogic.includes('allowTaskSwitch: true,\n        authority,'),
  '酒馆安装的 GET 与 POST 必须共享权威序号，旧响应不得覆盖较新任务，权威 GET 可承接连续任务。',
)
assertContract(
  installerProgressLogic.includes("progress.phase === 'complete'")
    && installerProgressLogic.includes("progress.phase === 'failed'")
    && setup.includes('status?.acquisition?.managed?.progress'),
  '酒馆安装最终成功或失败必须能从后端保留快照恢复，不能刷新后直接回到空闲。',
)
assertContract(
  setup.includes('openSillyTavernOfficialGuide')
    && setup.includes('copySillyTavernInstallCommand')
    && setup.includes('重新部署')
    && setup.includes('flow-panel__bridge-primary'),
  '酒馆接入应保留一个动态主操作，并把重新部署、官方说明和命令行作为同层低优先入口。',
)
assertContract(
  flowCockpit.includes('class="flow-panel__dock"')
    && flowCockpit.includes('v-for="panel in openFlowPanels"')
    && flowCockpit.includes('@click="focusFlowPanel(panel)"')
    && flowCockpit.includes(':data-slot="panel"')
    && flowCockpit.includes(':data-detail="activeFlowPanel ? \'true\' : \'false\'"')
    && !setup.includes('flow-panel__switcher')
    && setup.includes("activeFlowPanel = ref<FlowPanel | null>(null)"),
  '主页顶部跟随面板必须保留六项同槽位子模块，并由子模块另行打开完整调整层。',
)
for (const panel of ['device', 'bridge', 'output', 'sensor', 'safety', 'commands']) {
  assertContract(
    flowCockpit.includes(`v-if="activeFlowPanel === '${panel}'"`) && setup.includes(`${panel}: '`),
    `主页顶部跟随面板缺少 ${panel} 完整详情或切换标签。`,
  )
}
assertContract(
  flowCockpit.includes('data-view="focus"')
    && flowCockpit.includes(':data-open-count="openFlowPanels.length"')
    && !flowCockpit.includes(':data-compact='),
  '主页顶部跟随面板必须使用单详情聚焦结构，不能恢复紧凑裁切模式。',
)
assertContract(
  focusedPaneCss.includes('max-height: none !important;')
    && focusedPaneCss.includes('overflow: visible !important;')
    && !/overflow(?:-y)?:\s*(?:auto|scroll)/.test(focusedPaneCss)
    && focusedCommandListCss.includes('display: flex !important;')
    && focusedCommandListCss.includes('max-height: none !important;')
    && focusedCommandListCss.includes('overflow: visible !important;')
    && !/overflow(?:-y)?:\s*(?:auto|scroll)/.test(focusedCommandListCss),
  '主页顶部跟随详情与指令轨迹必须自然展开，不能使用内嵌滚动或固定高度隐藏功能。',
)
assertContract(
  setup.includes(".flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__bridge-hint,")
    && setup.includes(".flow-panel[data-panel='stack'][data-view='focus'] .ceiling-drop__col--nums {")
    && setup.includes(".flow-panel[data-panel='stack'][data-view='focus'] .sensor-rail__scale-body--panel {")
    && setup.includes('display: grid !important;\n  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;'),
  '接入说明、安全数值和感应梯度必须保持可见，不能因多开状态被隐藏。',
)
assertContract(
  flowCockpit.includes(':style="flowPanelPositionStyle"')
    && setup.includes('const flowPanelStickyTop = ref(104)')
    && setup.includes('flowDashboardResizeObserver = new ResizeObserver(syncFlowPanelStickyTop)')
    && setup.includes('top: var(--flow-panel-sticky-top, 104px) !important;'),
  '主页详情吸附位置必须跟随顶部总控实际高度，不能用固定偏移造成遮挡。',
)
assertContract(
  countOccurrences(setup, 'minmax(150px, .86fr) repeat(2, minmax(180px, .9fr)) minmax(92px, .44fr) minmax(118px, auto)') >= 2
    && countOccurrences(setup, 'minmax(82px, 1.18fr) repeat(2, minmax(69px, .95fr)) minmax(48px, .66fr) minmax(52px, .72fr)') >= 2
    && setup.includes(".flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock {")
    && setup.includes('grid-template-columns: minmax(82px, 1.18fr) repeat(2, minmax(69px, .95fr)) minmax(48px, .66fr) minmax(52px, .72fr);\n    grid-template-rows: 56px;')
    && setup.includes('.flow-dashboard__now {\n    grid-column: 1;\n    grid-row: 1;')
    && setup.includes('.flow-dashboard__actions {\n    grid-column: 5;\n    grid-row: 1;')
    && setup.includes(".flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item {\n    height: 56px;")
    && setup.includes(".flow-panel[data-panel='stack'][data-view='focus'] .flow-panel__dock-item[data-slot='bridge'],")
    && setup.includes('width: 100%;\n    height: calc(50% - 1px);')
    && setup.includes('width: 100% !important;\n    max-width: 100% !important;\n    margin-inline: 0 !important;')
    && setup.includes('overflow-x: hidden !important;\n    overflow-y: hidden !important;'),
  '手机父子总控必须使用相同五列与 56px 高度，接入/指令各占动作列一半，不能缩窄、错位或横向滚动。',
)

const timing = computeLegalRevealMs(setup)
assertContract(timing.lastDoneMs <= 8000, `免责声明最后一字必须在 8 秒内出现，当前 ${timing.lastDoneMs}ms。`)
assertContract(timing.revealMs <= 8100, `免责声明阅读门禁动画不应明显超过 8 秒，当前 ${timing.revealMs}ms。`)
assertContract(
  timing.minPinyinCharMs <= 45 && timing.maxPinyinCharMs >= 90,
  `拼音长短节奏差需要可感知，当前 ${timing.minPinyinCharMs}-${timing.maxPinyinCharMs}ms。`,
)

assertContract(petTemplate.includes('class="xn-command-rail"'), '小念浮窗必须保留顶部高优先主控。')
for (const label of ['STOP', 'SENSE', 'AUTO', 'VIEW']) {
  assertContract(petTemplate.includes(`>${label}</span>`), `小念顶部主控缺少 ${label}。`)
}
assertContract((petTemplate.match(/@click="stopAll"/g) || []).length === 1, '设备暂停只能保留在顶部 STOP，不应在聊天区重复。')
assertContract(!petTemplate.includes('class="xn-shortcuts"'), '聊天区不应恢复重复快捷入口。')
assertContract(
  petTemplate.includes('class="xn-subview-entry"')
    && petTemplate.includes('VOICE SETUP')
    && petTemplate.includes('VIEW SETUP'),
  '语音和屏幕设置必须有明确可见入口，不能藏进无提示的内嵌滚动。',
)
assertContract(petTemplate.includes('仅看一帧') && petTemplate.includes('持续观察'), '屏幕理解必须保留单次/持续双模式授权。')
assertContract(
  realtimeHud.includes('class="cp-realtime-control-hud__live-grid"')
    && realtimeHud.includes('sensorMetricItems')
    && realtimeHud.includes('outputMetricItems'),
  '顶部跟随 HUD 必须用感应/输出双轨承接实时状态。',
)
assertContract(
  setup.includes('const value = Number(r.displayValue ?? r.value)')
    && setup.includes('sensorRenderFrame = window.requestAnimationFrame(flushSensorRenderFrame)')
    && setup.includes('function cancelSensorRenderFrame()')
    && setup.includes('cancelSensorRenderFrame()\n  sensorStreamDeviceId =')
    && setup.includes('`${pct.toFixed(2)}%`')
    && (setup.match(/transition:\s*transform 40ms linear/g) || []).length >= 2,
  '感应流必须保留细微真机读数、逐帧合并双通道更新，并让数字与电池在下一拍前完成追随。',
)
assertContract(
  !realtimeHud.includes('cp-realtime-control-hud__metric-card')
    && !realtimeHud.includes('cp-realtime-control-hud__metric-grid'),
  '顶部跟随 HUD 不能退回“一个读数一张卡”的旧布局。',
)
assertContract(
  realtimeHud.includes('aria-label="设备运行信息"')
    && realtimeHud.includes('<em>电量</em>')
    && realtimeHud.includes('<em>采样</em>')
    && realtimeHud.includes('<em>链路</em>'),
  '电量、采样和链路必须收进低存在感运行信息带。',
)
assertContract(
  realtimeHud.includes('<details class="cp-realtime-control-hud__advanced">')
    && realtimeHud.includes('<span>调整层</span>')
    && realtimeHud.includes('class="cp-realtime-control-hud__advanced-body"')
    && realtimeHud.includes("type AdvancedPanelKey = 'connection' | 'safety' | 'test' | 'logs'")
    && realtimeHud.includes('class="cp-realtime-control-hud__tabs"')
    && realtimeHud.includes('height: min(188px, 32vh);')
    && realtimeHud.includes('height: min(180px, 30vh);'),
  '桥接会话、安全上限、测试与日志必须收进低频调整层，不能默认撑满跟随面板。',
)
assertContract(
  (realtimeHud.match(/class="cp-realtime-control-hud__card/g) || []).length === 1
    && realtimeHud.includes('class="cp-realtime-control-hud__identity"'),
  '顶部跟随 HUD 只能保留一层实时状态卡，调整层不得恢复纵向多卡堆叠。',
)
assertContract(
  pet.includes("const DISPLAY_KEY = 'st_iot_xiaonian_pet_display'")
    && tavernHud.includes("const HUD_DISPLAY_KEY = 'st_iot_hud_display_preferences'")
    && !pet.includes('st_iot_hud_display_preferences')
    && !tavernHud.includes('st_iot_xiaonian_pet_display')
    && tavernHud.includes('function renderHudDisplayControls(')
    && tavernHud.includes('data-slot="display-controls"')
    && tavernHud.includes("action === 'set-hud-dock'")
    && tavernHud.includes("data-setting=\"hud-opacity\"")
    && tavernHud.includes("input?.getAttribute('data-setting') === 'hud-opacity'")
    && tavernHud.includes("action === 'reset-hud-display'")
    && !tavernHud.includes('set-hud-density'),
  '控制终端小念与酒馆内置 HUD 必须各自保存显示偏好，不能串设置。',
)
assertContract(
  /<WaveformStudio[\s\S]*?v-if="waveformStudioOpen"[\s\S]*?v-else-if="bridgeConfigOpen"[\s\S]*?<template v-else>/.test(petTemplate),
  '波形工作区和第三方桥必须替换联动页内容，不能向浮窗下方继续堆叠大模块。',
)
assertContract(
  pet.includes('.xn-status-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }')
    && pet.includes('class="xn-link-subview"')
    && pet.includes(".xn-display-tuning {\n  position: absolute;")
    && !/\.xn-tab(?:--voice|--sense|--link)?\s*\{[^}]*overflow\s*:\s*(?:auto|scroll)/.test(pet),
  '小念四项状态必须保持同排，语音、屏幕和联动页不得用内部滚动隐藏功能。',
)
assertContract(
  pet.includes("defineAsyncComponent(() => import('./WaveformStudio.vue'))"),
  '波形工作区必须保持按需加载，不能拖慢小念浮窗首开。',
)
assertContract(
  waveform.includes('<svg class="wave-chart"')
    && waveform.includes('class="wave-chart__area"')
    && waveform.includes('class="wave-chart__line"'),
  '波形工作区必须保留非空 SVG 曲线和面积预览。',
)
assertContract(
  waveform.includes('accept=".pulse,text/plain"')
    && waveform.includes("'/api/waveforms/import-pulse'"),
  '波形工作区必须保留 DG-Lab .pulse 文件导入。',
)
assertContract(
  waveform.includes("'/api/waveforms/preview'")
    && waveform.includes("'/api/waveforms/preview/execute'")
    && waveform.includes("confirm: 'RUN_LOW_INTENSITY_WAVEFORM'")
    && waveform.includes(':data-confirm="previewToken ? \'true\' : \'false\'"'),
  '低强度波形试用必须保留准备、再次确认和一次性令牌状态。',
)
assertContract(
  waveform.includes('max="15"')
    && waveform.includes('v-for="duration in [1000, 2000, 3000]"')
    && waveform.includes('max-height: clamp(64px, 10svh, 86px);')
    && waveform.includes('height: clamp(58px, 8svh, 92px);'),
  '波形试用必须保持 15% / 3 秒硬上限，并限制列表高度避免撑大浮窗。',
)

if (failures.length > 0) {
  console.error('UI contract check failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

console.log(`UI contract check passed: legal last glyph ${timing.lastDoneMs}ms, reveal ${timing.revealMs}ms, pinyin range ${timing.minPinyinCharMs}-${timing.maxPinyinCharMs}ms.`)

<template>
  <article class="console-card console-card--install">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">PLUGIN INSTALL</div>
        <h2>安装酒馆插件</h2>
      </div>
      <el-tag :type="installTone" effect="plain" round>
        {{ installStatusLabel }}
      </el-tag>
    </div>
    <p class="install-lead">{{ installLead }}</p>

    <div class="install-route" aria-label="本机安装路线">
      <span class="install-route__pill">
        <strong>{{ platformLabel }}</strong>
        <em>{{ platformHint }}</em>
      </span>
      <span class="install-route__pill">
        <strong>酒馆端口 {{ preferredTavernPort }}</strong>
        <em>{{ portRouteHint }}</em>
      </span>
      <span class="install-route__pill install-route__pill--desktop">
        <strong>桌面端路线</strong>
        <em>{{ desktopPackageHint }}</em>
      </span>
    </div>

    <ol class="install-flow" aria-label="酒馆接入步骤">
      <li v-for="step in installSteps" :key="step.title" :data-state="step.state">
        <span class="install-flow__dot" aria-hidden="true">
          <el-icon v-if="step.state === 'done'" :size="11"><Check /></el-icon>
        </span>
        <span class="install-flow__copy">
          <strong>{{ step.title }}</strong>
          <em>{{ step.desc }}</em>
        </span>
      </li>
    </ol>

    <div class="install-terminal" :data-state="installStage" aria-label="酒馆部署日志">
      <div class="install-terminal__bar">
        <span>ST IoT Bridge 安装器</span>
        <span class="install-terminal__actions">
          <el-button link size="small" @click="replayInstallLog">重播</el-button>
          <el-button link size="small" @click="copyInstallLog">复制日志</el-button>
        </span>
      </div>
      <div :key="logReplaySeed" class="install-terminal__body">
        <p
          v-for="(line, index) in installLogLines"
          :key="`${index}-${line.text}`"
          :data-kind="line.kind"
          :style="`--line-index: ${index}`"
        >
          <span>{{ line.prefix }}</span>{{ line.text }}
        </p>
      </div>
    </div>

    <div class="install-quick">
      <el-button
        type="primary"
        :loading="busy === primaryBusy"
        :disabled="primaryActionDisabled"
        @click="runPrimaryAction"
      >
        <el-icon><component :is="primaryActionIcon" /></el-icon>
        <span>{{ primaryActionLabel }}</span>
      </el-button>
      <el-button
        plain
        :loading="busy === 'refresh'"
        :disabled="busy !== ''"
        @click="refreshStatus(true)"
      >
        <el-icon><Refresh /></el-icon>
        <span>刷新状态</span>
      </el-button>
      <el-button
        v-if="showReinstallButton"
        plain
        :loading="busy === 'install'"
        :disabled="busy !== ''"
        @click="runInstall('managed')"
      >
        <el-icon><Files /></el-icon>
        <span>重新部署</span>
      </el-button>
      <el-button
        plain
        :loading="busy === 'install-offline'"
        :disabled="busy !== '' || !offlineAvailable"
        :title="offlineAvailable ? '使用当前版本附带并校验的完整离线包' : '当前版本未附带完整离线包；不会静默联网'"
        @click="runInstall('offline')"
      >
        <el-icon><Files /></el-icon>
        <span>{{ offlineAvailable ? '离线安装' : '未附离线包' }}</span>
      </el-button>
    </div>

    <p v-if="installResult" class="install-result" :class="installResult.ok ? 'is-ok' : 'is-fail'">
      <strong>{{ installResult.ok ? '部署完成' : '部署失败' }}</strong>
      <span v-if="installResult.installDir">目标：{{ installResult.installDir }}</span>
      <span v-if="installResult.stdout" class="install-stdout">{{ installResult.stdout }}</span>
    </p>

    <details class="install-manual">
      <summary>自动定位失败时，手动指定目录</summary>
      <p>请先确认已安装 Node.js 20+ 与 SillyTavern。若自动部署找不到目录，请指定包含 <code>config.yaml</code> 或 <code>default/config.yaml</code> 的 SillyTavern 根目录。</p>
      <p class="install-note">命令行用法：<code>node scripts/install-plugin.js --sillytavern-dir &lt;SillyTavern 目录&gt;</code>。安装器不会覆盖您已有的本机密钥，也不会启用真实设备输出。</p>
    </details>
    <slot name="advanced" />
  </article>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Check, Files, Link, Refresh } from '@element-plus/icons-vue'

const props = defineProps<{
  bridge?: Record<string, any> | null
  readiness?: Record<string, any> | null
}>()
const emit = defineEmits<{
  (e: 'status-change'): void
}>()

const busy = ref<string>('')
type InstallLogLine = { kind: 'cmd' | 'ok' | 'work' | 'warn' | 'fail' | 'info'; prefix: string; text: string }
const stStatus = ref<{
  reachable: boolean
  url?: string
  blockedByOtherService?: boolean
  installDir?: string
  installDirValid?: boolean
  installDirReason?: string
  installScript?: { exists?: boolean; path?: string }
  pluginFiles?: { server?: boolean; ui?: boolean; dependencies?: boolean }
  acquisition?: {
    managed?: { available?: boolean; busy?: boolean; activeMode?: string; targetDir?: string }
    offline?: { available?: boolean; archiveFile?: string; verification?: string; reasonCode?: string; reason?: string; verificationDetail?: string }
  }
  platform?: string
  arch?: string
  preferredPort?: number
} | null>(null)
const installResult = ref<{ ok: boolean; installDir?: string; stdout?: string } | null>(null)
const logReplaySeed = ref(0)

const tavernRunning = computed(() => !!stStatus.value?.reachable)
const portBlockedByOtherService = computed(() => !!stStatus.value?.blockedByOtherService)
const installDirInvalid = computed(() => {
  return !!stStatus.value?.installDir && stStatus.value.installDirValid === false
})
const bridgeReachable = computed(() => !!props.readiness?.bridgeReachable || !!props.bridge?.reachable)
const resolvedPluginFiles = computed(() => {
  const bridgeFiles = props.bridge?.sillyTavern?.pluginFiles || {}
  const statusFiles = stStatus.value?.pluginFiles || {}
  return {
    server: !!(bridgeFiles.server || statusFiles.server),
    ui: !!(bridgeFiles.ui || statusFiles.ui),
    dependencies: !!(bridgeFiles.dependencies || statusFiles.dependencies),
  }
})
const pluginFilesReady = computed(() => {
  const files = resolvedPluginFiles.value
  return !!installResult.value?.ok || (!!files.server && !!files.ui)
})
const installerAvailable = computed(() => stStatus.value?.installScript?.exists !== false)
const offlineAvailable = computed(() => !!stStatus.value?.acquisition?.offline?.available)
const serverPluginsEnabled = computed(() => {
  return !!props.readiness?.serverPluginsEnabled || !!props.bridge?.sillyTavern?.serverPlugins?.enabled
})
const preferredTavernPort = computed(() => Number(stStatus.value?.preferredPort || 8001))
const platformName = computed(() => {
  const raw = String(stStatus.value?.platform || '').toLowerCase()
  if (raw === 'darwin') return 'macOS'
  if (raw === 'win32') return 'Windows'
  if (raw === 'linux') return 'Linux'
  return raw ? raw : '当前系统'
})
const archName = computed(() => {
  const raw = String(stStatus.value?.arch || '').toLowerCase()
  if (raw === 'arm64' && platformName.value === 'macOS') return 'Apple Silicon'
  if (raw === 'arm64') return 'ARM64'
  if (raw === 'x64') return 'x64'
  if (raw === 'ia32') return 'x86'
  return raw ? raw : '自动识别'
})
const platformLabel = computed(() => `${platformName.value} · ${archName.value}`)
const platformHint = computed(() => {
  if (platformName.value === 'macOS') return archName.value === 'Apple Silicon' ? '后续桌面版优先 DMG/Apple Silicon' : '后续桌面版优先 DMG/Intel'
  if (platformName.value === 'Windows') return '后续桌面版优先 EXE 安装包'
  if (platformName.value === 'Linux') return '后续桌面版优先 AppImage/DEB'
  return '当前仍用本地安装器部署插件'
})
const desktopPackageHint = computed(() => {
  if (platformName.value === 'macOS') return '借鉴 Launcher：签名 DMG，减少安全拦截'
  if (platformName.value === 'Windows') return '借鉴 Launcher：按 x64/ARM64 推荐安装包'
  if (platformName.value === 'Linux') return '借鉴 Launcher：DEB/RPM/AppImage 分流'
  return '按系统自动分流安装包，保留一键部署'
})
const portRouteHint = computed(() => {
  if (portBlockedByOtherService.value) return '已识别 8000 是其他项目，不会误开'
  return '安装器固定让酒馆走 8001，保留 8000'
})
const installStage = computed<'missing-script' | 'invalid-dir' | 'needs-install' | 'needs-start' | 'needs-plugin-restart' | 'wrong-site' | 'ready-to-open'>(() => {
  if (installDirInvalid.value) return 'invalid-dir'
  if (!installerAvailable.value && !pluginFilesReady.value) return 'missing-script'
  if (!pluginFilesReady.value) return 'needs-install'
  if (bridgeReachable.value) return 'ready-to-open'
  if (portBlockedByOtherService.value) return 'wrong-site'
  if (tavernRunning.value && !serverPluginsEnabled.value) return 'needs-plugin-restart'
  return 'needs-start'
})
const installTone = computed(() => {
  if (installStage.value === 'ready-to-open') return 'success'
  if (['missing-script', 'invalid-dir'].includes(installStage.value)) return 'danger'
  if (installStage.value === 'needs-install') return 'warning'
  if (installStage.value === 'wrong-site') return 'warning'
  return 'info'
})
const installStatusLabel = computed(() => {
  if (installStage.value === 'ready-to-open') return '插件在线'
  if (installStage.value === 'wrong-site') return '端口占用'
  if (installStage.value === 'invalid-dir') return '目录无效'
  if (installStage.value === 'missing-script') return '脚本缺失'
  if (installStage.value === 'needs-plugin-restart') return '等待重启'
  if (installStage.value === 'needs-start') return '等待启动'
  return '待部署'
})
const installLead = computed(() => {
  if (installStage.value === 'ready-to-open') return '酒馆桥接插件已在线。现在可以进入酒馆，聊天页 HUD 会承接设备输出状态。'
  if (installStage.value === 'wrong-site') return '检测到 8000 已被其他本地网站占用；这里会保留 8000 给它，并让酒馆走 8001。请重启 SillyTavern 后刷新。'
  if (installStage.value === 'invalid-dir') return `当前识别到的目录不是有效 SillyTavern：${stStatus.value?.installDir || '未知目录'}。请手动指定包含 config.yaml 或 default/config.yaml 的酒馆根目录。`
  if (installStage.value === 'missing-script') return '本地安装脚本缺失，暂时不能一键部署。请确认项目文件完整，或使用下方手动命令检查脚本位置。'
  if (installStage.value === 'needs-plugin-restart') return '插件文件已就位，但酒馆还没有加载桥接服务。请重启酒馆，或确认 server plugins 已启用。'
  if (installStage.value === 'needs-start') return '插件已部署。下一步请启动或重启 SillyTavern，让酒馆加载本地桥接插件。'
  return '一键准备酒馆与桥接插件；已有酒馆会原位更新，全新环境会获取并校验固定版本。'
})
const primaryBusy = computed(() => installStage.value === 'needs-install' ? 'install' : 'open-st')
const primaryActionIcon = computed(() => ['missing-script', 'needs-install'].includes(installStage.value) ? Files : Link)
const primaryActionDisabled = computed(() => ['missing-script', 'invalid-dir'].includes(installStage.value) || (busy.value !== '' && busy.value !== primaryBusy.value))
const primaryActionLabel = computed(() => {
  if (installStage.value === 'ready-to-open') return '打开酒馆'
  if (installStage.value === 'wrong-site') return '打开安装目录启动'
  if (installStage.value === 'invalid-dir') return '目录无效'
  if (installStage.value === 'missing-script') return '无法部署'
  if (installStage.value === 'needs-plugin-restart') return '打开酒馆检查扩展'
  if (installStage.value === 'needs-start') return '打开安装目录启动'
  return '一键准备酒馆'
})
const showReinstallButton = computed(() => pluginFilesReady.value && installStage.value !== 'needs-install')
const installLogLines = computed<InstallLogLine[]>(() => {
  const files = resolvedPluginFiles.value
  const lines: InstallLogLine[] = [
    { kind: 'cmd', prefix: '$ ', text: 'st-iot-bridge deploy-sillytavern' },
    { kind: 'info', prefix: '→ ', text: `当前系统：${platformLabel.value}` },
    { kind: 'info', prefix: '→ ', text: `端口策略：SillyTavern 使用 ${preferredTavernPort.value}，8000 保留给其他项目` },
  ]
  if (stStatus.value?.installDir) {
    lines.push({
      kind: stStatus.value.installDirValid === false ? 'fail' : 'info',
      prefix: stStatus.value.installDirValid === false ? '✕ ' : '→ ',
      text: `目标目录：${stStatus.value.installDir}`,
    })
  } else {
    lines.push({ kind: 'work', prefix: '→ ', text: '正在自动定位 SillyTavern 目录' })
  }
  if (installStage.value === 'missing-script') {
    lines.push({ kind: 'fail', prefix: '✕ ', text: '安装脚本缺失，无法一键部署' })
  } else if (installStage.value === 'invalid-dir') {
    lines.push({ kind: 'fail', prefix: '✕ ', text: stStatus.value?.installDirReason || '当前目录不是有效 SillyTavern 根目录' })
  } else if (pluginFilesReady.value) {
    lines.push({ kind: 'ok', prefix: '✓ ', text: 'Server Plugin 与 UI Extension 已复制' })
    lines.push({
      kind: files.dependencies ? 'ok' : 'warn',
      prefix: files.dependencies ? '✓ ' : '! ',
      text: files.dependencies ? '插件依赖已就位，可快速重新部署' : '插件依赖未完整，重新部署会补安装依赖',
    })
  } else {
    lines.push({ kind: 'work', prefix: '→ ', text: '等待复制插件文件到酒馆目录' })
  }
  if (portBlockedByOtherService.value) {
    lines.push({ kind: 'warn', prefix: '! ', text: '检测到 8000 是其他本地网站；保留 8000，酒馆使用 8001' })
  }
  if (bridgeReachable.value) {
    lines.push({ kind: 'ok', prefix: '✓ ', text: '酒馆桥接插件已加载' })
    lines.push({ kind: 'ok', prefix: '✓ ', text: '聊天页 HUD 可以承接设备状态' })
  } else if (pluginFilesReady.value && tavernRunning.value && !serverPluginsEnabled.value) {
    lines.push({ kind: 'warn', prefix: '! ', text: '酒馆正在运行，但 server plugins 尚未确认启用' })
  } else if (pluginFilesReady.value) {
    lines.push({ kind: 'work', prefix: '→ ', text: '下一步：启动或重启 SillyTavern' })
  }
  if (installResult.value?.stdout) {
    lines.push({
      kind: installResult.value.ok ? 'ok' : 'fail',
      prefix: installResult.value.ok ? '✓ ' : '✕ ',
      text: installResult.value.stdout,
    })
  }
  return lines
})
const installSteps = computed(() => {
  const filesDone = pluginFilesReady.value
  const bridgeDone = bridgeReachable.value
  return [
    {
      title: '准备酒馆与插件',
      desc: filesDone ? '插件文件已就位' : (installStage.value === 'invalid-dir' ? '酒馆目录无效' : (installStage.value === 'missing-script' ? '安装脚本缺失' : '自动定位或准备酒馆并部署插件')),
      state: filesDone ? 'done' : (['missing-script', 'invalid-dir'].includes(installStage.value) ? 'blocked' : 'active'),
    },
    {
      title: '启动/重启酒馆',
      desc: bridgeDone ? '桥接服务已加载' : (portBlockedByOtherService.value ? '8000 保留给其他项目，酒馆用 8001' : (filesDone ? '让酒馆重新加载插件' : '部署后再执行这一步')),
      state: bridgeDone ? 'done' : (portBlockedByOtherService.value ? 'blocked' : (filesDone ? 'active' : 'pending')),
    },
    {
      title: '打开酒馆',
      desc: bridgeDone ? '聊天页 HUD 可读取设备状态' : (portBlockedByOtherService.value ? '已阻止误开其他网站' : '插件在线后再打开验证'),
      state: bridgeDone ? 'active' : 'pending',
    },
  ]
})

async function fetchJson<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const message = data?.error?.message || data?.message || data?.error || `HTTP ${res.status}`
    throw new Error(message)
  }
  return data as T
}

async function refreshStatus(manual = false) {
  if (manual) busy.value = 'refresh'
  try {
    stStatus.value = await fetchJson('/api/install/sillytavern/status')
  } catch (_) {
    stStatus.value = null
  } finally {
    if (manual) {
      busy.value = ''
      emit('status-change')
    }
  }
}

async function runPrimaryAction() {
  if (installStage.value === 'invalid-dir') {
    ElMessage.error('当前目录不是有效 SillyTavern，请先手动指定正确目录。')
    return
  }
  if (installStage.value === 'missing-script') {
    ElMessage.error('未找到本地安装脚本，无法一键部署酒馆插件。')
    return
  }
  if (installStage.value === 'needs-install') {
    await runInstall('managed')
    return
  }
  await openSillyTavern()
}

async function runInstall(mode: 'managed' | 'offline' = 'managed') {
  if (mode === 'offline' && !offlineAvailable.value) {
    ElMessage.warning('当前版本未附带完整离线包；可改用自动准备或官方安装。')
    return
  }
  busy.value = mode === 'offline' ? 'install-offline' : 'install'
  installResult.value = null
  try {
    const response = await fetch('/api/install/sillytavern/provision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    })
    const res: any = await response.json().catch(() => null)
    const message = res?.message || res?.error?.message || res?.error || (response.ok ? '' : `HTTP ${response.status}`)
    const output = [message, res?.stderr, res?.stdout].filter(Boolean).join('\n').trim()
    installResult.value = { ok: response.ok && !!res?.ok, installDir: res?.installDir, stdout: output }
    if (response.ok && res?.ok) {
      ElMessage.success(res?.message || '酒馆与桥接插件已准备完成。')
    } else {
      ElMessage.error(message || '部署未完成，请查看下方日志。')
    }
    await refreshStatus()
    emit('status-change')
  } catch (e: any) {
    installResult.value = { ok: false, stdout: e?.message || '部署失败' }
    ElMessage.error(e?.message || '部署失败')
  } finally {
    busy.value = ''
  }
}

async function copyInstallLog() {
  const text = installLogLines.value.map((line) => `${line.prefix}${line.text}`).join('\n')
  try {
    await navigator.clipboard?.writeText(text)
    ElMessage.success('安装日志已复制')
  } catch (_) {
    ElMessage.info(text)
  }
}

function replayInstallLog() {
  logReplaySeed.value += 1
}

async function openSillyTavern() {
  busy.value = 'open-st'
  try {
    const res: any = await fetchJson('/api/install/sillytavern/open', { method: 'POST' })
    if (res?.reachable) {
      ElMessage.success(`酒馆已打开：${res.url}`)
    } else {
      const hint = res?.notice || (res?.installDir
        ? `未检测到酒馆；已为您打开安装目录 ${res.installDir}，请双击 Start 脚本后再点「打开酒馆」。`
        : '未检测到酒馆，请先安装并启动 SillyTavern。')
      ElMessage.warning(hint)
    }
    await refreshStatus()
    emit('status-change')
  } catch (e: any) {
    ElMessage.error(e?.message || '打开酒馆失败')
  } finally {
    busy.value = ''
  }
}

onMounted(() => { void refreshStatus() })
</script>

<style scoped>
.console-card--install { padding: var(--s-6); }
.console-card--install h2 {
  margin: var(--s-1) 0 0;
  font-size: var(--t-title);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  letter-spacing: -.01em;
  color: var(--ink);
}
.install-lead { margin: 0 0 var(--s-4); color: #4d626a; font-size: var(--t-body-sm); line-height: var(--lh-body); }
.install-route {
  margin: 0 0 var(--s-4);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--s-2);
}
.install-route__pill {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 16px;
  border: 1px solid rgba(45, 140, 255, .14);
  background: linear-gradient(135deg, rgba(255, 255, 255, .58), rgba(238, 249, 255, .38));
  box-shadow: inset 0 1px rgba(255,255,255,.58);
}
.install-route__pill strong {
  color: #1f4d7a;
  font-size: 12px;
  font-weight: var(--fw-title);
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.install-route__pill em {
  color: #64777f;
  font-size: 11px;
  font-style: normal;
  line-height: 1.35;
}
.install-route__pill--desktop {
  border-color: rgba(52, 199, 154, .2);
  background: linear-gradient(135deg, rgba(52, 199, 154, .13), rgba(255, 255, 255, .46));
}
.install-flow {
  list-style: none;
  margin: 0 0 var(--s-4);
  padding: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--s-2);
}
.install-flow li {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  gap: 8px;
  align-items: flex-start;
  padding: 10px;
  border-radius: 14px;
  border: 1px solid rgba(120, 140, 160, .16);
  background: rgba(255, 255, 255, .38);
}
.install-flow li[data-state='active'] {
  border-color: rgba(45, 140, 255, .24);
  background: linear-gradient(135deg, rgba(45, 140, 255, .1), rgba(255, 255, 255, .46));
}
.install-flow li[data-state='done'] {
  border-color: rgba(52, 199, 154, .26);
  background: linear-gradient(135deg, rgba(52, 199, 154, .14), rgba(255, 255, 255, .46));
}
.install-flow li[data-state='blocked'] {
  border-color: rgba(220, 90, 96, .24);
  background: linear-gradient(135deg, rgba(220, 90, 96, .12), rgba(255, 255, 255, .46));
}
.install-flow__dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: rgba(120, 140, 160, .14);
  color: #6a8086;
}
.install-flow li[data-state='active'] .install-flow__dot {
  background: rgba(45, 140, 255, .18);
  color: #1f4d7a;
  box-shadow: 0 0 0 3px rgba(45, 140, 255, .08);
}
.install-flow li[data-state='done'] .install-flow__dot {
  background: rgba(52, 199, 154, .2);
  color: #0b6b53;
}
.install-flow li[data-state='blocked'] .install-flow__dot {
  background: rgba(220, 90, 96, .18);
  color: #9b2a2a;
}
.install-flow__copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.install-flow__copy strong {
  color: var(--ink);
  font-size: var(--t-caption);
  font-weight: var(--fw-title);
  letter-spacing: .06em;
  text-transform: uppercase;
}
.install-flow__copy em {
  color: var(--muted);
  font-style: normal;
  font-size: 11px;
  line-height: 1.4;
}
.install-quick { display: flex; gap: var(--s-2); flex-wrap: wrap; margin-bottom: var(--s-4); }
.install-quick :deep(.el-button) { min-width: 132px; }
.install-quick :deep(.el-button + .el-button) { margin-left: 0; }
.install-quick :deep(.el-button .el-icon) { margin-right: 6px; font-size: 15px; }
.install-terminal {
  margin: 0 0 var(--s-4);
  overflow: hidden;
  border-radius: 18px;
  border: 1px solid rgba(45, 140, 255, .14);
  background:
    radial-gradient(circle at 14% 0%, rgba(67, 170, 255, .13), transparent 32%),
    linear-gradient(180deg, rgba(255, 255, 255, .72), rgba(247, 252, 255, .46));
  box-shadow: inset 0 1px rgba(255,255,255,.65), 0 18px 36px rgba(58, 95, 125, .08);
}
.install-terminal__bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--s-2);
  padding: 9px 12px;
  border-bottom: 1px solid rgba(45, 140, 255, .12);
  color: #527181;
  font-size: 11px;
  font-weight: var(--fw-title);
  letter-spacing: .08em;
  text-transform: uppercase;
}
.install-terminal__actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.install-terminal__body {
  max-height: 180px;
  overflow: auto;
  padding: 12px 14px 14px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.65;
  color: #2b5665;
}
.install-terminal__body p {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  animation: install-line-in .28s ease-out both;
  animation-delay: calc(var(--line-index) * 46ms);
}
.install-terminal__body p span { color: #2d8cff; font-weight: 700; }
.install-terminal__body p[data-kind='ok'] { color: #0d745b; }
.install-terminal__body p[data-kind='ok'] span { color: #16a878; }
.install-terminal__body p[data-kind='warn'] { color: #98691f; }
.install-terminal__body p[data-kind='warn'] span { color: #e0a022; }
.install-terminal__body p[data-kind='fail'] { color: #9c303b; }
.install-terminal__body p[data-kind='fail'] span { color: #e05a66; }
.install-terminal__body p[data-kind='cmd'] { color: #2474a7; }
.install-result {
  margin: 0 0 var(--s-4);
  padding: var(--s-3) var(--s-4);
  border-radius: 12px;
  background: rgba(255, 255, 255, .55);
  border: 1px solid rgba(120, 140, 160, .22);
  display: flex; flex-direction: column; gap: 4px;
  font-size: var(--t-body-sm);
  color: #17313b;
}
.install-result.is-ok { background: rgba(52, 199, 154, .12); border-color: rgba(52, 199, 154, .42); }
.install-result.is-fail { background: rgba(230, 90, 90, .12); border-color: rgba(230, 90, 90, .42); }
.install-stdout { white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #294954; max-height: 160px; overflow: auto; }
.install-manual {
  margin-top: 2px;
  padding: 0 0 var(--s-1);
  color: #4d626a;
  font-size: var(--t-body-sm);
  line-height: var(--lh-body);
}
.install-manual summary {
  cursor: pointer;
  color: #1f4d7a;
  font-weight: var(--fw-title);
  font-size: var(--t-caption);
}
.install-manual p { margin: var(--s-2) 0 0; }
.install-manual code { padding: 1px 5px; border-radius: 3px; background: rgba(237, 245, 244, 0.85); color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
.install-note { color: #6a8086; font-size: var(--t-caption); line-height: var(--lh-body); }
.install-note code { padding: 1px 5px; border-radius: 3px; background: rgba(237, 245, 244, 0.85); color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }

@keyframes install-line-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .install-terminal__body p {
    animation: none;
  }
}

@media (max-width: 720px) {
  .install-route { grid-template-columns: 1fr; }
  .install-flow { grid-template-columns: 1fr; }
  .install-quick :deep(.el-button) { width: 100%; min-width: 0; }
  .install-terminal__bar { align-items: flex-start; flex-direction: column; }
}

.setup-page[data-external-theme='dark'] .install-lead { color: #b6d3cd; }
.setup-page[data-external-theme='dark'] .install-route__pill {
  background: linear-gradient(135deg, rgba(8, 33, 39, .5), rgba(5, 24, 31, .34));
  border-color: rgba(202, 255, 246, .12);
  box-shadow: inset 0 1px rgba(220,250,245,.1);
}
.setup-page[data-external-theme='dark'] .install-route__pill strong { color: #b7d3ff; }
.setup-page[data-external-theme='dark'] .install-route__pill em { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .install-route__pill--desktop {
  background: linear-gradient(135deg, rgba(52, 199, 154, .16), rgba(8, 33, 39, .38));
  border-color: rgba(52, 199, 154, .22);
}
.setup-page[data-external-theme='dark'] .install-flow li { background: rgba(8, 33, 39, .42); border-color: rgba(202, 255, 246, .12); }
.setup-page[data-external-theme='dark'] .install-flow li[data-state='active'] { background: linear-gradient(135deg, rgba(45, 140, 255, .14), rgba(8, 33, 39, .42)); border-color: rgba(132, 187, 255, .18); }
.setup-page[data-external-theme='dark'] .install-flow li[data-state='done'] { background: linear-gradient(135deg, rgba(52, 199, 154, .16), rgba(8, 33, 39, .42)); border-color: rgba(52, 199, 154, .28); }
.setup-page[data-external-theme='dark'] .install-flow li[data-state='blocked'] { background: linear-gradient(135deg, rgba(220, 90, 96, .16), rgba(8, 33, 39, .42)); border-color: rgba(220, 90, 96, .24); }
.setup-page[data-external-theme='dark'] .install-flow__dot { background: rgba(202, 255, 246, .1); color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .install-flow li[data-state='active'] .install-flow__dot { background: rgba(45, 140, 255, .18); color: #b7d3ff; }
.setup-page[data-external-theme='dark'] .install-flow li[data-state='done'] .install-flow__dot { background: rgba(52, 199, 154, .2); color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .install-flow li[data-state='blocked'] .install-flow__dot { background: rgba(220, 90, 96, .18); color: #ffb5bf; }
.setup-page[data-external-theme='dark'] .install-flow__copy strong { color: #effaf8; }
.setup-page[data-external-theme='dark'] .install-flow__copy em { color: #9bb1b7; }
.setup-page[data-external-theme='dark'] .install-terminal {
  background:
    radial-gradient(circle at 12% 0%, rgba(45, 140, 255, .18), transparent 34%),
    linear-gradient(180deg, rgba(8, 33, 39, .68), rgba(4, 21, 27, .54));
  border-color: rgba(132, 187, 255, .16);
  box-shadow: inset 0 1px rgba(220,250,245,.12), 0 18px 36px rgba(0,0,0,.26);
}
.setup-page[data-external-theme='dark'] .install-terminal__bar {
  color: #a7c2bd;
  border-bottom-color: rgba(202,255,246,.12);
}
.setup-page[data-external-theme='dark'] .install-terminal__body { color: #b9d8d2; }
.setup-page[data-external-theme='dark'] .install-terminal__body p[data-kind='cmd'] { color: #8fd3ff; }
.setup-page[data-external-theme='dark'] .install-terminal__body p[data-kind='ok'] { color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .install-terminal__body p[data-kind='warn'] { color: #ffd58e; }
.setup-page[data-external-theme='dark'] .install-terminal__body p[data-kind='fail'] { color: #ffb5bf; }
.setup-page[data-external-theme='dark'] .install-manual { color: #b8d0cb; }
.setup-page[data-external-theme='dark'] .install-manual summary { color: #b7d3ff; }
.setup-page[data-external-theme='dark'] .install-note { color: #98b4ae; }
.setup-page[data-external-theme='dark'] .install-manual code,
.setup-page[data-external-theme='dark'] .install-note code { background: rgba(8, 33, 39, .6); color: #98e0d2; }
.setup-page[data-external-theme='dark'] .install-result { background: rgba(8, 33, 39, .55); border-color: rgba(202, 255, 246, .18); color: #effaf8; }
.setup-page[data-external-theme='dark'] .install-result.is-ok { background: rgba(52, 199, 154, .18); border-color: rgba(52, 199, 154, .5); }
.setup-page[data-external-theme='dark'] .install-result.is-fail { background: rgba(230, 90, 90, .18); border-color: rgba(230, 90, 90, .5); }
.setup-page[data-external-theme='dark'] .install-stdout { color: #b8d0cb; }
</style>

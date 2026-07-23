<template>
  <article class="console-card console-card--install">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">PLUGIN INSTALL</div>
        <h2>安装酒馆插件</h2>
      </div>
      <el-tag :type="stStatus?.reachable ? 'success' : 'warning'" effect="plain" round>
        {{ stStatus?.reachable ? '酒馆在线' : '酒馆未启动' }}
      </el-tag>
    </div>
    <p class="install-lead">一键把本终端的酒馆插件装到您的 SillyTavern 中。安装器自动定位酒馆目录并保留现有设置；安装完成后请重启酒馆使插件生效。</p>

    <div class="install-quick">
      <el-button
        type="primary"
        :loading="busy === 'install'"
        :disabled="busy !== ''"
        @click="runInstall"
      >
        <el-icon><Files /></el-icon>
        <span>一键部署酒馆插件</span>
      </el-button>
      <el-button
        plain
        :loading="busy === 'open-st'"
        :disabled="busy !== ''"
        @click="openSillyTavern"
      >
        <el-icon><Link /></el-icon>
        <span>打开酒馆</span>
      </el-button>
    </div>

    <p v-if="installResult" class="install-result" :class="installResult.ok ? 'is-ok' : 'is-fail'">
      <strong>{{ installResult.ok ? '部署完成' : '部署失败' }}</strong>
      <span v-if="installResult.installDir">目标：{{ installResult.installDir }}</span>
      <span v-if="installResult.stdout" class="install-stdout">{{ installResult.stdout }}</span>
    </p>

    <el-tabs v-model="activeTab" class="install-tabs">
      <el-tab-pane label="macOS" name="mac">
        <ol class="install-steps">
          <li>请确认您的电脑已安装 Node.js 18 或更高版本以及 SillyTavern。</li>
          <li>点击上方「一键部署酒馆插件」，安装器会自动定位 ~/SillyTavern-release。</li>
          <li>若系统提示安全拦截，请在「系统设置 → 隐私与安全性」中放行。</li>
          <li>部署完成后请重启酒馆，扩展会自动出现在「第三方扩展」列表中。</li>
        </ol>
      </el-tab-pane>
      <el-tab-pane label="Windows" name="win">
        <ol class="install-steps">
          <li>请确认您的电脑已安装 Node.js 18 或更高版本以及 SillyTavern。</li>
          <li>点击上方「一键部署酒馆插件」；如未自动找到酒馆目录，请在终端手工指定。</li>
          <li>部署完成后请重启酒馆，扩展会自动出现在「第三方扩展」列表中。</li>
        </ol>
      </el-tab-pane>
    </el-tabs>
    <p class="install-note">命令行用法：<code>node scripts/install-plugin.js --sillytavern-dir &lt;SillyTavern 目录&gt;</code>。安装器不会覆盖您已有的本机密钥，也不会启用真实设备输出。</p>
    <slot name="advanced" />
  </article>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Files, Link } from '@element-plus/icons-vue'

const activeTab = ref<'mac' | 'win'>('mac')
const busy = ref<string>('')
const stStatus = ref<{ reachable: boolean; url?: string; installDir?: string } | null>(null)
const installResult = ref<{ ok: boolean; installDir?: string; stdout?: string } | null>(null)

async function fetchJson<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const message = data?.error?.message || data?.message || data?.error || `HTTP ${res.status}`
    throw new Error(message)
  }
  return data as T
}

async function refreshStatus() {
  try {
    stStatus.value = await fetchJson('/api/install/sillytavern/status')
  } catch (_) {
    stStatus.value = null
  }
}

async function runInstall() {
  busy.value = 'install'
  installResult.value = null
  try {
    const res: any = await fetchJson('/api/install/install-plugin', { method: 'POST' })
    installResult.value = { ok: !!res?.ok, installDir: res?.installDir, stdout: res?.stdout || res?.stderr }
    if (res?.ok) {
      ElMessage.success('酒馆插件部署完成，请重启酒馆使插件生效。')
    } else {
      ElMessage.error('部署未完成，请查看下方日志。')
    }
    await refreshStatus()
  } catch (e: any) {
    installResult.value = { ok: false, stdout: e?.message || '部署失败' }
    ElMessage.error(e?.message || '部署失败')
  } finally {
    busy.value = ''
  }
}

async function openSillyTavern() {
  busy.value = 'open-st'
  try {
    const res: any = await fetchJson('/api/install/sillytavern/open', { method: 'POST' })
    if (res?.reachable) {
      ElMessage.success(`酒馆已打开：${res.url}`)
    } else {
      const hint = res?.installDir
        ? `未检测到酒馆；已为您打开安装目录 ${res.installDir}，请双击 Start 脚本后再点「打开酒馆」。`
        : '未检测到酒馆，请先安装并启动 SillyTavern。'
      ElMessage.warning(hint)
    }
    await refreshStatus()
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
.install-quick { display: flex; gap: var(--s-2); flex-wrap: wrap; margin-bottom: var(--s-4); }
.install-quick :deep(.el-button) { min-width: 140px; }
.install-quick :deep(.el-button .el-icon) { margin-right: 6px; font-size: 15px; }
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
.install-tabs { margin-top: 2px; }
.install-tabs :deep(.el-tabs__header) { margin-bottom: 10px; }
.install-tabs :deep(.el-tabs__nav-wrap)::after { background: rgba(120, 140, 160, .18); }
.install-tabs :deep(.el-tabs__item) {
  font-size: var(--t-body-sm);
  font-weight: var(--fw-title);
  color: #6a8086;
  padding: 0 var(--s-4);
  height: 32px;
  line-height: 32px;
}
.install-tabs :deep(.el-tabs__item.is-active) { color: #0c8a7e; }
.install-tabs :deep(.el-tabs__item:hover) { color: #0c8a7e; }
.install-tabs :deep(.el-tabs__active-bar) { background: linear-gradient(90deg, #34c79a, #0c8a7e); height: 2px; border-radius: 1px; }
.install-steps { margin: var(--s-1) 0 0 var(--s-4); padding: 0; color: #4d626a; font-size: var(--t-body-sm); line-height: var(--lh-body); }
.install-steps code { padding: 1px 5px; border-radius: 3px; background: rgba(237, 245, 244, 0.85); color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
.install-note { margin: var(--s-4) 0 0; color: #6a8086; font-size: var(--t-caption); line-height: var(--lh-body); }
.install-note code { padding: 1px 5px; border-radius: 3px; background: rgba(237, 245, 244, 0.85); color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }

@media (max-width: 720px) { .install-tabs :deep(.el-tabs__item) { padding: 0 10px; } }

.setup-page[data-external-theme='dark'] .install-lead { color: #b6d3cd; }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__item) { color: #98c7bd; }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__item.is-active),
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__item:hover) { color: #6ee7b9; }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__nav-wrap)::after { background: rgba(204, 255, 247, .16); }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__active-bar) { background: linear-gradient(135deg, #6ee7b9, #0fae94); height: 2px; border-radius: 1px; }
.setup-page[data-external-theme='dark'] .install-steps { color: #b8d0cb; }
.setup-page[data-external-theme='dark'] .install-note { color: #98b4ae; }
.setup-page[data-external-theme='dark'] .install-steps code,
.setup-page[data-external-theme='dark'] .install-note code { background: rgba(8, 33, 39, .6); color: #98e0d2; }
.setup-page[data-external-theme='dark'] .install-result { background: rgba(8, 33, 39, .55); border-color: rgba(202, 255, 246, .18); color: #effaf8; }
.setup-page[data-external-theme='dark'] .install-result.is-ok { background: rgba(52, 199, 154, .18); border-color: rgba(52, 199, 154, .5); }
.setup-page[data-external-theme='dark'] .install-result.is-fail { background: rgba(230, 90, 90, .18); border-color: rgba(230, 90, 90, .5); }
.setup-page[data-external-theme='dark'] .install-stdout { color: #b8d0cb; }
</style>

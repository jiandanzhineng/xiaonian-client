<template>
  <article class="console-card console-card--install">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">PLUGIN INSTALL</div>
        <h2>安装酒馆插件</h2>
      </div>
      <el-tag effect="plain" round>一次完成</el-tag>
    </div>
    <p class="install-lead">请按操作系统运行对应的安装脚本，安装器会自动部署酒馆插件和聊天页面，并保留您的所有现有设置。</p>
    <el-tabs v-model="activeTab" class="install-tabs">
      <el-tab-pane label="macOS" name="mac">
        <ol class="install-steps">
          <li>请确认您的电脑已安装 Node.js 18 或更高版本以及 SillyTavern。</li>
          <li>双击项目根目录的 <code>install-macos.command</code>。</li>
          <li>若系统提示安全拦截，请在文件上右键后选择"打开"。</li>
          <li>安装完成后，请重启 SillyTavern。</li>
        </ol>
      </el-tab-pane>
      <el-tab-pane label="Windows" name="win">
        <ol class="install-steps">
          <li>请确认您的电脑已安装 Node.js 18 或更高版本以及 SillyTavern。</li>
          <li>双击项目根目录的 <code>install-windows.cmd</code>。</li>
          <li>安装器会自动定位 SillyTavern；如未找到，请手动粘贴目录路径。</li>
          <li>安装完成后，请重启 SillyTavern。</li>
        </ol>
      </el-tab-pane>
    </el-tabs>
    <p class="install-note">命令行用法：<code>node scripts/install-plugin.js --sillytavern-dir &lt;SillyTavern 目录&gt;</code>。安装器不会覆盖您已有的本机密钥，也不会启用真实设备输出。</p>
    <slot name="advanced" />
  </article>
</template>

<script setup lang="ts">
import { ref } from 'vue'
const activeTab = ref<'mac' | 'win'>('mac')
</script>

<style scoped>
.console-card--install { padding: 24px 26px 22px; }
.install-lead { margin: 0 0 18px; color: #4d626a; font-size: 13px; line-height: 1.65; }
.install-tabs { margin-top: 2px; }
.install-tabs :deep(.el-tabs__header) { margin-bottom: 10px; }
.install-tabs :deep(.el-tabs__nav-wrap)::after { background: rgba(120, 140, 160, .18); }
.install-tabs :deep(.el-tabs__item) {
  font-size: 13px;
  font-weight: 600;
  color: #6a8086;
  padding: 0 14px;
  height: 32px;
  line-height: 32px;
}
.install-tabs :deep(.el-tabs__item.is-active) { color: #0c8a7e; }
.install-tabs :deep(.el-tabs__item:hover) { color: #0c8a7e; }
.install-tabs :deep(.el-tabs__active-bar) { background: linear-gradient(90deg, #34c79a, #0c8a7e); height: 2px; border-radius: 1px; }
.install-steps { margin: 4px 0 0 18px; padding: 0; color: #4d626a; font-size: 12.5px; line-height: 1.9; }
.install-steps code { padding: 1px 5px; border-radius: 3px; background: rgba(237, 245, 244, 0.85); color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
.install-note { margin: 16px 0 0; color: #6a8086; font-size: 12px; line-height: 1.65; }
.install-note code { padding: 1px 5px; border-radius: 3px; background: rgba(237, 245, 244, 0.85); color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }

@media (max-width: 720px) { .install-tabs :deep(.el-tabs__item) { padding: 0 10px; } }

.setup-page[data-external-theme='dark'] .install-lead { color: #b6d3cd; }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__item) { color: #98c7bd; }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__item.is-active),
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__item:hover) { color: #6ee7b9; }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__nav-wrap)::after { background: rgba(204, 255, 247, .16); }
.setup-page[data-external-theme='dark'] .install-tabs :deep(.el-tabs__active-bar) { background: linear-gradient(90deg, #6ee7b9, #0fae94); }
.setup-page[data-external-theme='dark'] .install-steps { color: #b8d0cb; }
.setup-page[data-external-theme='dark'] .install-note { color: #98b4ae; }
.setup-page[data-external-theme='dark'] .install-steps code,
.setup-page[data-external-theme='dark'] .install-note code { background: rgba(8, 33, 39, .6); color: #98e0d2; }
</style>

<template>
  <article class="console-card console-card--install">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">PLUGIN INSTALL</div>
        <h2>安装酒馆插件</h2>
      </div>
      <el-tag effect="plain" round>一次完成</el-tag>
    </div>
    <p class="install-lead">下载项目后，根据电脑系统运行对应文件。安装器会自动部署插件和聊天页 HUD。</p>
    <div class="install-grid">
      <article class="install-card">
        <div class="install-card__title">
          <el-icon><Monitor /></el-icon><span>macOS</span>
        </div>
        <ol>
          <li>确认已安装 Node.js 18 或更高版本，以及 SillyTavern。</li>
          <li>双击项目根目录的 <code>install-macos.command</code>。</li>
          <li>首次被系统拦截时，在文件上右键并选择"打开"。</li>
          <li>完成后重启 SillyTavern。</li>
        </ol>
      </article>
      <article class="install-card">
        <div class="install-card__title">
          <el-icon><Monitor /></el-icon><span>Windows</span>
        </div>
        <ol>
          <li>确认已安装 Node.js 18 或更高版本，以及 SillyTavern。</li>
          <li>双击项目根目录的 <code>install-windows.cmd</code>。</li>
          <li>安装器会自动查找常见位置；找不到时粘贴 SillyTavern 目录。</li>
          <li>完成后重启 SillyTavern。</li>
        </ol>
      </article>
    </div>
    <p class="install-note">高级用法：<code>node scripts/install-plugin.js --sillytavern-dir &lt;SillyTavern目录&gt;</code>。安装器不会覆盖已有的本机密钥或开启真实设备输出。</p>
  </article>
</template>

<script setup lang="ts">
import { Monitor } from '@element-plus/icons-vue'
</script>

<style scoped>
.console-card--install { padding: 24px 26px 22px; }
.install-lead { margin: 0 0 16px; color: #4d626a; font-size: 13px; line-height: 1.65; }
.install-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.install-card {
  padding: 18px 20px 16px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.32);
  backdrop-filter: blur(16px) saturate(1.3);
  -webkit-backdrop-filter: blur(16px) saturate(1.3);
  box-shadow: 0 6px 18px rgba(34, 62, 73, 0.04), inset 0 1px rgba(255, 255, 255, 0.7);
}
.install-card__title { display: flex; align-items: center; gap: 8px; color: #1c343d; font-weight: 650; font-size: 14px; }
.install-card__title .el-icon { color: #1c8a7e; font-size: 18px; }
.install-card ol { margin: 12px 0 0 18px; padding: 0; color: #4d626a; font-size: 12.5px; line-height: 1.8; }
.install-card code,
.install-note code { padding: 1px 5px; border-radius: 3px; background: rgba(237, 245, 244, 0.85); color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
.install-note { margin: 14px 0 0; color: #6a8086; font-size: 12px; line-height: 1.6; }

@media (max-width: 720px) { .install-grid { grid-template-columns: 1fr; } }
</style>

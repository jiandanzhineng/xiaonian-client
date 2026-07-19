<template>
  <div class="guide-page">
    <section class="guide-hero">
      <div>
        <p class="eyebrow">ST IOT BRIDGE</p>
        <h1>使用指南</h1>
        <p>从设备接入到剧情联动，按顺序完成即可。所有真机输出均保留本地安全限制与随时停止入口。</p>
      </div>
      <div class="hero-actions">
        <el-button type="primary" @click="router.push('/setup')">开始设备接入</el-button>
        <el-button plain @click="router.push('/devices')">查看设备</el-button>
      </div>
    </section>

    <el-alert title="先确认停止操作有效，再进行任何实际佩戴或剧情控制。" type="warning" :closable="false" show-icon class="safety-alert" />

    <section class="section-block">
      <div class="section-heading"><span>正常使用流程</span><small>首次完成后，日常只需启动控制终端与 SillyTavern。</small></div>
      <div class="flow-grid">
        <article v-for="step in steps" :key="step.title" class="flow-card">
          <div class="flow-index">{{ step.index }}</div>
          <el-icon><component :is="step.icon" /></el-icon>
          <h2>{{ step.title }}</h2>
          <p>{{ step.description }}</p>
          <el-button v-if="step.path" link type="primary" @click="router.push(step.path)">{{ step.action }}</el-button>
        </article>
      </div>
    </section>

    <section class="section-block">
      <div class="section-heading"><span>安装 SillyTavern 插件</span><small>下载项目后，根据电脑系统运行对应文件。安装器会自动部署插件和聊天页 HUD。</small></div>
      <div class="install-grid">
        <article class="install-card">
          <div class="install-card__title"><el-icon><Monitor /></el-icon><span>macOS</span></div>
          <ol>
            <li>确认已安装 Node.js 18 或更高版本，以及 SillyTavern。</li>
            <li>双击项目根目录的 <code>install-macos.command</code>。</li>
            <li>首次被系统拦截时，在文件上右键并选择“打开”。</li>
            <li>完成后重启 SillyTavern。</li>
          </ol>
        </article>
        <article class="install-card">
          <div class="install-card__title"><el-icon><Monitor /></el-icon><span>Windows</span></div>
          <ol>
            <li>确认已安装 Node.js 18 或更高版本，以及 SillyTavern。</li>
            <li>双击项目根目录的 <code>install-windows.cmd</code>。</li>
            <li>安装器会自动查找常见位置；找不到时粘贴 SillyTavern 的目录。</li>
            <li>完成后重启 SillyTavern。</li>
          </ol>
        </article>
      </div>
      <p class="install-note">高级用法：<code>node scripts/install-plugin.js --sillytavern-dir &lt;SillyTavern目录&gt;</code>。安装器不会覆盖已有的本机密钥或开启真实设备输出。</p>
    </section>

    <section class="section-block two-columns">
      <article class="guide-panel">
        <div class="panel-heading"><el-icon><Connection /></el-icon><h2>选择设备接入方式</h2></div>
        <div class="transport-row"><strong>BLE 直连</strong><span>设备直接连接当前电脑。无需 Wi-Fi，适合首次接入和本机使用。</span></div>
        <div class="transport-row"><strong>MQTT</strong><span>设备先完成一次 Wi-Fi 配网，再通过局域网连接本机网关。适合设备不在电脑旁的场景。</span></div>
        <p class="panel-note">同一设备任选一条已在线的路径即可使用，不要求同时连接 BLE 与 MQTT。</p>
      </article>

      <article class="guide-panel">
        <div class="panel-heading"><el-icon><VideoPlay /></el-icon><h2>开启剧情联动</h2></div>
        <ol class="compact-list">
          <li>在“设备接入”确认设备在线，并执行低风险短脉冲和停止测试。</li>
          <li>在同一页面的“剧情模型”填写自己的 API Key，选择支持 function calling 的模型。</li>
          <li>打开 SillyTavern 聊天页，完成 HUD 内的安全确认后开始对话。</li>
        </ol>
        <el-button link type="primary" @click="router.push('/setup')">打开剧情模型与联调配置</el-button>
      </article>
    </section>

    <section class="section-block">
      <div class="section-heading"><span>常见问题</span></div>
      <el-collapse class="guide-collapse">
        <el-collapse-item title="安装器找不到 SillyTavern" name="missing-st"><p>确认 SillyTavern 已解压或安装完成。再次运行安装器后，粘贴包含 <code>config.yaml</code> 或 <code>default/config.yaml</code> 的 SillyTavern 根目录。</p></el-collapse-item>
        <el-collapse-item title="设备在线但角色没有控制真机" name="model"><p>模型必须支持 function calling。请在“设备接入”的剧情模型区域保存自己的 API Key 和模型名称，并确认设备已通过低风险测试与停止测试。</p></el-collapse-item>
        <el-collapse-item title="提示“必要的提示词超过了上限大小”" name="prompt"><p>提高模型连接的上下文长度，或新建聊天后减少角色卡、世界书和旧聊天记录。设备工具会按实时状态压缩上下文，但模型本身仍需要足够的可用上下文。</p></el-collapse-item>
        <el-collapse-item title="需要立即停止输出" name="stop"><p>优先使用聊天页 HUD 或控制终端中的“停止全部”入口。停止指令不依赖模型生成，会直接由本地控制端处理。</p></el-collapse-item>
      </el-collapse>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { Connection, Monitor, Operation, Reading, VideoPlay } from '@element-plus/icons-vue'

const router = useRouter()
const steps = [
  { index: '01', title: '启动控制终端', description: '打开控制终端，确认本机服务正常运行。', action: '前往首页', path: '/home', icon: Monitor },
  { index: '02', title: '接入真机', description: '选择 BLE 或 MQTT，让设备显示为在线。', action: '开始接入', path: '/setup', icon: Connection },
  { index: '03', title: '低风险验证', description: '确认短脉冲与停止都能正常执行。', action: '打开联调', path: '/setup', icon: Operation },
  { index: '04', title: '配置剧情模型', description: '填写自己的 API Key，并选择支持工具调用的模型。', action: '配置模型', path: '/setup', icon: Reading },
  { index: '05', title: '开始剧情', description: '重启酒馆后，在聊天页使用 HUD 和角色对话。', action: '查看设备状态', path: '/devices', icon: VideoPlay },
]
</script>

<style scoped>
.guide-page { max-width: 1120px; margin: 0 auto; padding: 8px 4px 28px; color: #263342; }
.guide-hero { display: flex; align-items: end; justify-content: space-between; gap: 24px; padding: 28px 30px; border: 1px solid #d6e5e8; border-radius: 8px; background: linear-gradient(135deg, #f8ffff 0%, #edf8f4 58%, #f7fbff 100%); box-shadow: 0 14px 35px rgba(33, 91, 91, .08); }
.eyebrow { margin: 0 0 8px; color: #258174; font-size: 12px; font-weight: 700; letter-spacing: 1px; }
.guide-hero h1 { margin: 0; font-size: 28px; line-height: 1.2; color: #173b43; }
.guide-hero p { max-width: 660px; margin: 10px 0 0; color: #527078; font-size: 14px; line-height: 1.75; }
.hero-actions { display: flex; gap: 10px; flex-shrink: 0; }
.safety-alert { margin-top: 16px; }
.section-block { margin-top: 26px; }
.section-heading { display: flex; align-items: baseline; gap: 12px; margin: 0 0 12px; }
.section-heading span { font-size: 17px; font-weight: 700; color: #233a45; }
.section-heading small { color: #73838a; font-size: 13px; line-height: 1.5; }
.flow-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.flow-card { position: relative; min-height: 190px; padding: 20px 16px 16px; border: 1px solid #dfe9ea; border-radius: 8px; background: #fff; box-shadow: 0 7px 18px rgba(34, 62, 73, .045); }
.flow-card > .el-icon { margin-bottom: 14px; font-size: 25px; color: #258174; }
.flow-index { position: absolute; top: 13px; right: 14px; color: #9cb1b5; font: 700 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
.flow-card h2 { margin: 0 0 7px; font-size: 15px; color: #243b45; }
.flow-card p { min-height: 58px; margin: 0; color: #60757d; font-size: 13px; line-height: 1.55; }
.flow-card .el-button { padding: 0; font-size: 13px; }
.install-grid, .two-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.install-card, .guide-panel { border: 1px solid #dfe9ea; border-radius: 8px; background: #fff; box-shadow: 0 7px 18px rgba(34, 62, 73, .045); }
.install-card { padding: 20px 22px; }
.install-card__title, .panel-heading { display: flex; align-items: center; gap: 9px; color: #214650; }
.install-card__title { font-weight: 700; font-size: 16px; }
.install-card__title .el-icon, .panel-heading .el-icon { color: #258174; font-size: 20px; }
.install-card ol, .compact-list { margin: 14px 0 0 20px; padding: 0; color: #536b73; font-size: 13px; line-height: 1.8; }
.install-card code, .install-note code, .guide-collapse code { padding: 1px 5px; border-radius: 3px; background: #edf5f4; color: #15675d; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .92em; overflow-wrap: anywhere; }
.install-note { margin: 10px 0 0; color: #6a8086; font-size: 12px; line-height: 1.6; }
.guide-panel { padding: 20px 22px; }
.panel-heading h2 { margin: 0; font-size: 16px; }
.transport-row { display: grid; grid-template-columns: 82px 1fr; gap: 12px; padding: 13px 0; border-bottom: 1px solid #edf1f2; color: #597078; font-size: 13px; line-height: 1.65; }
.transport-row strong { color: #24766b; }
.panel-note { margin: 14px 0 0; color: #71858a; font-size: 12px; line-height: 1.6; }
.guide-panel .el-button { margin-top: 14px; padding: 0; }
.guide-collapse { border: 1px solid #dfe9ea; border-radius: 8px; background: #fff; padding: 0 18px; }
.guide-collapse p { margin: 0; color: #5e7279; font-size: 13px; line-height: 1.75; }
@media (max-width: 1024px) { .flow-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 720px) { .guide-page { padding: 0 12px 24px; } .guide-hero { align-items: flex-start; flex-direction: column; padding: 22px 20px; } .hero-actions { width: 100%; } .hero-actions .el-button { flex: 1; } .guide-hero h1 { font-size: 24px; } .section-heading { align-items: flex-start; flex-direction: column; gap: 4px; } .flow-grid, .install-grid, .two-columns { grid-template-columns: 1fr; } .flow-card { min-height: auto; } .flow-card p { min-height: 0; } }
</style>

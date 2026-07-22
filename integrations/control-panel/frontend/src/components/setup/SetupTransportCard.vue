<template>
  <article class="console-card console-card--transport">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">ACCESS METHODS</div>
        <h2>选择接入方式</h2>
      </div>
      <el-tag effect="plain" round>任选其一</el-tag>
    </div>
    <div class="transport-row">
      <strong>BLE 直连</strong>
      <span>设备直接连接当前电脑。无需 Wi-Fi，适合首次接入和本机使用。</span>
    </div>
    <div class="transport-row">
      <strong>MQTT</strong>
      <span>设备先完成一次 Wi-Fi 配网，再通过局域网连接本机网关。适合设备不在电脑旁的场景。</span>
    </div>
    <p class="transport-note">同一设备任选一条已在线的路径即可使用，不要求同时连接 BLE 与 MQTT。</p>
  </article>
</template>

<style scoped>
.console-card--transport { padding: 24px 26px 22px; }
.transport-row {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 12px;
  padding: 14px 0;
  border-bottom: 1px solid rgba(107, 133, 140, 0.18);
  color: #4d626a;
  font-size: 13px;
  line-height: 1.65;
}
.transport-row:last-of-type { border-bottom: 0; }
.transport-row strong { color: #1c8a7e; font-weight: 650; }
.transport-note { margin: 14px 0 0; color: #6a8086; font-size: 12px; line-height: 1.6; }
</style>

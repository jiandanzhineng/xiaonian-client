<template>
  <section class="console-card console-card--flow">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">USER JOURNEY</div>
        <h2>使用旅程</h2>
      </div>
      <el-tag effect="plain" round>共 5 步</el-tag>
    </div>
    <ol class="flow-list">
      <li
        v-for="(step, idx) in steps"
        :key="step.title"
        class="flow-step"
        :data-state="stepState(idx)"
      >
        <div class="flow-step__index">{{ String(idx + 1).padStart(2, '0') }}</div>
        <div class="flow-step__body">
          <h3>{{ step.title }}</h3>
          <p>{{ step.description }}</p>
        </div>
        <el-icon class="flow-step__icon"><component :is="step.icon" /></el-icon>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Monitor, Connection, Operation, Reading, VideoPlay } from '@element-plus/icons-vue'

const props = withDefaults(defineProps<{ currentStep?: number }>(), { currentStep: -1 })

const steps = [
  { title: '启动控制终端', description: '本服务已就绪，按下方「当前状态」继续。', icon: Monitor },
  { title: '接入真机',     description: '选择 BLE 或 MQTT，让设备显示为在线。', icon: Connection },
  { title: '低风险验证',   description: '执行短脉冲和停止测试，确认控制链路。', icon: Operation },
  { title: '配置剧情模型', description: '填写 API Key，选择支持 function calling 的模型。', icon: Reading },
  { title: '开始剧情',     description: '重启酒馆后，在聊天页使用 HUD 和角色对话。', icon: VideoPlay },
]

const stateList = computed(() => steps.map((_, idx) => {
  if (props.currentStep < 0) return 'pending'
  if (idx < props.currentStep) return 'done'
  if (idx === props.currentStep) return 'active'
  return 'pending'
}))

function stepState(idx: number): 'done' | 'active' | 'pending' {
  return stateList.value[idx] as 'done' | 'active' | 'pending'
}
</script>

<style scoped>
.console-card--flow { padding: 24px 26px 26px; }
.console-card--flow .flow-list {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin: 18px 0 0;
  padding: 0;
  list-style: none;
}
.flow-step {
  position: relative;
  padding: 18px 16px 16px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.32);
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  box-shadow: 0 8px 22px rgba(34, 62, 73, 0.05), inset 0 1px rgba(255, 255, 255, 0.78);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 142px;
  transition: background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}
.flow-step[data-state='active'] {
  background: linear-gradient(150deg, rgba(8, 123, 117, 0.12), rgba(8, 123, 117, 0.04));
  border-color: rgba(8, 123, 117, 0.45);
  box-shadow: 0 12px 28px rgba(8, 105, 99, 0.14), inset 0 1px rgba(255, 255, 255, 0.88);
}
.flow-step[data-state='done'] {
  background: rgba(255, 255, 255, 0.5);
  border-color: rgba(255, 255, 255, 0.92);
}
.flow-step__index {
  color: #0b8b7e;
  font: 700 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 1px;
}
.flow-step[data-state='pending'] .flow-step__index { color: #9bb1b7; }
.flow-step__body h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 650;
  color: #1c343d;
}
.flow-step__body p {
  margin: 0;
  color: #4d626a;
  font-size: 12px;
  line-height: 1.55;
}
.flow-step__icon {
  position: absolute;
  top: 16px;
  right: 14px;
  color: #1c8a7e;
  font-size: 19px;
}
.flow-step[data-state='pending'] .flow-step__icon { color: #b3c4c9; }

@media (max-width: 1024px) {
  .console-card--flow .flow-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .console-card--flow .flow-list { grid-template-columns: 1fr; }
}
</style>

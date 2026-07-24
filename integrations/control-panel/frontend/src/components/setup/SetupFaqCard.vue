<template>
  <section class="console-card console-card--faq">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">FAQ</div>
        <h2>常见问题</h2>
      </div>
      <el-tag effect="plain" round>展开</el-tag>
    </div>
    <el-collapse v-model="activeNames" class="setup-faq">
      <el-collapse-item v-for="item in faqs" :key="item.name" :title="item.title" :name="item.name">
        <div v-html="item.body" />
      </el-collapse-item>
    </el-collapse>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const activeNames = ref<string[]>([])

const faqs = [
  {
    name: 'open-st-order',
    title: '为什么不能一上来就打开酒馆',
    body: '首次使用要先把本地桥接插件部署到 SillyTavern，再启动或重启酒馆。只有插件在线后，酒馆聊天页 HUD 才能读取真机输出状态；否则“打开酒馆”只是打开普通网页，设备不会被桥接。',
  },
  {
    name: 'two-modes',
    title: '普通对话和「玩一玩」有什么区别',
    body: '普通对话/自动闭环由 AI NPC 自主导演，模型可以临场决定规则和 strength 档位，并同步调用真机输出。手动点击「玩一玩」后，本地玩法引擎接管真机，AI 只根据阶段、体感信号和真实输出写剧情，不再改写本地玩法规则。',
  },
  {
    name: 'missing-st',
    title: '安装器找不到 SillyTavern 怎么办',
    body: '请确认 SillyTavern 已解压或安装完成。再次运行安装器后，粘贴包含 <code>config.yaml</code> 或 <code>default/config.yaml</code> 的 SillyTavern 根目录即可继续。',
  },
  {
    name: 'model',
    title: '设备已上线，但角色没有动作',
    body: '请确认您使用的模型支持 function calling。在「剧情模型」区域填写并保存您的 API Key 与模型名称，并确认设备已通过试运行与急停测试。',
  },
  {
    name: 'prompt',
    title: '提示词超出模型上限怎么办',
    body: '请提高模型的上下文长度，或新建聊天后精简角色卡、世界书与历史记录。设备工具会按实时状态压缩上下文，但模型本身仍需具备足够的可用上下文。',
  },
  {
    name: 'stop',
    title: '如何立即停止设备输出',
    body: '请优先使用聊天页 HUD 或控制终端中的「停止全部」入口。停止指令不依赖模型生成，将由本地控制端直接下发到设备。',
  },
]
</script>

<style scoped>
.console-card--faq { padding: var(--s-6); }
.console-card--faq h2 {
  margin: var(--s-1) 0 0;
  font-size: var(--t-title);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  letter-spacing: -.01em;
  color: var(--ink);
}
.setup-faq {
  margin-top: 14px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.28);
  backdrop-filter: blur(14px) saturate(1.25);
  -webkit-backdrop-filter: blur(14px) saturate(1.25);
  padding: 0 18px;
}
.setup-faq :deep(.el-collapse-item__header) {
  font-size: var(--t-title-sm);
  font-weight: var(--fw-title);
  color: #1c343d;
  border-bottom: 1px solid rgba(107, 133, 140, 0.12);
}
.setup-faq :deep(.el-collapse-item__content) {
  color: #4d626a;
  font-size: var(--t-body-sm);
  line-height: var(--lh-body);
}
.setup-faq :deep(.el-collapse-item__wrap) { border-bottom: 1px solid rgba(107, 133, 140, 0.12); }
.setup-faq :deep(.el-collapse-item:last-child .el-collapse-item__wrap) { border-bottom: 0; }
.setup-faq code {
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(237, 245, 244, 0.85);
  color: #15675d;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.92em;
}
</style>

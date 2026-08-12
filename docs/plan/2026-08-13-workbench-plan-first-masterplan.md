# 小念工作台 Plan-First 总蓝图

状态：2026-08-13。本文是 GDDZ 后续工作台重构的计划优先总图，用来阻止继续
“小修小补、追着截图症状跑”。它是实施路线和验收门槛，不是完成声明。任何
后续代码切片若偏离本文，必须先更新本文和对应 ledger，再实施。

## 1. 为什么本轮必须先停下来规划

当前问题不再是某一个按钮、标签、卡片或折叠层不好看，而是用户已经连续指出同一类
系统性缺陷：职责重叠、功能被拆散、状态太多但没有焦点、空间利用率低、时间线不够像
真实创作工具、设备和通道层级不自然、专业参数压迫普通用户、组件库只变成装饰、改动
像牙膏一样只回应最新一句。继续只修“版本待接”“某个按钮太大”“某条文案不顺”会让
工作台继续水多加面、面多加水。

因此后续不再把一个截图症状当成完整任务。每个实施块必须消灭一个缺陷类别，至少同时
覆盖主工作台和一个相邻表面，并写清它保护的对象模型、权威状态、用户动作、视觉层级和
验证证据。小切片仍然可以小，但切片必须来自整块战役，不能孤立漂移。

## 2. 本轮证据输入

本轮已重新读取 `AGENTS.md`、完整需求宪章、长期行动计划、product roadmap、
managed-delivery ledger、quality-decay ledger、verification matrix、Signal Loom
设计系统和 `ui-ux-pro-max` 技能文件。当前分支是 `GDDZ`，基线回滚点是
`8d62bfc`，未跟踪 `tmp/` 不属于本轮。

`ui-ux-pro-max` 查询 `creative timeline project version save restore undo history toolbar`
没有命中，不能假装数据库给了具体方案。采用的规则是技能默认和后续宽泛查询结果：
可见焦点、键盘可达、成功反馈、错误恢复、禁用状态真诚、输入必须有标签、撤销支持、
状态保存、无横向滚动、移动优先、触控目标和响应式可读。

设计系统查询 `professional creator workspace project versions timeline command toolbar dense`
给出了 Soft UI、粉色创作者色、状态反馈和高密度工作台方向。采纳的是柔和层级、状态反馈
和紧凑信息密度；拒绝 Portfolio Grid、营销 CTA、全等宽 JetBrains 默认和作品集/落地页
结构。

Aceternity registry 已按 offset `0`、`100`、`200` 扫完 `276` 项。可转译的是 bento
父子层级、tabs/active capsule、input/label、file-upload、focus-cards、timeline、lens、
background-lines/noise、draggable-card、stateful-button、loader、folder-with-files、
dynamic-island 状态胶囊和 empty-state 的空态指引。拒绝直接导入 React/Tailwind/Radix/
Motion 代码、营销区块、pricing/login/newsletter/testimonial、无限 marquee、高 GPU shader、
巨大上传板、hover-only 发现和组件展柜。

2026-08-13 用户提供的桌面深度研究报告已作为参考输入读取。该报告不替代仓库事实源，且其中
关于外部闭源软件、学术资料、前沿工具和性能机制的内容都先按“研究候选 / 需核验”处理。
本轮只吸收可落地原则：先收敛实现模型与心智模型的翻译关系；单一真相源先于保存版本；
时间、素材引用、连接图、undo 语义、吸附引导和预演目标不能散落在 UI 里；触觉渲染、
节点式协议翻译和 CRDT 是后续研究入口，不是已实现项目事实。

代码快速核验结果也支持这一方向：`SceneProjectPanel.vue` 当前同时存在 `trackMatrixRows`
和 `timelineRows` 两套可见轨道投影，时间和数值处理仍分散在多处 `Math.round`，预演目标
列表存在 `slice(0, 12)` 的静默截断风险。这些不是立即判错的运行缺陷，但它们说明继续先做
版本按钮会把尚未收敛的状态保存下来。后续顺序必须从模型地基开始。

## 3. 真实用户会话脚本

最短真实会话不是“打开页面看所有功能”，而是：

用户打开小念，默认看到小念对话和工作状态。进入 `工作区` 后，第一眼确认当前不输出设备、
安全状态、模型是否可用、哪些设备实例可参与、当前总倒计时和下一步能做什么。用户从
紧凑 `波形池` 看到多个有微缩波形、体感、时长和来源的素材小卡，点击或拖拽一个或多个
素材到某台具体设备的某条通道轨道。时间线显示片段位置、起点、持续时间、循环、叠加关系、
播放头和倒计时关系。用户拖动片段本体改起点，拉边界改时长，叠加第二段，必要时在外层
当前值控件直接输入精确值。用户按 `编排检查` 做不输出设备的虚拟预演，能看到进度、阻断、
最终归零和撤销/重做。若模型、设备、安全或素材有问题，小念在同一任务语境里解释原因并
给出修复入口；修复后回到原轨道和原片段。用户可以保存一个本地版本，之后恢复或对比，不
会误以为这是硬件回滚或云同步。

这个会话必须在一个工作台里自然成立。若用户需要去设备页记设备状态、去设置页找模型、
去另一个 Pulse/YCY 工具执行、去右侧大表格理解某条轨道，或只能通过大量数字框完成主要
动作，则本轮设计失败。

## 4. 唯一对象模型

后续工作台以 `xiaonian.workbench.project.v1` 作为可见产品模型方向。现有
`xiaonian.waveform-project.v1` 和 `xiaonian.scene-project.v2` 是底座证据，但可见工作台
需要一个更完整的项目级真相源。

| 对象 | 权威含义 | UI 所在 | 不允许退化 |
| --- | --- | --- | --- |
| `Project` | 一个可保存、可恢复、可导入导出的本地工作台工程 | 时间线工具栏与项目状态层 | 只做 disabled 占位、把保存当浏览器缓存假装完成 |
| `MaterialRecord` | 波形、导入文件、录制动作、生成草稿或收藏的统一素材记录 | `波形池` | `图库`、Pulse/YCY 重复工作台、只显示数量 |
| `DeviceSlot` | 一个具体设备实例槽，例如 `DG-Lab #1`、`YCY EMS #2`、`CUNZHI01 #1` | 设备谱头和时间线父模块 | 品牌级计数、设备候选、设备叫素材 |
| `CapabilityLane` | 设备实例下的 A/B、电机 A/B/C、泵、震动、压力、game-mode 等真实能力轨 | 设备模块内的轨道 | 每个字段一行、全局 A/B 一把梭、通道开关藏在右侧 |
| `Clip/Region` | 轨道上的可拖拽、可缩放、可循环片段 | 中央时间线 | 黑盒播放按钮、列表播放、只靠数字框 |
| `PlayheadPreview` | 不输出设备的预演、阻断、进度和最终虚拟归零 | 时间线舞台和检查区 | 假硬件回读、预演和真实输出混写 |
| `SelectionLens` | 选中片段/轨道/设备的放大镜和局部编辑 | 右侧检查器 | 全局设置板、协议参数管理页、AI 评论堆 |
| `RoutingTranslation` | 把项目翻译到 DG-Lab/YCY/CUNZHI01 能力合同 | 同面翻译与高级诊断 | 第二控制页、品牌页、隐藏官方能力 |
| `RepairContext` | 小念解释阻断、携带对象锚点并返回原任务 | 小念对话与工作台胶囊 | 自动发送、跨页丢上下文、泛泛提示 |

对象模型还必须守住一个翻译边界：实现模型可以有协议、时间单位、设备 endpoint、调度器、
租约、readback 和 adapter；呈现模型只能先给用户看“设备盒子、波形积木、时间线桌面、
起点、长度、循环、强弱、阻断和修复”。如果 Hz/ms/us、采样、endpoint、profile、driver
或内部 key 成为默认操作语言，就是实现模型漏出。实现模型可以在同面翻译层出现，但必须
作为校准证据，而不是用户完成任务的入口。

## 5. 首屏信息架构

后续工作台首屏采用一个竖向任务脊柱，而不是多个同级大卡片。

第一层是全局高级判断条。它始终服务安全、STOP、输出、控制权、模型和链路，不进入素材、
片段或模板编辑。它必须紧凑，不能成为大卡片，也不能在设置页复制第二套。

第二层是功能型小念 Hero。它不是营销大标题，而是当前任务焦点：小念一句判断、下一步、
当前轨道、设备/波形/阻断/倒计时摘要和 `问小念`。它不拥有撤销/版本、不拥有设备授权细节、
不拥有完整素材库。

第三层是时间线舞台。`波形池` 是舞台上沿的紧凑素材 rail；时间线是核心；设备实例是父模块；
能力轨是设备模块里的孩子；片段是用户直接操作的对象；播放头和预演状态必须在舞台里。

第四层是选中对象检查器。默认只显示用户刚选中的对象镜片和当前值控件；协议翻译、阻断、
档位库、来源溯源、版本说明按当前对象原位展开。右侧永远不是第二工作台。

## 6. 交互原则

直接操纵优先。拖入、移动、叠加、拉长、裁剪、循环范围、排序、选择和启用轨道都先通过
可见对象、轨道、手柄、当前值控件完成。按钮只做命令、辅助、键盘替代或精确微调，不做
普通用户的主空间/时间编辑方式。

当前值外露。任何常用值控件外层必须显示当前值、单位、可编辑输入和微调能力；展开层只
管理常用档位、收藏、解释和范围。不能把一堆 1 秒/2 秒/3 秒按钮铺出来，也不能把专业参数
全塞进默认数字框。

折叠仍可识别。折叠的素材、设备、通道、模板和版本都必须保留缩略图、当前值、单位、标签、
来源、阻断或预览。只显示数量或空摘要是失败。

小白友好不是砍能力。简洁来自对象组织和渐进披露，不来自删掉官方通道、减少档位、隐藏
多设备、多实例、多通道、导入导出、回读、版本或修复。

状态不跨页记忆。模型未配置、设备未连接、安全未确认、素材缺失、通道阻断、CUNZHI01 证据
不足等都必须在消费该状态的地方投影，并给出精确修复入口和返回路径。

## 7. 第一批成块实施战役

### Block 0：单一真相源与时间/引用/连接地基

目标：先修工作台骨架，再谈保存版本。当前不能让 `trackMatrixRows` 与 `timelineRows`
继续像两套轨道事实源各自派生 UI，也不能让时间归一化、素材引用、clip 实例、吸附优先级、
预演目标截断和 undo 语义继续散落在组件里。Block 0 要把“实现模型漏出”变成可测的反例。

首个生产 seam：`SceneProjectPanel.vue` 的 `trackMatrixRows` / `timelineRows` 派生关系、
`frontend/src/waveformProjectDraft.mjs` 的 track edit / clip edit helpers、后续共享 time
normalization helper、layout contracts 和 waveform draft tests。

验收：`timelineRows` 必须由唯一轨道真相源派生，不能独立重建第二套语义；分组 key 使用稳定
slot/endpoint/channel identity，而不是可变 label；时间归一化集中到一个 helper，显示层只做
格式化；clip 明确素材引用与实例 override/frozen 语义；吸附优先级和网格吸附反馈可见；预演
目标超过上限时必须显示“还有 N 个目标”或展开入口，不能静默截断。该块只做模型与合同，不触碰
硬件。

### Block A：项目版本骨架

目标：把 `版本待接` 从假占位升级为真实本地项目快照入口，同时定义工作台项目模型、序列化、
恢复、版本列表、草稿脏状态、导入导出预留和迁移版本。该块不碰硬件，不声称云同步。
Block A 依赖 Block 0 的最小合同；否则版本系统只是在保存尚未收敛的 UI 状态。

首个生产 seam：`SceneProjectPanel.vue` 的 `snapshotWorkspaceState()` / `restoreWorkspaceSnapshot()`、
工作台 toolbar、localStorage 或后续 backend 项目存储边界、`tests/frontend/waveformProjectDraft.test.mjs`
和 browser verifier。

验收：用户能保存当前工程版本、看到版本名/时间/变更摘要、恢复到某个版本、撤销恢复动作、
刷新后版本仍在；版本不包含 token、物理设备 ID、聊天隐私或硬件授权；手机端不显示假占位；
保存失败有原因和恢复路径。

### Block B：统一素材库与来源合并

目标：把默认波形、DG-Lab Pulse 文件、YCY 录制动作、未来生成素材和收藏统一成
`MaterialRecord`。导入文件和录制动作只是来源适配器，不是独立工作台。补来源溯源、
payload 存储、预览、隐藏/恢复、删除历史、去重审核和项目迁移。

首个生产 seam：`waveformProjectDraft.mjs` material identity、`SceneProjectPanel.vue`
波形池、嵌入式 `WaveformStudio` / `DglabPulseReplayStudio` / `YcyReplayStudio` intake-only 边界。

验收：新导入/录制素材进入同一池；同形重复提示不会自动误删；用户能审查合并、保留来源、
恢复删除；折叠小卡仍显示缩略波形、体感、时长、质量、来源和当前轨道关系。

### Block C：时间线舞台整体重排

目标：一次性解决“全页臃肿、像浏览器堆卡、主画面不眼前一亮”的缺陷。不是换皮，而是让
时间线成为真正舞台，素材池、设备谱头、模板和检查器都服务它。引入粉色/深色/Fira 只作为
选中态、数值和截图级秩序候选，不减少功能。

首个生产 seam：`SceneProjectPanel.vue` `timeline-theater` 结构、`workspace.css` 空间预算、
browser verifier 的首屏几何/文本/对象可见性。

验收：1440 和 1920 宽度下中央时间线显著支配；320/375 下仍可见全局判断、波形池、至少一台
设备和一条真实通道轨；不靠隐藏标题、横向滚动、巨大卡片、重复按钮或压缩到看不清通过。

### Block D：设备实例与能力轨完整化

目标：把 DG-Lab、YCY EMS、YCY 杯体、YCY 灌肠机、CUNZHI01 都按具体设备实例加减，而不是
品牌计数或候选词。每台 DG-Lab/YCY EMS 有独立 A/B；YCY 杯体保留已证明 A/B/C 马达；YCY
灌肠机按代际能力显示泵/压力/电量；CUNZHI01 保持电输出、震动、括约肌压力、踮脚压力和
game-mode 分离。

首个生产 seam：`scene-project.v2` device slot / endpoint schema、timeline rows、capability
matrix docs、虚拟 runner。

验收：一台 DG-Lab + 一台 YCY 任意设备 + 一台 CUNZHI01 可以同页编排；多台同品牌实例不混；
A/B 或 typed 通道能独立素材、起点、持续、循环、倒计时和阻断；缺证据能力显示 blocked 而不
消失。

### Block E：片段编辑、叠加和预演闭环

目标：把时间线从“能拖一点”推进到像创作工具一样自然。每条轨可以多个片段；多个片段可
叠加、错开、复制、拆分、删除、撤销；冲突/重叠策略可见；预演显示播放头、虚拟目标状态、
阻断、停止和最终虚拟归零。

首个生产 seam：clip event model、pointer drag/resize、keyboard alternatives、selected-object
lens、virtual preview runner。

验收：不用 `前移/后移/缩短/拉长` 主按钮也能完成普通编辑；所有变化立即更新时间线、镜片、
当前值和撤销历史；预演永远不输出设备。

### Block F：小念修复与设置投影收敛

目标：让小念对话、全局条、设置和工作区形成同源修复闭环。设置不复制高级判断；模型配置、
设备授权、安全限制和诊断各有权威位置，但任务处显示准确 blocker 并返回原对象。

首个生产 seam：`WorkspaceView` handoff context、`CompanionView` repair capsule、
`SettingsView` section deep link、global status strip。

验收：点击 blocker 后进入正确修复位置；修复后返回原轨道/片段；不会自动发送模型消息、
不会启动预演、不会触碰硬件。

### Block G：全局桌宠与工作台能力对齐

目标：桌宠是系统级独立悬浮球，不在主客户端内。桌宠只投影状态、对话、STOP 和安全可逆
快捷动作；完整编辑回到客户端。球体移动、直径、卡片尺寸、边界缩放、多屏/DPI、位置恢复
和角色构图稳定继续推进。

首个生产 seam：Electron pet window geometry、pet preferences、main-client handoff。

验收：球体可到达完整工作区，尺寸和卡片边界直接可调，主窗口最小化不影响桌宠，展开卡片
不再出现重复大头图标或空右侧。

## 8. 实施顺序和停止小补丁规则

后续默认顺序是 Block 0、Block A、Block B、Block C、Block D、Block E、Block F、Block G。只有安全、
隐私、硬件 fail-open、构建阻断或用户明确重新排序时才插队。

每个 Block 必须先写 `Before Action` 质量台账，再做代码。每个 Block 至少有一个静态合同、
一个模型/单元测试、一个真实浏览器或 Electron 证据和一次 hostile diff review。UI Block
必须再次运行 `ui-ux-pro-max` 与 Aceternity breadth 证据，并把采用/拒绝写入质量台账。

禁止把以下动作单独当成完成：改一个按钮文案、把一个卡片缩小、把某个标签隐藏、加一个折叠、
换一套颜色、加一个组件库效果、只让截图露出一点时间线、只跑构建、只跑单宽度浏览器检查。
这些只能是 Block 内部步骤，不能成为独立产品进度总结。

## 9. 验收语言

本文当前证据等级是 `implemented`：蓝图存在，要求被写入 durable docs。它不表示工作台完成。
后续代码块即使达到 `mock-tested`，也只能说明对应合同在模拟或浏览器中被证明。真实硬件输出
保持 `blocked`，除非用户在本轮单独授权具体设备、具体输出范围，并满足同次命令、目标读回、
自动停止读回和最终全零读回。

## 10. 下一步

当前进度更新：Block 0 的首个模型收敛切片已经达到 focused `mock-tested`，可见时间线行
由 `trackMatrixRows` 派生，稳定 slot identity 分组，预演目标不再静默截断，并集中了一批
时间归一化路径。Block A 的本地项目版本地基也已经达到 focused `mock-tested`：`版本待接`
假占位被替换为同时间线工具栏内的本地版本面板，支持 allow-listed 快照、保存、列表、恢复、
恢复撤销、刷新持久和敏感字段拒绝。不要把这扩大解释为云同步、CRDT、文件导入导出、backend
项目库、packaged/native 持久化、真实用户接受或硬件回滚/readback。

下一步不是继续零散修 UI，也不是再点亮一个孤立按钮，而是进入 Block B：统一素材库与来源合并。
Block B 的第一版应先写反例，证明默认波形、DG-Lab Pulse 文件、YCY 录制动作、收藏和未来生成
素材不能继续长成 source-shaped 重复工作台；折叠素材卡不能只显示数量；删除/隐藏/恢复素材不能
静默改写已经放到时间线上的 clip；同形重复不能自动误删。反例存在后，再按最小安全 seam 收敛
`MaterialRecord` 身份、payload/来源、重复提示、恢复历史和真实工作区浏览器证据。

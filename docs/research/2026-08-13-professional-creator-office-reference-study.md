# 专业创作与 Office 级生产力软件研究转化台账

状态：2026-08-13 `implemented` 研究转化记录。它把用户此前提供的 Premiere Pro、
Final Cut Pro、GarageBand、FL Studio 分析，以及最新指出的 Microsoft Office 全家桶
参考缺口，转成小念 GDDZ 工作台的长期产品规则。本文不是对外宣传稿，也不是证明小念
已经达到这些软件水准；所有生产 UI、性能、真实用户和硬件能力仍以验证矩阵证据为准。

## 资料边界

优先使用官方资料或高信号资料。已纳入的官方参考包括：Apple Final Cut Pro User Guide
中的 Magnetic Timeline、界面、Timeline Index 与 Inspector 说明；Adobe Premiere Pro
Help 中的 Project Panel Icon/Freeform View、Team Projects/Productions 和 Mercury GPU
renderer 资料；Apple GarageBand User Guide 中的 tracks、regions、loops、control bar
与 Smart Controls；Image-Line FL Studio Manual 中的 Channel Rack、Playlist 和 Pattern
Clip；Microsoft Fluent 2、Fluent UI、Office Ribbon、Ribbon customization、Quick Access
Toolbar 的 Undo/Redo 说明，以及 Microsoft CommandBar 对父级内容命令面的定义。

本轮已记录的官方/高信号入口包括：

- Apple Final Cut Pro: <https://support.apple.com/guide/final-cut-pro/intro-to-the-magnetic-timeline-verb8fcfc133/mac>
- Apple Final Cut Pro interface: <https://support.apple.com/guide/final-cut-pro/final-cut-pro-interface-ver92bd100a/mac>
- Apple Final Cut Pro inspectors: <https://support.apple.com/guide/final-cut-pro/ver15f87af2/mac>
- Apple GarageBand Mac guide: <https://support.apple.com/guide/garageband/welcome/mac>
- Apple GarageBand regions example: <https://support.apple.com/guide/garageband-ipad/edit-regions-chsec12c15d/ipados>
- Adobe Premiere Project panel Freeform View: <https://helpx.adobe.com/premiere/desktop/get-started/customize-the-project-panel/customization-options-for-the-project-panel.html>
- Adobe Premiere Project locking: <https://helpx.adobe.com/premiere/desktop/organize-media/create-projects/project-locking-with-multiple-open-projects.html>
- Adobe Premiere Team Projects: <https://helpx.adobe.com/premiere/desktop/collaborate-with-others/collaborate-using-team-projects/collaboration-using-team-projects.html>
- Adobe Team Projects vs Productions: <https://helpx.adobe.com/premiere/desktop/collaborate-with-others/collaborate-using-team-projects/when-to-use-team-projects-and-when-to-use-productions.html>
- Image-Line FL Studio Channel Rack: <https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/channelrack.htm>
- Image-Line FL Studio Playlist: <https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/playlist.htm>
- Image-Line FL Studio Pattern Clips: <https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/playlist_patterns.htm>
- Microsoft Fluent Button guidance: <https://fluent2.microsoft.design/components/web/react/core/button/usage>
- Microsoft Office Ribbon customization: <https://support.microsoft.com/en-us/office/customize-the-ribbon-in-office-00f24ca7-6021-48d3-9514-a31a460ecb31>
- Microsoft Quick Access Toolbar: <https://support.microsoft.com/en-us/office/customize-the-quick-access-toolbar-43fff1c9-ebc4-4963-bdbd-c2b6b0739e52>

用户或朋友提供的长文、热血稿、官方声明式文案和第三方教程只作为灵感与研究线索。它们
可以帮助我们命名问题和提高目标，但不能直接成为产品事实、性能数字、行业第一声明或
交付证据。任何竞品百分比、团队故事、工程实现细节、用户研究数字和插件生态结论，都要
先回到官方来源、当前仓库可复现脚本或真实用户研究。

## 深研门槛

后续不能再把“参考专业软件”理解成看几张截图、抄几个控件或列几个功能。每一个标杆对象
都要按 `为什么这样设计` 来研究：当时产品要解决什么用户痛点，架构师或设计师在访谈中
如何解释取舍，官方手册如何组织用户学习路径，书籍如何抽象交互心理，用户社区争议暴露
了什么反例，这些内容如何转成小念的对象模型、命令架构、状态反馈和验收测试。

需要长期阅读和摘录的资料类型包括：官方用户指南、开发者文档、架构师/设计师访谈、
产品发布或大会演讲、设计博客、训练课程目录、用户迁移争议、经典交互设计书籍和真实
用户使用记录。书籍和访谈只做观点抽象与短摘录定位，不复制长段内容。每条采用结论必须
写出“原始意图 -> 小念转译 -> 反例/拒绝项 -> 最小验证实验”，否则只能算素材，不能算
设计依据。

重点研读队列包括：Randy Ubillos、Michael Wohl 等围绕 Final Cut Pro 和 Magnetic
Timeline 的访谈与课程；Jensen Harris 关于 Office Ribbon 的系列文章、演讲和原型故事；
Adobe 对 Productions、Team Projects、Mercury/面板工作流的官方资料；Apple 对
GarageBand tracks、regions、loops 和 Smart Controls 的官方资料；Image-Line 对 FL
Studio Browser、Channel Rack、Playlist、Pattern Clip 的手册；以及《About Face》、
《Designing Creative Tools》、《Designing with the Mind in Mind》、《Don't Make Me
Think》这类用于理解认知负荷、可发现性、控制感、反馈和熟练感的书。书名进入阅读队列
不等于小念已经吸收完成，必须在后续条目中补证据。

直觉性不是“看起来简单”。它来自对人的心理模型、注意力、记忆负担、错误恢复、控制感、
熟练感、迁移学习和安全焦虑的持续研究。小念每个关键界面都要回答：用户会凭什么猜到
这个命令在哪里；命令属于当前对象、整个工程还是全局安全；用户如何知道已经成功、失败
或可以撤销；用户犯错时如何无损返回；高手如何不被简化层阻挡；小白如何不被专业术语
压垮。答不出这些问题时，组件库再漂亮也不能进入验收。

## 可采用的产品原则

第一，数据和事件模型决定 UI 上限。FCP 的核心启发不是视觉皮肤，而是时间线关系、片段
连接、角色/索引和检查器共同维护同一编辑对象；GarageBand 和 FL Studio 的启发是用
region、loop、track、pattern、playlist 和 channel rack 把复杂能力放到用户能理解的
对象里。小念必须先保护 `素材 -> 设备实例 -> typed 能力轨 -> clip/region -> 播放头 ->
历史 -> 路由证据`，再谈视觉效果。

第二，库、画布、轨道和检查器分工清楚。素材池只供给素材和预览，不吞掉工作区；时间线
拥有时间和关系；设备实例拥有自己的子通道/typed 能力轨；检查器只编辑当前选中对象；
路由/协议翻译只把工程映射到外部设备，不再生成第二套控制页。

第三，Office 全家桶补上全局命令架构。Ribbon/command bar 的可借鉴点不是“大按钮排满”，
而是把常用命令放在稳定位置，把命令按任务分组，把上下文命令绑定到当前对象，把低频命令
收进可预测的分组，并允许用户不用查说明就猜到常用编辑命令在哪里。小念不复制 Office
皮肤，但必须学习它的命令可发现性、跨模块一致性和上下文工具纪律。

第四，撤销/重做属于工作台历史，不属于说明文案。它应出现在时间线主舞台的稳定工具栏
或标题边缘，优先靠近用户正在编辑的时间线区域；宽屏可用图标加短标签，窄屏可收成图标
按钮，但必须保留可访问名称、悬浮/长按提示和最近动作状态。它不能被夹在一段句子中间，
不能散落到右侧检查器的表单之间，也不能变成一行“文字-按钮-文字-按钮”的碎片。

第五，上下文命令跟随对象，危险命令保持全局。复制、拆分、删除、套用模板、定位轨道等
命令跟随当前片段、轨道或素材；撤销/重做、保存/版本、缩放、吸附、历史弹层属于工作台；
急停、输出安全、控制权和安全确认属于全局高级判断条。三类命令不能混在同一个视觉层级，
也不能因为空间紧张互相挤占。

第六，专业软件不是“全摊开”。Office Ribbon 可以折叠，FCP/PR/GarageBand/FL Studio 都把
当前对象和常用命令放前面，把更多细节放到上下文面板。小念的简洁必须来自对象分层、任务
分区和稳定工具栏，而不是删功能、藏关键状态、把专业数字框铺满，或把每个设备/通道做成
一行按钮。

## 小念落地合同

后续 `工作区` 必须形成一个可验证的 `工作台工具栏` 概念：它附着在时间线/波形大框的
顶部或左上边缘，服务整个工程，而不是服务某个素材卡或右侧检查器。最小内容包括撤销、
重做、保存/版本入口、时间线缩放、吸附/网格状态、历史弹层入口和当前最近动作状态；这些
命令必须使用稳定图标、短标签或响应式组合，不使用夹在正文里的文字按钮。

右侧 `选中对象镜片` 只承接当前对象的局部命令，例如当前片段的复制、拆分、删除、素材
替换、循环、起点、持续时间和协议翻译。若全局撤销/重做出现在右侧，只能作为同步状态
投影或键盘提示，不能成为唯一入口。

移动端和窄窗不能把工具栏变成隐藏横滑区。可收成一行图标按钮加一个当前动作/历史状态
胶囊，更多命令进入同一工具栏的可预测菜单；但撤销、重做、停止/安全、当前选择和一个
真实工作对象仍要可见或一键可达。图标按钮可用，但必须有可访问名称、tooltip/长按提示、
禁用原因和键盘替代；安全 STOP 不应只有图标。

## 验收阻断项

若撤销/重做夹在说明文字中，放在随机卡片里，藏在展开层，或需要用户看说明书才知道在哪，
UI 验收为 `blocked`。若全局工具栏、右侧检查器、全局高级判断条和素材池都各自出现一套
重复命令，UI 验收为 `blocked`。若为了“像 Office”做出笨重 Ribbon、巨大图标按钮排满、
占掉时间线首屏或复制 Microsoft 视觉皮肤，也同样 `blocked`。

## 后续研究任务

下一轮 UI 实现前，应把本研究转成静态合同和浏览器检查：存在稳定工作台工具栏；撤销/
重做不在正文文案中；右侧检查器不独占全局历史；安全 STOP 仍由全局高级判断条承载；
窄窗无隐藏横滑；图标按钮有可访问名称、状态、禁用原因和键盘替代。若继续做更深研究，
优先补 Microsoft Office/Fluent 的 command bar、contextual tabs、Quick Access Toolbar、
Backstage/文件流、状态栏和跨应用一致性，而不是只看剪辑/音乐类软件。

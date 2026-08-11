# Quality Decay Ledger

## 2026-08-11 Multi-Clip Timeline Direct Manipulation Slice

Base commit and rollback point: `e7139e5` (`checkpoint: preserve waveform workbench in-review state`) on branch `GDDZ`. The inherited working diff already contains the first selected-clip implementation in `SceneProjectPanel.vue`, compact preset wording/CSS and focused contract updates; untracked `tmp/` is unrelated and not touched. No physical hardware, scheduler dispatch, BLE, MQTT, firmware, independent main-client transport, credential, token, model auto-send or real-device route is authorized or edited in this slice.

### Before Action

Actual-use script: the user arranges one output-free multi-device scene on a single workbench. They click one or several waveform mini cards, drag that chosen set directly onto a concrete DG-Lab/YCY EMS electrical lane, see multiple clips occupy the same timeline lane, click the second clip and expect the right inspector to edit that clip rather than silently editing the first. They should toggle A/B or typed channel state from the device header capsule, not hunt inside `节奏与倒计时`. CUNZHI01 must remain an independent brand with distinct electrical, vibration, pressure, tiptoe and game-state lanes, and YCY cup/enema labels must name the product type/version rather than vague generation text.

False assumption being corrected: previous UI rounds treated "more features visible" as enough even when the spatial editing model was still button-like, first-clip-biased or hidden behind side panels. Correct assumption: in an NLE-style workspace the pool only supplies waveform assets, the timeline owns clip placement, a lane can own multiple clips, the selected clip is the editing owner, and right-side controls are only a compact inspector for the selected object plus low-priority summaries.

Latest commit audit: `e7139e5` is a recovery checkpoint for an in-review waveform workbench. It protects earlier work but does not prove this round's behavior. The inherited diff added `selectedClipByTrack` and selected clip styling, but browser verification still needs to falsify the dangerous path where dropping multiple waveforms creates multiple visible clips while clicking clip 2 leaves the inspector editing clip 1. The broader UI remains product-acceptance `blocked`; this slice only closes the focused direct-manipulation contract.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` and `pro-rules.md`. Ran design-system query `dense creator waveform timeline device control direct manipulation` with variance `7`, motion `5`, density `9`, plus UX query `timeline drag drop multi track dense inspector`. Adopted: direct manipulation, visible system status, current-value controls, compact dense dashboard spacing, drag feedback, focus states, no horizontal scroll, and inspector edits only the selected object. Rejected: Minimal Single Column as a production pattern, marketing hero layout, all-monospace body UI, hidden spatial commands, large detached material boards and command buttons that substitute for moving/resizing clips.

Aceternity/reference evidence carried into this round: project rules require breadth-first use as transferable principles only. Adopted families remain timeline/progress, draggable-card, stateful-button, bento parent-child hierarchy, focus-card current-object emphasis and file/material intake affordance. Rejected direct React/Tailwind/Radix/Motion imports, hover-only critical paths, infinite marquees, component-gallery surfaces, row-per-channel tables and giant drawers that push the timeline below the fold.

One-step horizon: finish the selected-clip contract, remove misleading batch-tool wording, lock out old `铺到轨道`/hidden `通道轨道` semantics in tests, tighten CUNZHI01 lane distinction and verify the browser flow where two materials dropped onto one YCY EMS B lane create two clips and inspector edits the selected second clip.

Ten-step horizon: once same-lane multi-clip editing is dependable, richer copy/duplicate/stacking, per-device A/B routing, template-to-real-timeline expansion, undo/history and cross-brand adapter matrices can grow from one object model instead of another settings/control page.

Hundred-step horizon: if timeline operations stay first-clip-biased or toolbar-driven, adding DG-Lab V3/V4, multiple YCY EMS hosts, cup/enema variants and CUNZHI01 typed endpoints will collapse into a browser-like dump. The durable seam must be source pool -> timeline clips -> concrete device lanes -> selected-object inspector -> output-free compiler.

Counterfactual: compressing batch tools and sidecar panels too aggressively could hide recovery actions for keyboard or assistive users. Guard: click-to-select, drag-to-place and clip handles are primary, while visible buttons remain only for non-spatial commands such as preview/hide/clear/favorite/reorder; tests must ensure focusable controls have labels and no hidden single-mode multi-select gate is introduced.

Baseline evidence before further edits: `node /Users/apple/.agent/verify-entrypoints.js` passed. Inherited working diff passed `node --check scripts/verify-waveform-workspace-browser.js`, `node --test tests/frontend/layout-contract.test.mjs` (`32/32`) and `node --test tests/frontend/waveformProjectDraft.test.mjs` (`21/21`). Browser workflow, production build, docs and final hostile review remain pending for this slice.

Planned falsification tests: static contracts must require `selectedClipByTrack`, selected clip data attributes, selected-clip-aware inspector values, header channel toggles and no ordinary `铺到轨道` / `通道轨道` / `片段动作` button palettes. Browser verification must drop a selected multi-waveform group onto one concrete lane, assert at least two clips exist in that lane, click/select the second clip, prove its `data-selected="true"` state, change inspector duration/start/loop and confirm the first clip stays unchanged. Existing CUNZHI01 no-duplicate/no-output and responsive text-fit checks remain in force.

## 2026-08-11 Command Hero Compression And Timeline Debt Lock

Base commit and rollback point: `d743cb1` (`checkpoint: add workspace repair intent handoff`) on branch `GDDZ`. Worktree before this focused slice already contains the unfinished `Device Identity And Direct Material Drag Slice` ledger entry plus unrelated untracked `tmp/`; no production code from that unfinished slice has been applied yet. No physical hardware, output scheduler, BLE, MQTT, firmware, independent main-client transport, credential, authorization token, model auto-send or real-device route is authorized or edited in this slice.

### Before Action

Actual-use script: the user opens the waveform workspace to arrange one multi-device scene. The top task row should tell them XiaoNian is present, what the current state is and the next safe step, but it must not become a giant horizontal card that pushes the waveform pool and timeline down. The same first viewport still needs the global STOP/status projection, the current track, at least one real lane and enough timeline area to act without reading a management page.

False assumption being corrected: a separate task-bearing XiaoNian card was treated as "more helpful" because it preserved message and next-action copy. In this dense creator workspace, that became another high-priority card and consumed the exact vertical budget the timeline needs. Correct assumption: XiaoNian's judgment belongs inside the existing command title/status row as a compact state chip plus one concise next-step line; it is contextual guidance, not another module.

User reminders explicitly locked as unfinished timeline debt for later slices: the timeline cannot remain psychologically capped at a demo-length 30 seconds; waveform cards must drag onto concrete lanes as clips and eventually support same-lane and multi-lane stacking, resizing, looping and overlap visualization; visible `铺到轨道`, forward/back and other command-button substitutes must not be the ordinary spatial editing model; every concrete DG-Lab, YCY EMS, YCY cup, YCY enema and CUNZHI01 instance needs its own child tracks and current values; each device/channel can carry independent waveform or typed actuator actions; YCY cup should be modeled as one configurable three-channel protocol with user-custom display name rather than visible forced generations; CUNZHI01 is an independent brand and its electrical, vibration, pressure and status tracks must not duplicate labels or colors; the preset library must compress into current-value controls with inline preset management; and the right inspector must be dense enough that routine tuning does not require repeated vertical scrolling. This slice records those debts and fixes only the command-hero space defect.

Latest commit audit: `d743cb1` improved structured Workspace repair intent, but the command hero inherited a standalone `.scene-project__xiaonian-projection` `aside` with its own border, background, min-height and two-line layout. Focused browser tests could pass while preserving the exact oversized card the user rejected, because they asserted only that XiaoNian text existed in the hero.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` and `pro-rules.md`. Ran `compact status hero merge task guidance dense workspace` (`ux`) and reused the current dense waveform design-system direction. Adopted: visible system status near the action, compact feedback, direct workflow priority, no duplicate modules, and first-viewport space budget. Rejected: another card layer, marketing hero expansion, hidden state and copy that preserves every sentence at the cost of timeline visibility.

Aceternity/reference evidence: `npm exec -- shadcn search @aceternity` returned the registry list including `stateful-button`, `floating-dock`, `timeline`, `bento-grid`, `focus-cards`, `draggable-card`, `notch`, `noise-background` and related families. Adopted only transferable principles: state chips, compact dock behavior and timeline-first hierarchy. Rejected direct React/Tailwind imports, decorative hero/card effects and any component-library sample that would add another visual board.

One-step horizon: move XiaoNian state into the existing command title row, shorten blocker copy, keep the next action as a compact line, update CSS/tests so the old standalone card cannot return, and keep the browser first-viewport budget checks.

Ten-step horizon: this frees vertical budget for the next timeline work: removing toolbar spatial assignment, adding lane drop/clip insertion, widening duration semantics and compressing preset/right-inspector controls without another "water more, add flour" layer.

Hundred-step horizon: if guidance, presets, devices, channels and timeline all keep growing as peer cards, the product will become a browser-like dump that cannot scale to multi-brand devices. The command hero must stay a compact mission/status dock so future features grow in the timeline/inspector object model.

Counterfactual: making the XiaoNian guidance too compact could hide why an action is blocked. Guard: the state label, short message and next action remain visible and live; detailed blocker reasons still live on the selected lane/inspector and in the structured XiaoNian repair context.

Planned falsification tests: static contracts must reject a standalone XiaoNian `aside`, require the compact row/chip classes, and reject a `.scene-project__xiaonian-projection` card-style grid/min-height layout. Browser verification must inspect text-fit for the new compact elements and assert the command hero contains XiaoNian/state/next-action while the first viewport still exposes the timeline and first lane.

## 2026-08-11 Device Identity And Direct Material Drag Slice

Base commit and rollback point: `d743cb1` (`checkpoint: add workspace repair intent handoff`) on branch `GDDZ`. Worktree before this slice is clean except pre-existing untracked `tmp/`, which is not touched. No physical hardware, output scheduler, BLE, MQTT, firmware, independent main-client transport, credential, authorization token, model auto-send or real-device route is authorized or edited in this slice.

### Before Action

Actual-use script: the user is arranging a multi-device waveform scene. They need to know exactly which real device generation is on the timeline, click A/B channel state beside each device name without hunting inside global timing controls, select one or several waveform mini cards, and drag that selection directly onto a concrete timeline lane. The app must not call real YCY/Yokonex released devices "candidate", must not hide channel enablement under `节奏与倒计时`, and must not make a button named `铺到轨道` the main path for a spatial timeline operation.

False assumptions being corrected: the prior implementation mixed three different states into one word: physical device existence, official/public protocol presence, and XiaoNian's current executable mapping. It also treated channel enablement as a global rhythm setting and treated multi-material placement as a toolbar command. Correct assumption: real released devices are named as real devices; only capability mapping can be `待核验` or `待接入`. A/B enablement belongs to the device header because it gates that device's visible lanes. Waveform assignment is direct manipulation: click selects cards, dragging a selected card set to a lane assigns from that lane outward; toolbar actions are secondary accessibility/management paths only.

Latest commit audit: `d743cb1` improved Workspace-to-XiaoNian repair intent, but it inherited earlier Workspace debts. `SceneProjectPanel.vue` still labels `ycy.cup.v2.candidate`, `ycy.cup.v3.candidate` and `ycy.enema.v2.candidate` as visible `候选`; the timeline can show `YCY 灌肠机 #1` without the generation; the control deck contains a `通道轨道` fieldset; and expanded waveform-pool tests actively protect the `铺到轨道` button. Those tests can pass while proving the wrong user workflow.

Official-source evidence for this round: `YCY-YOKONEX/YCY-YOKONEX-OpenSource` current `main` resolves to `521b9a238ac6807972b1e7685e704d526894e630`. Its public `Bluetooth` directory lists `灌肠机一代.pdf`, `电击器一代.pdf`, `电击器二代.pdf` and `跳蛋飞机杯蓝牙通讯.pdf`. This proves official/public protocol material exists for the device family names used here; it does not prove physical output, complete XiaoNian mapping or later-generation feature parity. Therefore product copy must separate `已上市/官方资料存在` from `映射待核验/待接入`.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` and `pro-rules.md`. Ran UX queries `dense creator timeline device instance labels direct manipulation` and `timeline direct manipulation channel toggles device header selected state`. Adopted: visible active state, accessible labels, direct manipulation, current-state controls at the action point, and no hover-only critical path. Rejected: hidden global channel fieldsets, command-button spatial editing, candidate wording for real devices, and large detached material management boards.

Aceternity/reference evidence carried into this round: the current UI work already scanned all 276 Aceternity items and viewed relevant `timeline`, `draggable-card`, `stateful-button`, `tabs`, `bento-grid` and `file-upload` references. Adopt only the transferable ideas: drag affordance, drop-highlight feedback, active capsules, stateful command feedback and dense parent-device/child-lane hierarchy. Reject direct React/Tailwind/Motion imports, marketing hero composition, decorative animation and any component-gallery surface that does not touch the production Workspace.

One-step horizon: fix visible device/generation labels and protocol-family mapping; move A/B channel toggles into each electrical device header; remove the `铺到轨道` primary button; make selected material drag/drop assign to a timeline lane; update focused tests and docs.

Ten-step horizon: once device identity and direct material assignment are in the same object model, later multi-clip insertion, undo/history, per-device A/B waveform routing and official-protocol matrices can grow without another page or toolbar-command layer.

Hundred-step horizon: if product text keeps calling real devices candidates and timeline operations stay toolbar-driven, future brand expansion will become a pile of ambiguous generations, copied pages and brittle tests. Fixing the vocabulary and interaction seam now protects long-term YCY/DG-Lab/CUNZHI additions.

Counterfactual: making `ycy.cup.v2` executable on the same three-channel protocol could overstate generation-specific physical behavior. Guard: the mapping is output-free and protocol-family-level only; copy states that the three-channel protocol is shared while named physical functions still require official/hardware mapping; no scheduler or real transport changes are made.

Planned falsification tests: static contracts must reject visible `候选`/`计划候选` wording for YCY device generations, reject `铺到轨道`, require device-header channel toggles and require material-to-lane drag/drop handlers. Browser verification must show A/B toggles beside the device header, toggle a channel without opening the timing deck, select material cards, drag the selected group to a concrete YCY EMS lane, see lane material update and no toolbar lay button. Existing CUNZHI no-duplicate and no-output checks remain in force.

## 2026-08-11 Structured Workspace Repair Intent Slice

Base commit and rollback point: `0e24826` (`checkpoint: add workspace context capsule`) on branch `GDDZ`. Worktree before this slice is clean except pre-existing untracked `tmp/`, which is not touched. No physical hardware, output scheduler, transport, credential, authorization token, model auto-send or real-device route is authorized or edited in this slice.

### Before Action

Actual-use script: the user is editing one multi-device waveform scene, clicks `问小念`, reads or edits the draft in the authoritative XiaoNian conversation, then wants to return to the exact device/channel/material object that caused the question. The app should not make the user remember the track name, source tab, blocker and selected object manually. The conversation capsule must carry a structured, safe product anchor and a suggested repair intent, then return to the Workspace and reselect the same track without creating a second editor or executing any device action.

False assumption being corrected: the previous handoff preserved text and broad provenance, but still treated the Workspace context like a prompt dump. That preserves state better than a raw chat box, yet it does not fully satisfy the requirement that XiaoNian, settings, device status and workbench act as one intuitive product. Correct assumption: contextual help must carry an object anchor, repair category and return path as structured UI state while keeping model send and device execution under user control.

Defect-class sibling audit: the edited surface is Workspace-to-XiaoNian-to-Workspace. Sibling surfaces checked conceptually are global judgment strip, Settings device/model repair, pet task capsules, game/story/voice blockers, source adapters and Tavern compatibility. This slice fixes only the Workspace selected-track handoff; the same repair-capsule pattern remains `blocked` for Settings, pet, games, story, voice and Tavern until each surface has a task-local state owner, exact blocker and return path.

Latest commit audit: `0e24826` correctly adds a compact provenance capsule, but the context still lacks a selected-object anchor and explicit repair intent. Browser evidence proves returning to Workspace, not returning to the exact work object. This can let a polished capsule become another shallow projection if future AI suggestions cannot point back to the device/channel/material they refer to.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` and `pro-rules.md`. Ran design-system query `desktop AI companion creative waveform timeline Apple-like direct manipulation dense flagship repair intent` with variance `7`, motion `5`, density `8`; UX query `structured repair intents contextual help selected object deep link current state capsule accessibility`; and Vue stack query `vue desktop timeline contextual repair composer state keyboard accessibility`. Adopted: deep linking to current state, clear recovery path near the context, dynamic ARIA, semantic buttons, keyboard/focus access, stateful feedback and dense hierarchy that keeps the work object visible. Rejected from raw results: AI landing-page funnel, global purple/cyber skin, hover-only state, decorative motion and stack migration away from Vue/Electron.

Aceternity evidence: `npm exec -- shadcn list @aceternity --limit 100 --offset 0/100/200` returned all 276 registry items. Viewed `@aceternity/stateful-button`, `@aceternity/timeline`, `@aceternity/focus-cards`, `@aceternity/bento-grid`, `@aceternity/tabs` and `@aceternity/file-upload`; `@aceternity/empty-state-with-cards` returned an authorization error and is recorded as unavailable. Adopted: stateful command feedback, timeline continuity, current-object focus, parent-child bento hierarchy, active capsule language and friendly intake framing. Rejected: React/Tailwind/Radix/Motion/dropzone imports, hover-only focus cards as critical path, giant feature grids, marketing hero sections, shader/marquee effects and any component-gallery surface that hides STOP/status/timeline/device/channel ownership.

One-step horizon: add a structured Workspace anchor and repair intent to `xiaonianWorkspaceContext`, store it as `chatDraftContext`, render it in the XiaoNian capsule, and let the capsule return to Workspace while requesting that `SceneProjectPanel` reselect and focus the target track.

Ten-step horizon: once this selected-track repair contract exists, model/settings/device/safety/pet/game/story/voice blockers can reuse the same pattern: one authoritative owner, one compact context capsule, one exact repair path and no duplicate editor.

Hundred-step horizon: if XiaoNian remains text-only context, later AI repair suggestions, story triggers, waveform templates and multi-device scenes will drift into prompt folklore where users must interpret and manually find the affected object. That recreates the fragmented, non-intuitive UI the user rejected.

Counterfactual: storing UI object keys in chat context could accidentally expose physical identifiers or create an execution path. Guard: anchors are product UI keys and labels only, never transport ids or credentials; return only navigates and selects; no prompt is auto-sent; no output, scheduler, transport or model call is touched.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed; `node --test tests/frontend/layout-contract.test.mjs` passed `32/32`; `node --test tests/frontend/waveformProjectDraft.test.mjs` passed `20/20`; `node --check scripts/verify-waveform-workspace-browser.js` passed before editing.

Planned falsification tests: static contracts must require `workspaceFocusRequest`, structured `anchor` and `repairIntent`, companion capsule repair copy, a `定位轨道` return action and `focusWorkspaceObject` exposure. Browser verification must click `问小念`, prove the capsule shows the exact repair intent and target, dismiss without deleting draft, repeat the handoff, click the locate action, and prove Workspace reselects the exact `YCY EMS V2 #1 · B 通道` without auto-sending chat or starting output.

### Result And Evidence

`implemented`: `runtime.mjs` now has `workspaceFocusRequest` as a draft-only return-to-object signal. `DesktopShell.vue` accepts a Workspace source option during navigation so contextual repair can return to the correct source without creating another route or page.

`implemented`: `SceneProjectPanel.vue` now includes `anchor` and `repairIntent` in the Workspace handoff context. Anchors contain product-level source, track key, device/lane labels and editable/blocked state only; they do not contain physical device ids, credentials, endpoints or executable commands. The prompt now names the carried object and suggested repair in ordinary language while preserving `不要直接控制任何设备`.

`implemented`: `SceneProjectPanel.vue` exposes `focusWorkspaceObject()`. A returned repair request reselects the carried track, scrolls/focuses the matching visible `.scene-project__lane[data-track-key]`, and shows a local notice. This is navigation and selection only; it does not compile, preview, send chat or output.

`implemented`: `CompanionView.vue` renders the structured repair intent in the compact `来自工作区` capsule and changes the primary return action to `定位轨道` for track anchors. The first browser run caught an accessibility mismatch: visible text said `定位轨道`, but the `aria-label` replaced the accessible name with `回工作区并定位...`, so Playwright could not find it by the visible action. The label now keeps the visible action name and appends the target label.

`mock-tested`: `tests/frontend/layout-contract.test.mjs` guards `workspaceFocusRequest`, structured `anchor`/`repairIntent`, the repair capsule row, `定位轨道`, `focusWorkspaceObject`, `data-track-key`, Workspace source navigation options and no embedded Workspace chat panel. It passed `32/32` after the accessibility-name repair.

`mock-tested`: `scripts/verify-waveform-workspace-browser.js` now proves the real handoff capsule contains the selected track, waveform, device count, countdown and `继续微调`, verifies dismissal preserves the draft, repeats the handoff, clicks `定位轨道`, returns to Workspace and confirms the exact `YCY EMS V2 #1 · B 通道` lane is selected. The first run failed on the accessible-name mismatch described above; the final run passed.

`mock-tested`: focused verification passed: `node --test tests/frontend/layout-contract.test.mjs` (`32/32`), `node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`), `node --check scripts/verify-waveform-workspace-browser.js`, `npm run build -- --mode production`, and `npm run verify:waveform-workspace:browser`. The browser matrix covered `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous resize `320..1920` step `40`, 125% zoom, keyboard order, JSON intake, CUNZHI fail-closed mutation control, candidate generation blocking, device/channel visualization, transparent templates, embedded source intake-only ownership, plan-only compilation and the structured repair/locate-track return path. Manual screenshot review inspected `output/playwright/waveform-workspace/1440-light-library.png`.

### Hostile Review

This slice makes XiaoNian's contextual help less like a raw prompt and more like a task-aware repair path, but it is still narrow. It does not let the model create executable patches, does not persist project comments, does not cover Settings/pet/game/story/voice repair capsules, does not prove final flagship visual acceptance, and does not touch hardware dispatch. A future AI-repair slice must still review model output as suggestions, map suggestions to bounded editor intents, keep undo/history, and require explicit user application.

No hardware, scheduler, independent main-client transport, BLE, MQTT, firmware, credential handling, authorization token, model request or real-device binding changed. Quality dimensions: functionality `improved` for selected-object repair return; safety `unchanged`; evidence integrity `improved` because the browser run caught a real accessible-name false path; installation `unchanged`; compatibility `unchanged`; UX `improved` for Workspace/conversation continuity while final flagship acceptance remains `blocked`; performance `unknown` beyond build/browser matrix; maintainability `improved` through structured context and one focus seam; observability `improved` through explicit request ids and browser evidence; security `unchanged`.

## 2026-08-11 Companion Workspace Context Capsule Slice

Base commit and rollback point: `00a56d5` (`checkpoint: connect workspace to
xiaonian conversation`) on branch `GDDZ`. Worktree at round start is clean
except unrelated untracked `tmp/`, which remains untouched. Scope is a focused
conversation-surface refinement after the Workspace handoff: `runtime.mjs`,
`CompanionView.vue`, `companion.css`, `WorkspaceView.vue`,
`SceneProjectPanel.vue`, focused contracts, browser verification and durable
docs. This round is output-free: no model request is auto-fired, no scheduler
route, BLE, MQTT, firmware, independent main-client transport, credential,
authorization token or physical-device binding is edited or claimed.

### Before Action

Actual-use script: the user clicks `问小念` from the Workspace after arranging
a scene. The XiaoNian page should not feel like it received a raw wall of
engineering text. It should show a compact, readable `来自工作区` context capsule
near the composer: which track/material/countdown came over, why it matters,
and how to return to the Workspace. The draft remains editable and unsent; the
user still owns the send action.

False assumption being corrected: placing a prefilled prompt in a textarea is
enough context. Correct assumption: mature software preserves both text and
object provenance. The user should recognize the carried object at a glance,
return to it without losing state, and dismiss the provenance if they only want
plain text. This is contextual projection, not another chat/editor/control
surface.

Defect-class sibling audit: edited surface is the native XiaoNian conversation
composer. Siblings checked conceptually are Workspace command hero, global
judgment strip chat repair action, Settings model repair, pet exact handoff and
Tavern compatibility. This slice fixes only the Workspace-sourced draft capsule;
generic quick prompts, screen/voice auto-drafts, Settings/pet repair handoffs
and structured AI repair intents remain blocked siblings.

Latest commit audit: `00a56d5` correctly created a draft-only handoff and a
stable `KeepAlive`, but it can still look like a raw prompt dump because
`CompanionView.vue` has no visible provenance model. The browser verifier proved
the draft text and no auto-send, but did not prove the conversation surface
itself explains where the draft came from or offers a return path.

`ui-ux-pro-max` invocation evidence: reread the UI skill earlier this session
and ran this round's UX query `conversation draft context card return to task
compact repair handoff accessibility`, plus Vue stack query `vue contextual
draft banner aria live dismiss return button responsive`. Adopted: semantic
buttons, dynamic ARIA, readable labels, keyboard access, color-not-only status,
predictable return navigation and reduced-motion-friendly static projection.
Rejected: arbitrary z-index layering, placeholder-only context, hover-only
discovery, large modal/card takeover and adding a separate conversation block
inside the Workspace.

Aceternity evidence carried into this slice: the previous round scanned all 276
items and viewed `placeholders-and-vanish-input`, `stateful-button`, `timeline`,
`floating-dock` and `focus-cards`; `chat-conversation` was unauthorized. Adopt
only compact action feedback, current-object focus and prompt-entry affordance.
Reject vanish animation, rotating placeholder text, Motion/Tailwind imports,
standalone chat blocks and marketing hero chat layouts.

One-step horizon: add a small structured `chatDraftContext` state, pass a
Workspace context object with the prompt, render one compact context capsule in
the authoritative conversation composer, provide `回工作区` and `只保留文字`
buttons, and clear context after a successful send or explicit dismissal.

Ten-step horizon: future model/settings/pet/game/story blockers can use the
same context-capsule grammar for task-local repair instead of inventing
separate banners, cards or hidden drawers. Structured repair can later attach
selected-object ids and safe return paths.

Hundred-step horizon: if provenance is only hidden inside prompt text, future AI
NPC control will be hard to audit and users will keep losing track of which
device/channel/timeline object the advice refers to. A lightweight structured
context seam now avoids a later rewrite of conversation, memory, safety and
undo/history handoffs.

Counterfactual: a context capsule could become another card pile or visually
crowd the composer. Guard: it is compact, appears only for Workspace-sourced
drafts, uses concise product nouns, stays near the composer, offers dismissal,
does not hide the textarea/send button, and browser verification must still
pass the existing viewport/theme/source/no-output matrix.

Planned falsification tests: static contracts must require `chatDraftContext`,
Workspace context payload fields, context capsule markup, `回工作区`, `只保留文字`,
send/dismiss clearing and no Workspace-embedded chat panel. Browser verification
must click `问小念`, see the real `来自工作区` capsule with selected track,
waveform and countdown, dismiss it without deleting the draft, repeat the
handoff, use `回工作区`, and continue the existing matrix without auto-send or
state loss.

### Result And Evidence

`implemented`: `runtime.mjs` now has a lightweight `chatDraftContext` field.
`SceneProjectPanel.vue` emits `{ prompt, context }` for `问小念`; the context
contains only product-level labels such as source, selected track, waveform,
device count, enabled tracks, countdown, blockers and XiaoNian judgment. It
does not include device ids, endpoints, credentials or executable commands.

`implemented`: `WorkspaceView.vue` stores Workspace-sourced context as
`state.chatDraftContext = { ...context, kind: 'workspace', createdAt }` while
continuing to put only the bounded draft text in `state.chatDraft`.

`implemented`: `CompanionView.vue` renders a compact
`.companion-compose__handoff` capsule above the real composer only when the
draft comes from Workspace. The capsule shows `来自工作区`, selected track,
waveform, device count, enabled tracks and countdown, plus `回工作区` and
`只保留文字`. Sending successfully, choosing a quick prompt, clearing the draft
or dismissing the capsule clears the context. The draft remains editable and
unsent until the user presses Send.

`implemented`: `companion.css` keeps the capsule compact with semantic buttons,
focus-visible rings and mobile rules that preserve `回工作区` while hiding the
lower-priority dismissal button below `680px`. No modal, drawer, large card,
Workspace chat panel or new z-index layer was added.

`mock-tested`: `tests/frontend/layout-contract.test.mjs` now guards the
context state, Workspace payload, capsule markup, return/dismiss controls,
send/quick-prompt clearing, mobile compactness and no embedded Workspace chat.
`node --test tests/frontend/layout-contract.test.mjs` passed 32/32.

`mock-tested`: `scripts/verify-waveform-workspace-browser.js` now proves the
real handoff capsule contains `来自工作区`, `YCY EMS V2 #1 · B 通道`, `游戏短拍`,
`3 设备` and `24 秒`; it verifies `只保留文字` removes only the capsule while
keeping the draft text, then repeats the handoff and uses `回工作区` to return
to the live Workspace before continuing the matrix. `node --check
scripts/verify-waveform-workspace-browser.js` passed.

`mock-tested`: focused verification passed:
`node --test tests/frontend/layout-contract.test.mjs` (`32/32`),
`node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`),
`node --check scripts/verify-waveform-workspace-browser.js`,
`npm run build -- --mode production`, `git diff --check` and
`npm run verify:waveform-workspace:browser`. The browser matrix covered
`320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous
resize `320..1920` step `40`, 125% zoom, keyboard order, JSON intake, CUNZHI
fail-closed mutation control, candidate generation blocking, NLE device/channel
visualization, transparent templates, embedded source intake-only ownership,
plan-only compilation, context capsule dismissal and return-to-Workspace
handoff.

### Hostile Review

This slice improves provenance and return-to-task clarity, but it remains a
focused handoff refinement. The capsule is not a structured AI repair engine,
not a persistent project comment, not cross-surface history and not proof of
final conversation or Workspace visual acceptance. It intentionally clears on
successful send because the sent message already enters conversation history;
future structured repair can persist a separate audit/object link if needed.

No hardware, scheduler, independent main-client transport, BLE, MQTT, firmware,
credential handling, authorization token, model request or real-device binding
changed. Quality dimensions: functionality `improved` for recognizable
Workspace draft provenance and return path; safety `unchanged` because no
model/output route is automatically called; evidence integrity `improved`
because browser verification now exercises dismiss and return paths instead of
only textarea content; installation `unchanged`; compatibility `unchanged`; UX
`improved` for the conversation handoff while final flagship acceptance remains
`blocked`; performance `unknown` beyond build/browser matrix; maintainability
`improved` through a small structured context seam; observability `unchanged`;
security `unchanged`.

## 2026-08-11 Workspace Conversation Handoff Slice

Base commit and rollback point: `552dfd6` (`checkpoint: add workspace
reversible action trust`) on branch `GDDZ`. Worktree at round start is clean
except unrelated untracked `tmp/`, which remains untouched. Scope is a focused
production UI and state-handoff slice between `SceneProjectPanel.vue`,
`WorkspaceView.vue`, `DesktopShell.vue`, focused browser contracts and durable
planning docs. This round is output-free: no scheduler route, BLE, MQTT,
firmware, independent main-client transport, credential, authorization token or
physical-device binding is edited or claimed.

### Before Action

Actual-use script: the user is editing one multi-device waveform scene and gets
stuck on a selected track, blocker, material choice or timing decision. They
should not manually retype the current device count, enabled tracks, selected
channel, waveform, countdown and XiaoNian judgment into the chat. One visible
same-surface action should turn the current Workspace state into a readable
draft question, jump to the authoritative XiaoNian conversation, keep the draft
in the real composer and let the user decide whether to send it.

False assumption being corrected: the Workspace can show a compact XiaoNian
judgment and still feel connected enough to conversation. Correct assumption:
the Workspace is an editor; XiaoNian conversation is the authoritative dialogue
surface. A flagship client needs a low-friction handoff that preserves context
without embedding a second chat card, adding a control center, or making users
remember implementation state across pages.

Defect-class sibling audit: edited surface is the production Workspace command
hero and the XiaoNian navigation handoff. Siblings checked conceptually are the
cold-start conversation composer, global judgment strip chat repair action,
Settings model repair, global pet exact handoff, material/source adapters and
Tavern compatibility. This slice fixes only Workspace-to-XiaoNian context
handoff; cross-surface history, full in-place repair loops, Settings/pet polish,
packaged/native evidence, low-resource and real-user acceptance remain blocked
siblings.

Invocation evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed; reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`,
product roadmap, requirements charter, verification matrix, managed ledger,
this ledger, `ui-ux-pro-max` `SKILL.md`, `quick-reference.md`, `pro-rules.md`
and the Signal Loom design-system docs. Ran `ui-ux-pro-max` design-system query
`desktop AI companion workspace conversation handoff continuity apple-like dense
creative tool` with variance `6`, motion `4`, density `8`; UX query `state
preservation navigation back behavior contextual repair draft handoff direct
manipulation`; and Vue stack query `vue keepalive responsive stateful controls
aria live keyboard focus`. Selected rules: state preservation, predictable
navigation, focusable real composer, dynamic ARIA, component behavior testing,
dense hierarchy, no hidden navigation state and no horizontal overflow.
Rejected raw recommendations: AI landing/personalization funnel, global purple/
cyber default, all-monospace or spinner-only feedback, and adding another
pseudo-chat surface inside the editor.

Aceternity evidence: `npm run design:aceternity:list -- --limit 100 --offset
0/100/200` returned all 276 registry items. Viewed
`@aceternity/placeholders-and-vanish-input`, `@aceternity/stateful-button`,
`@aceternity/timeline`, `@aceternity/floating-dock` and
`@aceternity/focus-cards`; viewing `@aceternity/chat-conversation` failed with
an authorization error and is not used as evidence. Adopted only prompt-as-task
entry, stateful command feedback, compact dock economy, timeline continuity and
current-object focus. Rejected canvas particle vanish animation,
rotating placeholders, React/Motion/Tailwind imports, marketing hero layout,
hover-only discovery, oversized chat blocks and any effect that displaces STOP/
status/timeline.

One-step horizon: add a `问小念` command in the Workspace hero that emits a
sanitized state summary, let `WorkspaceView` place it into `state.chatDraft`,
and navigate to the existing XiaoNian conversation without auto-sending. Ten-
step horizon: later blockers from model, safety, device binding, source import,
pet and gameplay can reuse the same real-composer handoff instead of becoming
duplicate chat widgets. Hundred-step horizon: if dialogue and editing stay
separate, future AI NPC control will keep losing context at the exact moment
users need guidance, causing the same cross-page memory burden the user has
rejected.

Counterfactual: a handoff button could become another shortcut that hides real
workflow problems or accidentally sends sensitive/device-execution commands.
Guard: this slice creates a draft only, names that it is asking XiaoNian, strips
physical identifiers by using current visible product labels, includes an
explicit "不要直接控制任何设备" constraint, and does not call chat/output APIs.

Planned falsification tests: static contracts must require an `ask-xiaonian`
emit, a prompt builder that contains selected track/material/device/countdown/
blocker context, a Workspace handler that writes `state.chatDraft`, and no
embedded chat drawer/card in the Workspace. Browser verification must click the
real `问小念` action, prove the app navigates to the real XiaoNian page with a
filled composer draft containing the current selected track and no auto-send,
then return to the Workspace without breaking the existing viewport/theme/
source/text-fit/no-output matrix.

### Result And Evidence

`implemented`: `SceneProjectPanel.vue` now exposes a compact `问小念` command
beside `补充波形` in the functional hero. The emitted prompt includes current
source, selected track, track state, waveform, device-instance count, enabled
track count, countdown, blocker count and XiaoNian's current judgment, then
explicitly says not to directly control any device.

`implemented`: `WorkspaceView.vue` receives `ask-xiaonian`, writes the bounded
prompt into the real shared `state.chatDraft`, and navigates to the
authoritative XiaoNian conversation. It does not auto-send, call the model, call
any output route, or create a duplicate Workspace chat panel.

`implemented`: `DesktopShell.vue` now keeps `WorkspaceView` inside a stable
`KeepAlive` boundary while `CompanionView`, `PlaysView` and `SettingsView` use
independent `v-if` branches. The first browser attempt exposed the real defect:
after handoff to XiaoNian and back, the transparent-template/workbench state was
destroyed. A first `KeepAlive v-else-if` attempt still unmounted the cache; the
final structure keeps the cache mounted and preserves return-to-task state.

`implemented`: `workspace.css` keeps the new chat handoff compact. On phone
widths `问小念` stays visible while lower-priority `补充波形` hides, preserving
the primary repair/dialogue path without expanding the hero into another
control row.

`mock-tested`: `tests/frontend/layout-contract.test.mjs` now requires the
`ask-xiaonian` emit, prompt builder, draft handoff, no embedded chat drawer/card,
the stable `KeepAlive` wrapper and the independent `v-if` shell branches while
rejecting the old `WorkspaceView v-else-if`, `PlaysView v-else-if`,
`SettingsView v-else` and `KeepAlive v-else-if` patterns. `node --test
tests/frontend/layout-contract.test.mjs` passed 32/32.

`mock-tested`: `scripts/verify-waveform-workspace-browser.js` clicks real
`问小念` at `1440px` light mode, proves the XiaoNian conversation composer
contains the current Workspace draft with `YCY EMS V2 #1 · B 通道`,
`游戏短拍`, `3 个实例` and `不要直接控制任何设备`, verifies there is no pending
auto-sent chat message, then returns to `工作区` and continues the existing
matrix. `node --check scripts/verify-waveform-workspace-browser.js` passed.

`mock-tested`: focused verification passed:
`node --test tests/frontend/layout-contract.test.mjs` (`32/32`),
`node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`),
`node --check scripts/verify-waveform-workspace-browser.js`,
`npm run build -- --mode production`, `git diff --check` and
`npm run verify:waveform-workspace:browser`. The browser matrix covered
`320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous
resize `320..1920` step `40`, 125% zoom, keyboard order, JSON intake, CUNZHI
fail-closed mutation control, candidate generation blocking, NLE device/channel
visualization, transparent templates, embedded source intake-only ownership,
plan-only compilation, XiaoNian draft handoff and Workspace return-state
preservation.

### Hostile Review

This slice improves the conversation/editor relationship but does not finish
the full Apple-like workbench. It intentionally uses a draft rather than
auto-send because model output, prompt leakage, user intent, device permission
and physical safety are separate gates. The handoff currently carries a compact
text summary; future work still needs richer structured repair intents, selected
object deep-linking, task-local return from model/device/settings blockers,
cross-surface undo/history, packaged/native proof, low-resource measurement,
real-user approval, independent main-client binding and hardware readback.

No hardware, scheduler, independent main-client transport, BLE, MQTT, firmware,
credential handling, authorization token, model request or real-device binding
changed. Quality dimensions: functionality `improved` for Workspace-to-
conversation continuity; safety `unchanged` because no output/model route is
called and the prompt forbids direct control; evidence integrity `improved`
because the browser verifier caught the stale unmounting defect and the static
contract now rejects the bad cache structures; installation `unchanged`;
compatibility `unchanged`; UX `improved` for contextual help and return-to-task
state while whole-workbench flagship acceptance remains `blocked`; performance
`unknown` beyond build/browser matrix; maintainability `improved` by routing
handoff through one event and shell cache; observability `unchanged`; security
`unchanged`.

## 2026-08-11 Workspace Reversible Action Trust Slice

Base commit and rollback point: `aed9630` (`checkpoint: widen waveform
workspace canvas`) on branch `GDDZ`. Worktree at round start was clean except
unrelated untracked `tmp/`, which remains untouched. Scope is the production
Workspace `SceneProjectPanel.vue`, the Workspace CSS, focused layout/browser
contracts and durable planning records. This round is explicitly output-free:
no scheduler route, BLE, MQTT, firmware, independent main-client transport,
credential, authorization token or physical-device binding is edited or
claimed; hardware evidence remains `blocked`.

### Before Action

Actual-use script: the user opens `工作区`, applies a transparent template,
lays one or more waveforms onto visible A/B or typed tracks, adjusts a current
value, or hides/favorites a waveform. The user must immediately see what just
happened and have a safe way to undo and redo it on the same surface without
opening another page, drawer, control center, history board or protocol-style
form. This is the trust layer that lets a dense creator workspace feel
intuitive: users can explore because the consequence and recovery path are
visible.

False assumption being corrected: earlier focused slices made individual
controls more direct, but still treated one-way mutations as acceptable once
the UI looked compact and tests passed. That is not flagship software. A
Premiere/Final Cut/GarageBand-like object model needs reversible actions,
recent-action feedback and keyboard-accessible recovery before users will dare
to manipulate timelines, materials and device tracks freely.

Defect-class sibling audit: edited surface is the production waveform/scene
Workspace command hero, material pool, templates, selected-track editor,
timeline drag and sidecar controls. Sibling surfaces checked conceptually for
the same class are cold-start conversation, global judgment strip, Settings
device/control/model/diagnostics, global pet compact/expanded state and
SillyTavern compatibility. This slice fixes only the Workspace local history
seam; cross-surface command history, native packaged evidence, Settings/pet
recovery, low-resource and real-user acceptance remain blocked siblings.

Invocation evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed; reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`,
requirements charter, product roadmap, verification matrix, managed ledger,
this ledger, `ui-ux-pro-max` `SKILL.md`, `quick-reference.md`, `pro-rules.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md` and
`design-system/xiaonian-waveform-workbench/MASTER.md`; checked `npx`
availability for Playwright. Ran `ui-ux-pro-max` design-system query `desktop
companion waveform scene editor Apple-like dense creator workspace undo history
direct manipulation` with variance `8`, motion `6`, density `8`; UX query
`undo history direct manipulation timeline keyboard accessibility reversible
action feedback`; and Vue stack query `Vue desktop interactive editor timeline
state aria keyboard responsive`. Selected rules: keyboard access, dynamic ARIA,
visible feedback, undo support, compact dense hierarchy, direct manipulation,
same-surface state and 150-300ms cause-effect feedback. Rejected raw
recommendations: marketing minimal single-column, lots of whitespace as proof
of quality, violet/cyber default skin, all-monospace UI, decorative-only
stagger motion and any extra route or drawer.

Aceternity evidence: scanned the local registry at offsets `0`, `100` and
`200`, confirming `276` items. Viewed `@aceternity/timeline`,
`@aceternity/stateful-button`, `@aceternity/focus-cards`,
`@aceternity/draggable-card`, `@aceternity/tabs`,
`@aceternity/floating-dock`, `@aceternity/file-upload`,
`@aceternity/background-lines`, `@aceternity/noise-background` and
`@aceternity/loader`. Adopted transferable ideas only: timeline causality,
stateful command feedback, active/focus emphasis, visible drag affordance,
compact dock actions, same-surface source intake and low-cost ambience.
Rejected direct React/Tailwind/Radix/Motion imports, hover-only critical
controls, scroll-story timelines, infinite animation, giant component galleries
and any history UI that would displace STOP/status/timeline.

One-step horizon: add a bounded local history stack around existing Workspace
mutations, expose compact `撤销/重做/刚刚` controls in the command hero, and
prove template apply undo/redo in the real browser matrix. Ten-step horizon:
material-library persistence, generated materials, multi-clip copy, timeline
selection and stale-preview recovery can reuse the same reversible-action seam
instead of regrowing source-specific managers. Hundred-step horizon: as
DG-Lab, YCY/Yokonex, CUNZHI01 and future adapters expand, a single reversible
project model prevents brand/protocol features from becoming separate shallow
editors and preserves migration/recovery semantics across desktop/mobile/
embedded shells.

Counterfactual: a local snapshot history can become fake confidence if it
claims to undo physical output, backend persistence or independent main-client
state. Guard: this slice is named and tested as Workspace-local, output-free
history; it only restores editor state and does not touch execution,
authorization or hardware routes.

Planned falsification tests: static contracts must require a Workspace history
object, snapshot/restore functions, `undoWorkspaceAction`,
`redoWorkspaceAction`, compact command-hero history classes, dynamic disabled
states and no history drawer/page/manager. Browser verification must prove a
visible action path: apply a real template, see `刚刚`, undo back to the
previous selected track/device/countdown state, redo to restore the template,
and keep the existing viewport/theme/source/text-fit/no-output matrix intact.

### Completed Evidence

Implementation result: `SceneProjectPanel.vue` now has a bounded
Workspace-local snapshot history (`WORKSPACE_HISTORY_LIMIT = 24`) for the
current editor state: global engineering values, fleet counts, target flags,
linked typed actuators, selected track/source, track overrides, material
workbench order/hidden/favorite/selection state and preset libraries. The
command hero exposes a compact same-surface `刚刚 / 撤销 / 重做` dock with
dynamic disabled states and `aria-live` feedback. High-frequency mutations now
go through `commitWorkspaceMutation`: transparent templates, fleet counts,
global current-value controls, selected-track edits, material favorite/order/
assignment/hide/restore, YCY cup/enema values, CUNZHI01 motion/envelope preview
and advanced engineering inputs. The visible history label is compacted so it
does not rely on CSS clipping, while full labels remain in accessible button
names.

Responsive result: mobile command hero keeps the task order as XiaoNian
judgment, current track, actions/history and compact status capsules. This
repaired two real browser failures caught during verification: `320px` first
lost the current-track title to clipping, then lost the first timeline lane
below the fold after the history dock grew. The final CSS keeps the selected
track readable, keeps undo/redo in one compact row and preserves first-lane
visibility.

Focused evidence level: `mock-tested`. Commands passed:
`node --test tests/frontend/layout-contract.test.mjs` (`32/32`),
`node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`),
`node --check scripts/verify-waveform-workspace-browser.js`,
`npm run build -- --mode production`, `git diff --check` and
`npm run verify:waveform-workspace:browser`. The browser verifier now proves:
fresh history starts disabled; applying `三设备错峰` shows
`刚刚：套用 三设备错峰`; undo clears the active template and restores the
previous selected track plus summary stats; redo restores the template; no
history drawer/page/manager exists; and the full matrix still passes across
`320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous
resize `320..1920` step `40`, 125% zoom, keyboard order, JSON intake, CUNZHI01
fail-closed mutation control, candidate generation blocking, NLE device/channel
visualization, transparent templates, embedded source intake-only ownership and
output-free plan-only compilation. Screenshots were regenerated under
`output/playwright/waveform-workspace/`.

Continuation evidence after handoff: this round reread the required skills and
project docs, reran `ui-ux-pro-max` design-system/UX validation queries for a
dense Apple-like creator workspace and `animation accessibility z-index
loading`. The attempted `npm run design:aceternity:search -- timeline` command
failed because `timeline` is not a registry namespace in this CLI shape; that
failure is not counted as search evidence. The corrected evidence is
`npm exec -- shadcn search --help`, `npm exec -- shadcn list @aceternity
--limit 20 --offset 0` returning 276 items, and direct views of
`@aceternity/timeline`, `@aceternity/stateful-button` and
`@aceternity/floating-dock`. Adopted ideas were stateful feedback, compact dock
economy and temporal causality; rejected ideas remained direct
React/Tailwind/Motion imports, hover-only discovery, marketing hero blocks,
Dynamic-Island mimicry, motion-only docks and any separate history surface.

Hostile review: the history stack is intentionally local to the Workspace
editor and does not claim to undo backend persistence, physical output,
authorization, watchdog leases, independent main-client state, BLE, MQTT or
firmware. Nested mutation calls are guarded by `suspendAuto`, so a batch
operation such as multi-material `铺到轨道` creates one user-level history item
instead of several hidden child entries. Preset add/remove actions no longer
share one coalescing key, preventing quick add-then-remove from collapsing into
a useless no-op history entry. The browser matrix first failed on mobile
clipping and first-lane budget, then on an overlong recent-action label; all
three defects were fixed before the accepted run.

### After Action

Quality dimensions: functionality `improved` because Workspace edits now have
same-surface undo/redo; safety `unchanged` because no physical or scheduler
route changed; evidence integrity `improved` because static and browser tests
now falsify fake history UI and real template recovery; installation
`unchanged` because no installer or package path changed; compatibility
`unchanged` for runtime contracts and `improved` for responsive Workspace CSS;
UX `improved, still blocked` because reversible action trust is better but the
whole workbench still needs user acceptance; performance `unchanged` because
the stack is bounded and uses local JSON snapshots only for editor state;
maintainability `improved` because mutations share one wrapper; observability
`improved` through visible/ARIA recent-action state; security `unchanged`
because no credential or network path changed.

Residual `blocked`: this does not complete whole-workbench flagship acceptance,
cross-surface command history, multi-clip versioning, persistent project
history, backend material payload versioning, packaged/native evidence,
low-resource measurement, real-user approval, independent main-client binding
or hardware readback. If later slices connect history to execution, they must
add explicit safety boundaries proving undo never implies physical rollback.

## 2026-08-11 Source Adapter Intake-Only Ownership Slice

Base commit and rollback point: `320dbb8` (`checkpoint: compact global judgment
dock`) on branch `GDDZ`. Worktree at round start was clean except unrelated
untracked `tmp/`, which remains untouched. Scope is the production Workspace
source panel, `WaveformStudio.vue`, `DglabPulseReplayStudio.vue`,
`YcyReplayStudio.vue`, focused layout/browser contracts and durable planning
records. No backend route, scheduler, independent main-client transport, BLE,
MQTT, firmware, credential, authorization token or physical-device binding is
authorized or edited; hardware evidence remains `blocked`.

### Before Action

Actual-use script: a user opens `工作区`, keeps the central timeline visible,
and taps `波形库`, `导入文件` or `录制动作` only to add or inspect source
materials. The user should not see another small playback studio under the
timeline asking for `试用设备`, `播放设备`, `确认播放`, `停止回放` or
`停止当前波形`; concrete devices, channels, clips, preview, stop and blockers
belong to the unified timeline and its selected-object inspector. If a source
adapter needs old single-device replay for migration comparison, that behavior
may remain in standalone compatibility mode only.

False assumption being corrected: `intakeOnly` previously only wrapped the old
execution panels in a collapsed `details`, which made tests pass but preserved
the wrong responsibility. That is a classic AI-scaffold failure: the UI looked
smaller while still carrying a second owner for playback, device choice,
confirmation and stop. The correct assumption is source adapters are inputs to
one creator-tool object model: `source pool -> timeline -> concrete devices ->
capability tracks -> clips -> playhead/preview -> inspector -> routing`.

Sibling audit: edited surfaces are the three embedded Workspace source adapters
and the Workspace source-panel summary. Adjacent siblings checked are static
layout contracts, browser source switching, YCY microphone-follow controls,
DG-Lab Pulse replay controls, generic waveform trial controls and the material
pool source buttons. Broader siblings remain `blocked` for later rounds:
conversation repair projections, Settings diagnostics/device control, global
pet compact/expanded state, SillyTavern compatibility HUD and packaged native
Workspace evidence.

Invocation evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed; reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`,
requirements charter, long-term action plan, product roadmap, managed ledger,
verification matrix, this ledger, `ui-ux-pro-max` `SKILL.md`,
`quick-reference.md`, `pro-rules.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md` and
`design-system/xiaonian-waveform-workbench/MASTER.md`; checked `npx` for
Playwright availability. Ran `ui-ux-pro-max` design-system query `desktop
companion waveform scene editor Apple-like dense creator workspace direct
manipulation` with variance `8`, motion `6`, density `8`; UX query `source
intake material pool no duplicate editor direct manipulation` returned zero
results, so this slice falls back to the built-in priority rules and project
Signal Loom rules for duplicate ownership; Vue stack query `Vue desktop
interactive editor tabs file import stateful button responsive accessibility`
selected semantic elements and dynamic ARIA. Rejected raw design-system output:
minimal single-column marketing, large whitespace as quality proof, default
violet/cyber palette, all-monospace HUD, decorative motion and React/Tailwind
imports.

Aceternity evidence: `npm run design:aceternity:list -- --offset 0/100/200
--limit 100` returned all `276` registry items. Viewed `@aceternity/file-upload`,
`@aceternity/tabs` and `@aceternity/stateful-button`; adopted only transferable
principles: friendly file intake, active source capsules and state feedback
inside the same action region. Rejected direct React/Tailwind/Radix/Motion/
dropzone imports, hover-only discovery, marketing hero blocks, giant component
galleries and any file-upload/replay pattern that creates a second workbench.
Closeout refresh also reran `ui-ux-pro-max` searches for `desktop companion
waveform creative workspace apple intuitive dense tool`, `direct manipulation
timeline workspace accessibility responsive` and `app store pink dark fira
creator tool`, then reran the Aceternity list at offsets `0/100/200` and viewed
`@aceternity/file-upload`, `@aceternity/tabs` and `@aceternity/stateful-button`.
Adopted again: dense task-bearing hierarchy, responsive no-horizontal-scroll
checks, touch/focus accessibility, file-intake affordance, active capsules and
stateful feedback. Rejected again: marketing/layout-only Bento, giant cards,
hover-only critical controls, all-monospace or cyber skin, direct React/
Tailwind/Radix/Motion/dropzone imports and any effect that hides timeline,
STOP/status, blockers or source ownership.

One-step horizon: hide old replay/trial/microphone-follow execution controls
when the components are embedded with `intakeOnly`, keep standalone compatibility
behavior guarded, and update browser/static tests to fail if duplicate controls
return. Ten-step horizon: later persistent material library, YCY/DG-Lab import
adapters, generated clips, undo/history and source-specific compatibility can
share one timeline owner instead of re-splitting by file format or brand.
Hundred-step horizon: as YCY/Yokonex, DG-Lab, CUNZHI01 and future devices expand,
brand/file adapters must remain pluggable translators; otherwise every new
protocol will regrow a shallow page and destroy the flagship one-page workspace.
Counterfactual: hiding execution controls could remove a useful migration
escape hatch. Guard: this slice keeps standalone compatibility behavior and
runtime functions intact; only the embedded Workspace intake surface loses the
duplicate owner.

Planned falsification tests: static contracts must prove `WorkspaceView` embeds
sources with `intakeOnly`, source summary no longer advertises `兼容工具`, old
`intakeOnly ? details : div` compatibility wrappers are gone, and replay/trial/
microphone-follow sections are guarded by `!props.intakeOnly`. Browser
verification must open each real source panel and prove no embedded panel shows
`试用设备`, `播放设备`, `确认播放`, `预览确认`, `停止回放`,
`停止当前波形`, old compatibility wrappers or YCY microphone-follow execution
controls while source intake and the main timeline still render.

### Result And Evidence

- `implemented`: `WorkspaceView.vue` source-panel copy now describes the source
  panel as `加入统一时间线`, not `素材入口与兼容工具`, so the embedded source
  surface no longer advertises old playback/tool ownership.
- `implemented`: `WaveformStudio.vue`, `DglabPulseReplayStudio.vue` and
  `YcyReplayStudio.vue` keep standalone compatibility behavior behind
  `!props.intakeOnly`, while embedded Workspace mode hides legacy trial/replay
  execution panels. YCY embedded intake also hides `麦克风跟随`, because that
  is device execution/control rather than material intake.
- `mock-tested`: `tests/frontend/layout-contract.test.mjs` now guards that the
  Workspace embeds source components with `intake-only`, rejects the old
  `兼容工具` summary, rejects `details` compatibility wrappers inside embedded
  intake and requires `!props.intakeOnly` guards for generic waveform, DG-Lab
  and YCY standalone execution sections.
- `mock-tested`: `scripts/verify-waveform-workspace-browser.js` now opens each
  real source panel in the production browser matrix and rejects
  `兼容工具`, `兼容试用`, `兼容回放`, `试用设备`, `播放设备`, `确认播放`,
  `预览确认`, `停止回放`, `停止当前波形`, old compatibility wrapper
  selectors and embedded YCY microphone-follow execution controls. The closeout
  rerun first exposed a verifier state leak: opening source panels for the new
  check, then clicking source adapters later in the library flow, could leave
  the source panel expanded and pollute continuous `320px` resize checks with
  off-screen legacy-source content. The script now collapses Workspace
  disclosures after source-specific checks and after each continuous viewport
  change, preserving strict visual checks without weakening them.
- `mock-tested`: focused verification passed after implementation:
  `node --test tests/frontend/layout-contract.test.mjs` (`32/32`),
  `node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`),
  `node --check scripts/verify-waveform-workspace-browser.js`,
  `npm run build`, `git diff --check` and
  the final `npm run verify:waveform-workspace:browser`. The browser verifier reported
  `embeddedSourceIntakeOnly: true` while retaining the existing focused matrix:
  `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`,
  continuous resize, `125%` zoom, keyboard order, JSON intake, CUNZHI
  fail-closed mutation control, candidate generation blocking, NLE
  device/channel visualization, transparent templates and output-free
  plan-only compilation.

### Hostile Review

This slice removes a duplicate owner from the embedded Workspace source panels;
it does not redesign the full one-page workbench. The old single-device
trial/replay flows remain available only when those components are opened as
standalone compatibility surfaces, so migration comparison is preserved without
polluting the primary timeline. The most important remaining risk is that
future import, recording or provider adapters could regrow their own playback,
confirmation, device selector, stop button, file gallery or hidden expert board
unless the new static/browser contracts stay broad.

No hardware, scheduler, independent main-client transport, BLE, MQTT,
credential, permission, model route or real-device binding changed. The
evidence is focused UI/contract evidence only. Whole-workbench flagship
acceptance, persistent material-library management, richer timeline editing,
large-width composition, phone lower-priority panel access, packaged/native,
low-resource, real-user and hardware readback evidence remain `blocked`.

Quality dimension assessment: functionality `improved` for source-adapter
ownership and duplicate-studio prevention; safety `unchanged` because the
slice hides embedded execution controls and touches no output route; evidence
integrity `improved` through static and real-browser negative checks;
installation `unchanged`; compatibility `unchanged` because standalone legacy
flows remain guarded; UX `improved` for the focused intake surface while full
Workspace acceptance remains `blocked`; performance `unchanged` beyond build
and browser matrix; maintainability `improved` by making `intakeOnly`
semantics explicit; observability `unchanged`; security `unchanged`.

## 2026-08-11 Global Judgment Compact Dock Slice

Base commit and rollback point: `9bafc90` (`checkpoint: add waveform material
duplicate hints`). Worktree at round start is clean except unrelated untracked
`tmp/`, which is not touched. Scope is the native desktop shell global
advanced-judgment strip, its visual/state semantics, focused layout contracts,
browser verification and durable planning records. No scheduler output route,
independent main-client transport, BLE, MQTT, firmware, credentials or physical
device binding is changed; hardware evidence remains `blocked`.

### Before Action

Actual-use script: a user opens XiaoNian on the Workspace, sees the global
judgment strip above the workbench, and needs to trust in one glance: who is
currently connected, whether output is zero, whether sensing has fresh data,
whether safety is confirmed, whether the model is configured, and where to
repair chain/log details. They should not feel that the client inserted another
control center above the task, nor should they lose first-screen timeline and
device context at tablet or phone widths. The strip must stay tappable and
repairable, but visually read as a compact command/status dock, not a row of
large generated cards.

False assumption to kill: the previous strip was "acceptable" because browser
tests proved no clipping and because phone checks kept it under a broad height
limit. That only proved geometry. It did not prove flagship-quality hierarchy:
the link and record actions still occupied a full button block at tablet
widths, the four status tiles still looked like peer cards, and the surface
could visually compete with the Workspace hero instead of supporting it.

Latest commit audit: `9bafc90` correctly added same-shape material identity and
browser caught a 768px title-clipping regression, but the round stayed inside
the material pool. It did not address the known tablet strip density debt,
diagnostic-policy presentation debt or duplicate-source-studio risk. The new
slice must not touch material ordering or output-free scene compilation unless
verification reveals a direct regression.

Invocation evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed; reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`,
requirements charter, long-term action plan, product roadmap, managed ledger,
verification matrix, this ledger, `ui-ux-pro-max` `SKILL.md`,
`quick-reference.md`, `pro-rules.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md` and
`design-system/xiaonian-waveform-workbench/MASTER.md`. Ran `ui-ux-pro-max`
design-system query `desktop companion waveform scene editor Apple-like dense
creator workspace direct manipulation` with variance `8`, motion `6`, density
`8`; UX query `timeline direct manipulation current value controls compact
status rail keyboard accessibility`; and Vue stack query `Vue desktop
interactive editor timeline cards responsive reduced motion`. Selected rules:
visible status, keyboard/touch access, no horizontal primary scroll,
recognition over recall, compact high-density layout, semantic command/state
separation, 150-300ms cause-effect feedback and reduced-motion safety. Rejected
raw recommendations: marketing single-column landing, large whitespace as
quality proof, default violet/cyber palette, all-monospace HUD, hover-only
navigation and decorative motion without task causality.

Aceternity evidence: the local registry returned `276` items across offsets
`0`, `100` and `200`. Viewed `@aceternity/timeline`,
`@aceternity/bento-grid`, `@aceternity/floating-dock`,
`@aceternity/stateful-button` and `@aceternity/background-lines`. Adopted only
transferable principles: a compact dock-like action cluster, stateful pressed/
open feedback, parent-child bento hierarchy, subtle line ambience and timeline
continuity. Rejected direct React/Tailwind/Radix/Motion imports, hover-expanding
macOS-dock physics, scroll-story timelines, infinite path animation, marketing
hero blocks, component-gallery surfaces and any effect that hides STOP/status/
repair or pushes the Workspace task below the fold.

One-step horizon: make the existing `StatusCockpit.vue` strip visually denser
and more semantic without changing state ownership or route behavior; rollback
is this commit. Ten-step horizon: the same compact projection must be reusable
beside conversation, games, story, voice and pet actions without recreating
device/control pages. Hundred-step horizon: the global strip becomes the stable
cross-platform safety/status language while each platform adapts placement and
gesture conventions; it must not hardcode desktop-only hover or a single
brand/device mental model. Counterfactual: if the compact dock hides too much
state, the correct fix is not a separate control center, but in-place concise
status plus exact repair panels.

Planned falsification tests: static contracts must fail if chain/record return
as full-height block buttons at tablet width, if status tiles lack compact
metrics, if link/log actions are not labelled for assistive access, or if the
old 768 layout budget remains. Browser verification must prove at 768px that
the global command area and dashboard capsule are shorter than before while
link/log remain visible 44px targets, and at 320/375px that the strip remains
compact without hiding STOP, status labels or the first real timeline lane.

### Result And Evidence

- `implemented`: `frontend/src/components/StatusCockpit.vue` now treats `链路`
  and `记录` as labelled dock actions with Lucide glyphs, `title` and
  `aria-label`, instead of pure text blocks. The actions still open the same
  `FlowPanel` projections and do not create a new control page or duplicate
  state owner.
- `implemented`: `frontend/src/styles/desktop.css` changes the global
  `flow-dashboard__actions` region from a block grid into a compact flex dock
  with 44px minimum targets and restrained visual weight.
- `implemented`: `frontend/src/styles/native-desktop.css` tightens the
  `max-width: 900px` global strip budget from a `62px` dashboard target to
  `54px`, shortens tablet tile targets from `50px` to `46px`, keeps link/log
  at 44px minimum, and preserves phone compactness rules.
- `mock-tested`: `tests/frontend/layout-contract.test.mjs` now rejects the old
  tablet budget and requires the compact dock, 44px actions and assistive
  labels. It also updates the command-audit assertion so `记录` can be a
  labelled state action instead of a plain text button.
- `mock-tested`: `scripts/verify-waveform-workspace-browser.js` tightened the
  768px global strip acceptance from `commandHeight <= 92` and
  `dashboardHeight <= 78` to `commandHeight <= 82` and `dashboardHeight <= 66`,
  while still requiring visible `链路` / `记录` 44px targets.
- `mock-tested`: final focused verification passed:
  `node --test tests/frontend/layout-contract.test.mjs` (`31/31`),
  `node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`),
  `node --check scripts/verify-waveform-workspace-browser.js`, `git diff --check`,
  `npm run build` and `npm run verify:waveform-workspace:browser`. The browser matrix covered
  `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous
  resize `320..1920`, 125% zoom at effective `819x720`, keyboard order, JSON
  intake, CUNZHI fail-closed mutation control, candidate generation blocking,
  NLE device/channel visualization, transparent templates and output-free
  plan-only compilation. Manual screenshot review inspected
  `768-light-library.png`, `320-light-library.png` and `1440-dark-library.png`.
- `implemented`: closeout documentation cleanup in the roadmap, requirements
  charter, long-running plan, capability audit, managed ledger and Signal Loom
  design-system files now marks the older tablet-strip density and raw
  diagnostic-sampling debts as superseded by focused `mock-tested` slices while
  preserving the real remaining risks: large-width global composition polish,
  phone access for lower-priority `链路`/`记录`, duplicate source-adapter studios,
  packaged/native, low-resource, real-user and hardware evidence.

### Hostile Review

This slice removes a visible tablet-density defect from the highest-priority
status projection without changing state ownership. It does not claim that the
global strip is final Apple-level design: desktop large-width action styling,
phone access to lower-priority link/log panels, task-local projections for
story/games/voice/pet and real Electron/native matrices still need later work.
It also does not solve the larger one-page Workspace acceptance gap, persistent
material library, multi-clip editing, undo/history, low-resource proof or
hardware evidence.

Quality dimension assessment: functionality `unchanged` because the same
panels remain available and no output route changed; safety `unchanged` because
STOP/status ownership is preserved and no scheduler is touched; evidence
integrity `improved` through stricter tablet browser height gates and updated
static contracts; installation `unchanged`; compatibility `unchanged` for
packaged/Tavern/native paths; UX `improved` for tablet/global-status density
while whole-product visual acceptance remains `blocked`; performance
`unchanged` because the slice uses static CSS and Lucide icons already in the
bundle; maintainability `improved` by encoding the dock pattern in tests;
observability `unchanged`; security `unchanged`, with no secrets or tokens
handled.

## 2026-08-11 Persistent Material Records Slice

Base commit and rollback point: `8ea8346` (`checkpoint: natural waveform material
preview`). Worktree at round start is clean except unrelated untracked `tmp/`,
which is not touched. Scope is the production waveform workspace material pool,
the output-free waveform project draft model, focused CSS/static/browser
contracts and durable ledgers. No independent main-client transport, BLE, MQTT,
firmware, credentials, scheduler output route or physical device binding is
changed; hardware evidence remains `blocked`.

### Before Action

Actual-use script: a user opens `工作区`, sees one compact `波形池`, drags or
previews mini waveform cards, imports a DG-Lab Pulse file or asks XiaoNian to
generate the current feel, and expects the new material count/card to appear in
the same pool without scrolling into a second gallery. If the current track is
editable, the new waveform should be directly assignable from the same card
rail. The user can mark a useful card as a favorite and see that recognition
state persist without deleting source waveforms or hiding the timeline. Stop,
status, blockers and output-free preview remain visible; no physical output is
authorized.

False assumption to kill: the previous material pool felt richer because cards
could preview, reorder, hide, restore and batch `铺到轨道`, but the visible pool
still behaved too much like a transient projection of `state.waveforms`. It did
not yet prove that user-created/imported/favorited material records could grow
the same compact pool and survive a normal reload/context change. That gap
risks recreating duplicate DG-Lab/YCY source studios or a giant gallery later.

Invocation evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed; reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`,
requirements charter, product roadmap, managed ledger, verification matrix,
this ledger, `ui-ux-pro-max` `SKILL.md`, `quick-reference.md`, `pro-rules.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md` and
`design-system/xiaonian-waveform-workbench/MASTER.md`. Ran `ui-ux-pro-max`
design-system query `desktop companion waveform scene editor natural direct
manipulation Apple-like dense creator workspace` with variance `8`, motion `6`,
density `8`; UX query `timeline direct manipulation current value controls
compact material cards keyboard accessibility`; and Vue stack query `Vue desktop
interactive editor timeline cards responsive`. Selected rules: keyboard
accessibility, visible focus, semantic command/state separation, current values
outside expansion, compact high-density layout, no horizontal primary scroll,
state feedback within the action region and reduced-motion safety. Rejected raw
recommendations: marketing single-column landing, large whitespace as proof of
quality, default violet/cyber skin, newsletter CTA structure, all-monospace UI
and decorative motion without task causality.

Aceternity evidence: current registry list again returned `276` items via
offsets `0`, `100` and `200`. Viewed `@aceternity/timeline`,
`@aceternity/bento-grid`, `@aceternity/file-upload` and
`@aceternity/stateful-button` in this round; prior project records also keep
`draggable-card`, `focus-cards`, `tabs` and `background-lines` as reference
families. Adopted only transferable ideas: timeline continuity, bento
parent-child hierarchy, friendly file intake, selected-card/state feedback,
active capsules and lightweight ambience. Rejected direct React/Tailwind/Radix/
Motion/dropzone imports, hover-only blur, fling-card physics, scroll-story
timelines, randomized long-running SVG paths, marketing heroes, infinite
marquees and any separate component-gallery surface.

Planned falsification tests: static contracts must fail if material
create/favorite persistence is absent, if DG-Lab imported Pulse cannot become a
same-pool material record, if favorites only exist in chat memory, if hidden or
favorite operations mutate `state.waveforms`, if source adapters regrow into
duplicate material studios, or if Aceternity runtime imports enter production.
Browser verification must prove the exact production pool can generate and save
a new output-free material card, favorite it, preserve compact mini-card
metadata, keep expanded actions in place, and still pass required width/theme/
source/resize/zoom/keyboard, material preview/reorder/batch/hide/restore and
output-free plan-only compilation checks.

### Result And Evidence

- `implemented`: `frontend/src/waveformProjectDraft.mjs` now lets `导入文件`
  and `录制动作` produce same-pool `materials.waveforms` records instead of
  remaining source-only projections. DG-Lab imports carry `sourceLabel:
  导入文件`, `recordKind: imported` and electrical track context; YCY recordings
  carry `sourceLabel: 录制动作`, `recordKind: recorded` and their typed actuator
  track context.
- `implemented`: `frontend/src/components/SceneProjectPanel.vue` adds a
  workbench-local material-record layer under
  `xiaonian.signalLoom.materialRecords.v1`, persisted through `localStorage`.
  It stores material order, hidden material ids and favorite material ids
  without mutating `state.waveforms`, chat memory or assigned timeline tracks.
- `implemented`: compact `波形池` mini cards now expose a semantic favorite
  control with `aria-pressed`, a visible star state and collapsed-pool
  recognition copy. Favorited materials stay promoted in the compact rail so
  the user does not need to reopen a management board just to find a known
  useful waveform.
- `implemented`: `frontend/src/styles/workspace.css` adds a restrained rose
  favorite state using the existing workspace token family and preserves phone
  touch/reach constraints.
- `mock-tested`: `tests/frontend/layout-contract.test.mjs` now guards the
  material-record storage key, read/write helpers, favorite state, visible
  favorite control, no `state.waveforms` mutation, no chat-memory favorite
  persistence and no incompatible Aceternity runtime imports.
- `mock-tested`: `tests/frontend/waveformProjectDraft.test.mjs` now proves
  DG-Lab imported Pulse and first-party YCY recordings enter the same material
  contract with correct source labels, record kinds and track semantics.
- `mock-tested`: `scripts/verify-waveform-workspace-browser.js` clears the
  material-record storage before the matrix, then favorites a production
  compact material card, checks same-card visible state, verifies stored
  `favoriteIds`, reloads the page and proves the favorited card remains visible
  and marked in the compact pool.
- `implemented`: current UI/reference evidence was refreshed in this round:
  `ui-ux-pro-max` design-system, UX and Vue stack searches ran; Aceternity
  registry pages at offsets `0`, `100` and `200` each reported `276` items; and
  `@aceternity/timeline`, `@aceternity/bento-grid`,
  `@aceternity/file-upload` and `@aceternity/stateful-button` were inspected as
  reference only. Adopted principles remain compact task-bearing hierarchy,
  timeline continuity, friendly file/material intake and stateful feedback;
  rejected pieces remain direct React/Tailwind/Motion/dropzone imports,
  marketing heroes, large empty landing layouts, purple/cyber defaults,
  hover-only behavior and decorative motion detached from task causality.
- `mock-tested`: current final focused verification passed:
  `node --test tests/frontend/layout-contract.test.mjs` (`31/31`),
  `node --test tests/frontend/waveformProjectDraft.test.mjs` (`18/18`),
  `node --check scripts/verify-waveform-workspace-browser.js`,
  `npm run build`, `git diff --check` and
  `npm run verify:waveform-workspace:browser`. The browser run reported
  `mock-tested` evidence across `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920` resize, 125% zoom, keyboard
  order, JSON intake, CUNZHI fail-closed mutation control, candidate blocking,
  transparent templates, virtual preview and favorite reload persistence.

### Hostile Review

This slice removes one important future trap: imported/recorded/favorited
materials now have a same-pool persistence seam, so the next round should not
create a second DG-Lab gallery, YCY recorder studio or separate "favorite
library" page. It is still deliberately narrow. The storage is local to the
browser profile, not a backend material database, sync model, migration format
or full project file. Imported Pulse payload persistence, generated waveform
records, deletion/restore history, undo, duplicate detection, versioned
materials, animated/full waveform preview and project migration remain
unfinished. A corrupted `localStorage` value degrades safely to an empty record
state, but multi-window conflict, profile reset and export/import behavior are
not proved.

The current UI is also not accepted as a flagship one-page workbench. This
change makes the existing compact pool more honest and continuous, but it does
not solve the user's larger critique about global composition, duplicate
responsibilities, tablet strip density, diagnostic raw-ms controls, full
multi-clip editing or the need for a beautiful Apple-like task surface. No
scheduler route, main-client transport, physical output, BLE, MQTT, firmware,
credential path or hardware binding changed; hardware evidence remains
`blocked`.

Quality dimension assessment: functionality `improved` for same-pool source
adapter records and persistent favorite recognition; safety `unchanged` because
the slice remains output-free and touches no scheduler; evidence integrity
`improved` because the browser verifier now proves reload persistence and exact
card state; installation `unchanged`; compatibility `unchanged` for packaged
and Tavern paths because they were not exercised; UX `improved` for material
recognition while whole-workbench acceptance remains `blocked`; performance
`unknown` beyond the focused browser matrix; maintainability `improved` through
localized helpers and static contracts; observability `unchanged`; security
`unchanged`, with no secrets or tokens stored.

## 2026-08-10 Material Direct Reorder Slice

Base commit and rollback point: `5169291` (`checkpoint: add material workbench
management`). Worktree at round start is clean except unrelated untracked
`tmp/`, which is not touched. Scope is the production waveform workspace
material shelf in `SceneProjectPanel.vue`, focused CSS, static contracts,
browser verification and durable planning records. No backend scheduler,
watchdog, independent main-client transport, BLE, MQTT, firmware, credentials,
real device binding or physical output is changed; hardware evidence remains
`blocked`.

### Before Action

User correction: visible `前移` / `后移` buttons make material ordering feel like
backend data maintenance instead of a natural waveform workbench. The false
assumption in the previous checkpoint was that adding order buttons made
material management sufficiently usable. It did not: the main interaction
should be direct spatial reorder, with keyboard or assistive alternatives as
fallback only. This slice replaces the primary order controls with a visible
drag/reorder affordance on the real material card, stateful drop feedback and
keyboard-accessible movement, while preserving preview, hide, restore and the
mobile first-lane guard.

Invocation evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed;
reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`, product
roadmap, requirements charter, long-term action plan, verification matrix,
managed ledger, this ledger, `ui-ux-pro-max` `SKILL.md`,
`quick-reference.md`, `pro-rules.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md` and
`design-system/xiaonian-waveform-workbench/MASTER.md`. Ran `ui-ux-pro-max`
searches for `desktop waveform material shelf drag reorder direct manipulation
keyboard accessible touch`, design-system query `desktop companion waveform
workbench material cards direct manipulation one page operational` with
variance `8`, motion `6`, density `7`, and Vue stack query `vue drag reorder
material cards keyboard focus responsive reduced motion`. Selected rules:
keyboard access for all functionality, touch targets and spacing, visible
ARIA labels, focus states, no hover-only discovery, direct manipulation,
150-300ms cause-effect state feedback, reduced motion and rendered-output
testing. Rejected raw recommendations: pricing/newsletter patterns, Roboto as
a hard product font, marketing CTA structure, hover-only focus-card blur,
inertial fling physics, direct React/Tailwind/Motion/dropzone imports and
purple/cyber defaults.

Aceternity evidence: current registry list returned `276` items at offsets
`0`, `100` and `200`. Searches found draggable (`8`), timeline (`16`) and
focus-card (`20`) families; viewed `@aceternity/draggable-card`,
`@aceternity/focus-cards`, `@aceternity/timeline`,
`@aceternity/stateful-button` and `@aceternity/file-upload`. Adopted only
transferable principles: visible drag boundary, real-time selected/drop
feedback, focus-card emphasis for the active material, timeline continuity,
stateful command feedback and friendly intake language. Rejected direct
component code, fling-card physics, hover-only blur, scroll-story timelines,
infinite loaders and any effect that hides STOP/status/blockers/repair or
turns the shelf into a component-gallery sample.

Planned falsification tests: static contracts must fail if material cards
return to user-facing `前移` / `后移` order buttons, if they lack a visible drag
handle, if drag/drop state is missing, if keyboard movement has no handler, if
Aceternity React/Tailwind/Motion/dropzone code is imported, or if hide/restore
mutates source materials. Browser verification must prove the exact production
shelf exposes a direct drag/reorder affordance, can reorder two visible
material cards, reports the changed order in the same shelf, still supports
preview lock, hide and restore, and still passes the width/theme/source/
continuous-resize/zoom/keyboard and mobile first-viewport checks.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` replaces the visible `前移` / `后移`
  material order buttons with a production `scene-project__material-grip`
  drag/reorder affordance on each sortable material card. The card itself still
  assigns material to the selected track; preview lock, hide and restore remain
  separate actions.
- `implemented`: material shelf state now tracks `dragId`, `dropId` and
  `lastMovedId`, announces `拖动中 · 放到目标素材即可重排`, highlights drop
  targets, confirms `已调整顺序`, and clears transient ordering feedback when the
  user switches to intake-only sources such as `导入文件` or `录制动作`.
- `implemented`: keyboard and assistive fallback uses `Alt+ArrowLeft`,
  `Alt+ArrowRight`, `Alt+ArrowUp` and `Alt+ArrowDown` on the material card or
  grip. This preserves access without presenting forward/back buttons as the
  primary UI.
- `implemented`: `workspace.css` adds visible grip dots, drag/drop/last-moved
  states and compact phone affordances while keeping the mobile first-viewport
  guard.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  with static guards for direct reorder affordance, drag/drop state, keyboard
  movement, no material-control `前移` / `后移` labels, no incompatible Aceternity
  runtime imports and no source-material deletion pattern.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed, preserving the output-free `xiaonian.scene-project.v2` draft model.
- `implemented`: `npm run build` passed after the final UI/source-state fixes.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed for
  `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous
  resize, 125% zoom, keyboard order, direct material drag reorder, preview
  lock, hide, restore, JSON intake, CUNZHI fail-closed, candidate blocking,
  transparent templates and output-free virtual preview. During this round the
  browser verifier exposed three useful problems before the final pass: phone
  grip text was hidden and needed an accessible-label assertion instead of a
  desktop-only text assumption; a stale `frontend/dist` run could falsely
  replay a 320px first-lane failure until the build was refreshed; and
  `lastMovedId` polluted `导入文件` / `录制动作` source status until transient
  reorder feedback was cleared on source switch and intake status was given
  priority.
- `implemented`: visually inspected
  `output/playwright/waveform-workspace/1024-light-library.png`,
  `output/playwright/waveform-workspace/320-light-library.png` and
  `output/playwright/waveform-workspace/768-dark-library.png`. Desktop shows
  sortable material cards with grip strips and no `前移` / `后移` order buttons;
  phone keeps the selected material shelf, source adapters, first device and
  A/B channel cards above the STOP bar. This is visual sanity evidence, not
  final user acceptance.
- `implemented`: `git diff --check` passed.

### Hostile Review

This is the right direction for the specific defect class, but it is still not
the final "one-page silky" waveform editor. Reorder state is workbench-local
and not yet a persistent imported/generated/favorited material library. Mobile
keeps only the currently relevant compact card visible to preserve first-lane
reach, so full phone material management still needs a later dedicated flow
that does not reintroduce horizontal hidden scrolling or push real tracks below
STOP. The drag operation has mouse/pointer and keyboard evidence in the focused
browser matrix, but packaged/native, low-resource, real-user and physical
device evidence remain `blocked`. Multi-clip drawing/copying, true output-free
hold/hover preview, undo/history, template share/migration and persistent
material records remain P0.

Quality dimension assessment: functionality `improved` for direct material
reorder and non-primary keyboard movement; safety `unchanged` because the
feature remains output-free and touches no scheduler; evidence integrity
`improved` because browser checks caught stale-artifact and source-state
contamination; installation `unchanged`; compatibility `unchanged`; UX
`improved` for the reported button-pattern defect while final product
acceptance remains `blocked`; performance `unknown` beyond focused browser
checks; maintainability `improved` through localized reorder state and tests;
observability `unchanged`; security `unchanged`.

## 2026-08-10 Material Workbench Management Slice

Base commit and rollback point: `a61af4b` (`checkpoint: salvage waveform
material pool`). Worktree at round start is clean except unrelated untracked
`tmp/`, which is not touched. Scope is the production waveform workspace
material shelf in `SceneProjectPanel.vue`, focused CSS, static contracts,
browser verification and durable planning records. No backend scheduler,
watchdog, independent main-client transport, BLE, MQTT, firmware, credential,
real device binding or physical output is changed; hardware evidence remains
`blocked`.

### Before Action

Latest user correction: the previously rejected outside sample still contains
borrowable structure. The right implementation is not a new concept page and
not a blanket rejection; it is a production salvage step that turns the real
material shelf from display-only cards into a small workbench-local management
layer. The false assumption in the previous checkpoint was that visible cards
plus output-free preview copy were enough. They were not: a real workbench
needs safe local ordering, remove/hide, restore and preview state without
deleting the user's actual waveform library.

Invocation evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed;
reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`, product
roadmap, requirements charter, verification matrix, managed ledger, this
ledger, `ui-ux-pro-max` `SKILL.md`, `quick-reference.md`, `pro-rules.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md` and
`design-system/xiaonian-waveform-workbench/MASTER.md`. Ran `ui-ux-pro-max`
searches for `desktop waveform material management sortable cards output-free
preview direct manipulation`, design-system query `desktop companion waveform
workbench one-page operational material pool multi device` with variance `8`,
motion `5`, density `7`, and Vue stack query `vue desktop timeline material
cards keyboard focus responsive no table`. Selected rules: visible focus,
semantic controls, no horizontal-scroll primary workflow, rendered-output
tests, 150-300ms state feedback, reduced motion and state near the action.
Rejected as production defaults: App Store landing, Roboto as a hard product
font, marketing hero, parallax scroll as workflow, global purple/cyber skin
and generic z-index spectacle. This is not a blanket ban on screenshot-style
task focus, pink/dark ambience or Fira technical typography; those require a
sample and a salvage table before any production adoption.

Aceternity evidence: current registry list returned `276` items at offsets
`0`, `100` and `200`. Searches found timeline (`16`), draggable (`8`),
stateful button (`3`), file upload (`5`), bento (`32`), focus cards (`20`)
and background lines (`5`). Viewed `@aceternity/timeline`,
`@aceternity/draggable-card`, `@aceternity/stateful-button`,
`@aceternity/file-upload`, `@aceternity/bento-grid`,
`@aceternity/focus-cards` and `@aceternity/background-lines`. Adopted only
transferable principles: progress/spine continuity, parent-child card
hierarchy, stateful command feedback, friendly intake/status, selected-card
focus, visible drag/order affordances and low-cost signal ambience. Rejected
direct React/Tailwind/Motion imports, inertial fling cards, hover-only blur,
scroll narrative timelines, infinite marquee, animated shader backgrounds and
any sample that hides STOP/status/blockers/repair or invents parallel state.

Planned falsification tests: static contracts must fail if the material shelf
lacks workbench-local order/hide/restore/preview state, if hide/delete mutates
`state.waveforms`, if nested standalone sample/gallery surfaces return, if
Aceternity React/Tailwind/Motion code is imported, or if controls revert to
raw source-shaped tabs. Browser verification must prove the exact production
shelf exposes sortable/manageable material cards, can lock an output-free
preview state, can hide and restore a material without losing the source
adapters, and still passes width/theme/source/continuous-resize/zoom/keyboard
and first-viewport checks.

Follow-up persistence note for the user's "some parts are still borrowable"
correction: reran `ui-ux-pro-max` design-system query `desktop companion
waveform scene editor natural direct manipulation bento timeline glass` with
variance `8`, motion `7`, density `7`; reran UX query `timeline direct
manipulation drag resize current value control keyboard accessibility`; and
reran Vue stack query `Vue performance interactive editor drag timeline
responsive`. The raw result again pushed Bento/hero/cyber-ish energy, but the
adopted part is only functional focus, hierarchy, direct manipulation,
visible focus, keyboard reachability, no horizontal-scroll primary workflow,
state feedback and responsive text integrity. Also reran the Aceternity list at
offsets `0`, `100` and `200`, confirming `276` registry items, and viewed
`@aceternity/timeline`, `@aceternity/bento-grid`,
`@aceternity/file-upload`, `@aceternity/stateful-button`,
`@aceternity/focus-cards`, `@aceternity/draggable-card`,
`@aceternity/tabs`, `@aceternity/floating-dock`,
`@aceternity/background-lines` and `@aceternity/loader`.
`@aceternity/empty-state-with-cards` was listed but blocked by registry
authorization, so it is recorded as unavailable evidence rather than silently
claimed. Additional rejected pieces: Radix/React/dropzone/Motion imports,
hover-only dock magnification, scroll-story timelines, fling-card physics,
randomized infinite SVG backgrounds and glitch loaders. Additional salvage:
current-value controls, active capsules, visible drag/resize boundaries,
friendly intake, selected-card focus, lightweight loading state and empty-state
structure for later production translation.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` now keeps a workbench-local
  `materialWorkbench` state for visible order, hidden material ids and the
  current output-free preview lock. This is local shelf state, not a mutation
  of the source waveform library.
- `implemented`: material cards expose management controls for move earlier,
  move later, preview/close preview and hide from current workbench; hidden
  materials can be restored through the same shelf without deleting source
  entries or creating another gallery surface.
- `implemented`: hiding a material no longer changes the selected track's
  assigned material. If the assigned material is hidden from the shelf, the
  timeline/editor keeps the assignment and the hidden material remains
  recoverable.
- `implemented`: `workspace.css` adds responsive card, management-control and
  restore-state styling while preserving the mobile summary/rail/source order.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  with static guards for workbench-local order/hidden/preview state, visible
  material controls, restore affordance, no `state.waveforms` deletion pattern,
  no standalone sample/gallery surface and no incompatible Aceternity runtime
  imports.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed, preserving the output-free `xiaonian.scene-project.v2` draft and
  compiler contracts.
- `implemented`: `npm run build` passed for the current production frontend.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed after it
  first caught and the implementation fixed three regressions: hidden material
  replacing the active timeline material, `320px` first real lane loss below
  STOP, and clipped phone material action labels. The final run covered
  `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous
  resize, 125% zoom, keyboard order, preview lock, hide, restore, JSON intake,
  CUNZHI fail-closed, transparent templates and output-free virtual preview.
- `implemented`: visually inspected
  `output/playwright/waveform-workspace/320-light-library.png` and
  `output/playwright/waveform-workspace/1024-light-library.png`. Phone shows
  the global state strip, workbench title, material shelf, first device and
  A/B channels from scroll top; desktop shows material management, device
  linkage and selected-track editing on the same production surface. This is
  visual sanity evidence only, not user acceptance.
- `implemented`: `git diff --check` passed after the final documentation
  synchronization.

### Hostile Review

This is a real production salvage step, not the final "one-page silky"
workbench. It proves that the rejected outside sample can still contribute
borrowable structure when anchored to `SceneProjectPanel.vue`, but it does not
complete persistent material-library storage, true hold/hover preview
animation, multi-clip drawing/copying, undo/history, template
preview/share/migration, packaged/native/low-resource evidence, real-user
acceptance or any physical output/readback. The current shelf can hide and
restore only within the workbench session, so future persistent imported,
generated and favorited materials still need a separate data model and
migration plan.

Quality dimension assessment: functionality `improved` for local material
ordering, preview lock, hide and restore; safety `unchanged` because the
feature remains output-free and touches no physical scheduler; evidence
integrity `improved` because static and browser gates caught meaningful
regressions; installation `unchanged`; compatibility `unchanged`; UX
`improved` for material management but final visual/product acceptance remains
`blocked`; performance `unknown` beyond focused browser checks; maintainability
`improved` through localized state and selectors; observability `unchanged`;
security `unchanged`.

## 2026-08-11 Whole Workspace Integration Reset Production Slice

Base commit and rollback point: `8c79c5b` (`checkpoint: compact waveform pool
and global UI audit`). Current branch is `GDDZ`. The worktree contains inherited
uncommitted UI and documentation changes from the active waveform redesign
round; untracked `tmp/` is unrelated and must remain untouched. This slice is
output-free UI/IA work only: it does not change the scheduler, independent
main-client transport, BLE/MQTT, firmware, credentials, secrets, watchdog
semantics or physical-device dispatch. Hardware evidence remains `blocked`.

### Before Action

User review escalates the defect class: the real workspace is not merely
overspaced in one pool or missing one label; it feels globally confusing,
responsibility-overlapped, button/menu/text-heavy, weakly visualized and hard
to operate. The liked pink App Store/Fira sample is accepted only as a clean
integration direction: complete capability compressed into one legible
composition, not feature reduction and not a marketing shell.

False assumption to remove: a stack of independently correct modules can become
usable through repeated card, button, label and responsive patches. The current
surface has too many local owners: the transport header owns status, material
shelf owns source/intake/selection, templates own hidden project writes, the
timeline owns device/channel edits, the sidecar owns selected-track editing,
device-family management, global rhythm, preview and compatibility, while the
global strip and Settings also project related state. That makes the user
cross-read and mentally merge the product instead of operating one workspace.

Required context and skill evidence: `node /Users/apple/.agent/
verify-entrypoints.js` passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`,
project `AGENTS.md`, product roadmap, GDDZ requirements charter, verification
matrix, managed ledger, this ledger, `docs/design/
xiaonian-waveform-workbench-design-system.md`, `ui-ux-pro-max/SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`. Ran
`ui-ux-pro-max` design-system query `desktop companion waveform workbench
integrated one page clean dense app store pink fira` with variance `8`, motion
`5`, density `8`; adopted App Store screenshot-style focus, Bento hierarchy,
dense dashboard budget, Fira data-readout roles, visible status and 150-300ms
state feedback. Rejected download CTAs, marketing review/ratings funnel,
privacy-confusing layout, AI purple/pink gradients as default skin, decorative
route-overlay motion and any hero that hides STOP/status/workflow depth. UX
queries for duplicate responsibilities and timeline/current-value controls
returned visible system status, active state, predictable state, submit/loading
feedback and deep-link/state preservation; Vue stack search selected dynamic
ARIA, semantic buttons and state kept in Vue rather than imported framework
components.

Aceternity official reference pass: reviewed the current Labs/components source
at `https://ui.aceternity.com/labs` and relevant official component families
previously installed/scanned in the project registry: timeline/progress,
bento-grid, stateful-button, focus-cards, tabs/active capsules, file-upload,
draggable-card, floating-dock, background-lines and loaders. Adopted
transferable principles are a task-bearing focal region, visual timeline spine,
parent-child object hierarchy, active capsules, selected-object focus, stateful
command feedback, friendly intake and lightweight signal ambience. Rejected
direct React/Tailwind/Radix/Motion imports, hover-only discovery, component
gallery screens, infinite marquee, decorative parallax, fling physics and
anything that creates another control center or fake parallel workbench.

Ownership map for this slice: `SceneProjectPanel.vue` remains the authoritative
waveform/scene workspace. The desktop shell owns the global advanced-judgment
strip and emergency stop. Settings owns persistent authorization, safety,
limits, model and diagnostics. Pet and Tavern surfaces may project status and
handoff only. Inside the workspace, this slice makes the top region a
task-bearing command surface with XiaoNian dialogue/repair projection and
current selected-object truth; it starts demoting the sidecar from an
all-purpose control board into a selected-object inspector. Device-family and
diagnostics may remain reachable during the transition but must be visually
lower priority.

One-step horizon: add the smallest production surface change that makes the
current task, XiaoNian repair, selected track, material, device count, countdown,
blockers and output-free check visible in one first-screen composition, without
deleting material, device, channel, timeline, preset, preview or compatibility
capability. Rollback is an inverse patch against this dirty worktree or the
`8c79c5b` checkpoint; no destructive rollback.

Ten-step horizon: later slices should move duplicated sidecar ownership into
better contextual ribbons, merge source-panel intake with the compact pool,
apply the same repair projection to role/pet/story/voice/screen/game flows,
and prevent Settings/Tavern from regrowing shallow editors.

Hundred-step horizon: as more YCY generations, DG-Lab hosts, CUNZHI endpoints,
generated waveforms, role memory, sensors and local/cloud models are added,
the product needs a stable object model and command surface. If this reset does
not start now, later features will amplify the same duplicated-page and
card-pile failure.

Counterfactual: a stronger hero could become another oversized marketing block.
Mitigation: it must carry real state, repair actions, current object and
output-free execution controls; static and browser checks must reject a
marketing-only hero, missing XiaoNian projection, duplicate transport pills or
loss of first timeline/device visibility.

Planned falsification tests: static contracts should fail if the workspace
loses the task-bearing `scene-project__command-hero`, if XiaoNian repair
projection is absent, if the old duplicate `scene-project__transport-pills`
returns as the main status layer, if hero copy turns into marketing/download
language, if Aceternity runtime imports appear, or if sidecar keeps no selected
object heading. Browser verification should prove the current production
workspace shows command hero, XiaoNian projection, compact material pool,
first device/time-window/channel lane and output-free check controls across the
focused width/theme/source matrix. Final product taste, packaged/native,
low-resource, real-user and hardware evidence remain `blocked`.

## 2026-08-10 Material Pool Salvage Production Slice

Base commit and rollback point: `d2528a6` (`checkpoint: add transparent waveform
templates`). Worktree at round start already contains uncommitted documentation
updates for sample-salvage boundaries plus unrelated untracked `tmp/`, which is
not touched. Scope is the real `SceneProjectPanel.vue` waveform workspace
material shelf, focused CSS, static contracts and browser verification. No
physical output, scheduler, watchdog, independent main-client transport, BLE,
MQTT, firmware, credential or device binding is changed; hardware evidence
remains `blocked`.

### Before Action

User correction: the rejected standalone sample still had useful pieces. The
right follow-up is not another mockup and not a blanket rejection; it is a
production salvage pass that maps transferable ideas onto the current
XiaoNian client. Adopted ideas for this slice are material-pool hierarchy,
waveform thumbnails, body-feel tags, current-material assignment, stateful
feedback and output-free hold/hover preview copy. Rejected ideas are
standalone concept pages, fake workbenches, marketing hero, direct
React/Tailwind/Motion imports, hover-only discovery, background shaders and
anything that hides STOP/status/blockers/repair or pushes the first real track
below the mobile STOP bar.

Invocation evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed;
reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`, roadmap,
requirements charter, verification matrix, managed ledger, this ledger and
Signal Loom design docs; reread `ui-ux-pro-max` `SKILL.md`,
`quick-reference.md` and `pro-rules.md`; ran UI rule searches for
`material pool waveform thumbnails body feel current value direct manipulation
desktop workbench`, design-system query `desktop waveform material pool multi
device channel timeline workbench` with variance `8`, motion `5`, density `7`,
Vue stack query `vue desktop timeline material cards keyboard focus responsive
no table`, and chart query `timeline tracks waveform thumbnails multi channel
direct manipulation`. Selected rules: active state visibility, readable
contrast, semantic inputs/labels, Vue rendered-output tests, time-series
visualization as a waveform thumbnail, no horizontal-scroll primary workflow,
reduced motion and touch/focus targets. Rejected raw search recommendations:
App Store landing patterns, pink/purple kinetic skin, infinite marquee,
scroll parallax, haptic-on-every-press, full Roboto/mono HUD and radar/Sankey
charts.

Aceternity evidence: registry breadth returned `276` items at offsets `0`,
`100` and `200`; searches found timeline, bento-grid, stateful-button,
draggable and file-upload families; viewed `@aceternity/timeline`,
`@aceternity/bento-grid`, `@aceternity/stateful-button`,
`@aceternity/draggable-card`, `@aceternity/file-upload`,
`@aceternity/focus-cards` and `@aceternity/background-lines`. Adopted only
transferable principles: timeline/progress spine, bento parent-child material
cards, stateful command feedback, friendly file/material intake, focus on the
selected card and visible drag/resize affordance. Rejected direct React,
`motion`, Tailwind, hover-only blur, draggable-only gestures and infinite
animated line backgrounds.

Planned falsification tests: static contracts must fail if material cards lack
waveform thumbnail/body-feel/source/duration/output-free preview semantics, if
the shelf becomes a standalone gallery/sample page, if source adapters become
peer waveform products again, if mobile loses the existing `summary/rail/
sources` first-viewport guard, or if production code imports incompatible
Aceternity React/Tailwind/Motion dependencies. Browser verification must prove
the exact production shelf contains the new metadata while still passing the
width/theme/source/continuous-resize/zoom/keyboard/workflow checks.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` now derives material-card metadata
  from the real draft project: source label, body-feel label, duration,
  sample-count quality, ten-bar waveform thumbnail and output-free preview
  wording. Empty/pending materials keep the same no-output repair path instead
  of creating a separate gallery.
- `implemented`: the production material shelf now renders each material as a
  real card with thumbnail, source, body-feel, duration, quality and current
  assignment action while preserving click-to-assign behavior for the selected
  track.
- `implemented`: `workspace.css` gives the material pool a denser desktop card
  layout and a compressed phone layout that keeps the existing
  `summary/rail/sources` first-viewport structure.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  after adding static guards for waveform bars, body-feel/duration/quality
  labels, output-free preview semantics and no standalone sample/gallery
  surface.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed, preserving the output-free `xiaonian.scene-project.v2` draft model.
- `implemented`: `npm run build` passed after the final CSS adjustment.
- `mock-tested`: `npm run verify:waveform-workspace:browser` first caught a
  real `320px` regression where the first lane had only `17px` visible height;
  the mobile card was compressed and the rerun then caught `768px` material
  title/tag clipping; the final run passed for `320/375/768/1024/1440/1920`,
  light/dark, `library/dglab/ycy`, continuous `320..1920`, `125%` zoom,
  keyboard order, transparent templates, JSON intake, CUNZHI fail-closed,
  candidate blocking, device-bus visualization, material thumbnail metadata
  and output-free virtual preview.
- `implemented`: visually inspected
  `output/playwright/waveform-workspace/768-light-library.png` and
  `output/playwright/waveform-workspace/320-light-library.png`; desktop shows
  waveform/body-feel material cards, and phone keeps the selected material plus
  first DG-Lab A/B channel lanes above the STOP bar.
- `implemented`: `git diff --check` passed.

### Hostile Review

This is a real production salvage slice, not final visual acceptance. It
adopts the useful material-pool/card/thumbnails/status parts of the rejected
sample, but it does not solve sortable material management, true hold preview
audio/animation, multi-clip waveform drawing/copying, undo/version history,
template preview/share/migration, low-end performance measurement, packaged
native evidence, real-user acceptance or any physical hardware binding. The
browser verifier caught two regressions, which supports evidence integrity but
also proves the surface remains fragile and must keep visual gates.

Quality dimension assessment: functionality `improved` for material selection
legibility and current-track assignment; safety `unchanged` because all changed
flows remain output-free preview; evidence integrity `improved` through static
and browser gates that caught and then proved two visual defects; installation
`unchanged`; compatibility `unchanged`; UX `improved` for the focused material
pool slice but final one-page control acceptance remains `blocked`;
performance `unknown` beyond current browser checks; maintainability
`improved` through explicit metadata helpers and selectors; observability
`unchanged`; security `unchanged`.

## 2026-08-10 Signal Loom Design System Proposal

Base commit and rollback point: `6051a21` (`checkpoint: refine waveform
workbench mobile flow`). Worktree at round start already contains the
uncommitted transparent-template waveform workspace slice from the active GDDZ
round plus unrelated untracked `tmp/`, which remains untouched. Scope is design
system documentation and an output-free visual preview only. No production
device output, scheduler, watchdog, independent main-client transport, BLE,
MQTT, firmware, credential or physical-device binding is changed; hardware
evidence remains `blocked`.

### Before Action

User correction: `ui-ux-pro-max` design-system output should not be rejected
as a whole simply because parts of it are mismatched. The right process is to
show a concrete XiaoNian-specific proposal, preserve useful high-energy
effects where they improve the task, and explicitly separate adopted, adapted
and rejected ideas. This is also a persistence defect: the design decision must
exist in durable project files, not only in chat.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`; refreshed the design
system query `desktop companion waveform multi device channel visualization
direct value one page workbench` with variance `8`, motion `6`, density `7`;
ran UX query `multi device channel timeline direct manipulation current value
presets no table mobile first`; reread quick/pro UI rules in the immediately
preceding UI round. Selected rules: mobile-first priority, progress indicators,
active state clarity, visible labels, semantic numeric input/inputmode,
state near the action, no horizontal scroll as a primary workflow, reduced
motion, focus states and task-bearing hero allowance. Raw recommendations
adapted rather than copied: Bento grids, content-first hierarchy, parallax
motion, cyber/purple accents and tabular technical typography. Rejected:
newsletter/email flows, marketing hero structure, all-monospace sci-fi HUD,
global purple/gold cyber palette, infinite marquee, decorative parallax,
hover-only discovery and raw protocol-number primary forms.

Aceternity evidence: registry list still returned `276` items with breadth
checks at offsets `0`, `100` and `200`. Corrected a failed command-path
assumption: `npm run design:aceternity:search -- timeline` is invalid because
the CLI needs `-q`; the invalid runs are recorded as tool-noise, not evidence.
Valid searches with `-q` found `timeline` (`16` items), `bento` (`32`),
`input` (`28`), `stateful` (`7`), `file` (`28`), `tabs` (`43`),
`background` (`40`) and `draggable` (`8`). Adopted transferable principles:
timeline/progress spine, bento parent-child modules, input focus affordance,
stateful command feedback, friendly material/file intake, active capsules,
low-cost background/noise/line ambience and visible drag/resize affordances.
Rejected direct React/Tailwind/Motion imports, component-gallery layouts,
marketing blocks, hover-only gestures, GPU-heavy shader defaults and effects
that hide STOP, current value, device/channel identity or blockers.

Follow-up invocation evidence for the user's explicit objection to blanket
rejection: `node /Users/apple/.agent/verify-entrypoints.js` passed; reread
`ui-ux-pro-max` and project `AGENTS.md`; reran design-system query
`desktop companion waveform workbench one-page operational natural direct
manipulation multi device channel` with variance `8`, motion `5`, density `7`;
ran UX query `transparent presets current value controls NLE timeline
multi-device channels beginner friendly`; reread `quick-reference.md` and
`pro-rules.md`; searched Aceternity `bento`, `hero` and `resizable`; viewed
`@aceternity/bento-grid`, `@aceternity/hero-highlight`,
`@aceternity/stateful-button` and `@aceternity/file-upload`. Selected:
functional hero focus, Bento parent-child hierarchy, direct input/current-value
clarity, stateful command feedback, file-intake friendliness, progress/status
visibility, touch target minimum, reduced motion and no horizontal-scroll
primary workflow. Rejected: direct React/Tailwind/Motion import, marketing-only
single CTA, default purple cyber skin, infinite marquee, decorative parallax,
hover-only discovery and feature-reducing simplification.

### Result And Evidence

- `implemented`: added
  `docs/design/xiaonian-waveform-workbench-design-system.md` with the
  XiaoNian-specific Signal Loom proposal, raw suggestion triage, tokens,
  component grammar, Aceternity adoption/rejection table and acceptance gates.
- `implemented`: added
  `design-system/xiaonian-waveform-workbench/MASTER.md` as the reusable
  persisted design-system source for future UI rounds.
- `implemented`: added the output-free in-conversation visual preview fragment
  at `/Users/apple/.codex/visualizations/2026/08/07/019fdda0-09ef-7821-ac0a-04426619831e/xiaonian-signal-loom-design-system.html`.
- `implemented`: added the clearer follow-up preview fragment
  `/Users/apple/.codex/visualizations/2026/08/07/019fdda0-09ef-7821-ac0a-04426619831e/xiaonian-signal-loom-filtered-preview.html`,
  explicitly showing filtered adoption instead of blanket rejection.
- `implemented`: updated the Signal Loom project docs to require
  `adopt / adapt / reject` triage plus an output-free visual sample when the
  user needs to judge an effect before production implementation.
- `implemented`: `python3 .../skills/visualize/scripts/render.py` rendered the
  preview fragment to `/tmp/xiaonian-signal-loom-design-system-standalone.html`
  (`54,120` bytes).
- `implemented`: `rg -n '\\\"|\\n|TODO|FIXME'` found no escaped-literal or
  placeholder issues in the new design-system files/preview fragment.
- `implemented`: `git diff --check` passed for the repository working diff.

### Hostile Review

This resolves the communication/design-persistence defect, not the final
Workspace UI. The preview intentionally shows a stronger functional hero,
transparent templates, device score header, device time-window lanes,
channel-track cards and current-value controls, but it is a proposal artifact:
it does not prove the production Vue surface, Electron shell, responsive
matrix, low-end performance, real-user acceptance or physical hardware
binding. The next implementation slice must translate only the accepted
Signal Loom principles into `SceneProjectPanel.vue`/`workspace.css`, keep
Aceternity as reference input rather than dependency, and run focused browser
evidence before claiming more than `implemented`.

Quality dimension assessment: functionality `unchanged` in production UI;
safety `unchanged`; evidence integrity `improved` because a vague design
preference is now traceable to files and search evidence; installation
`unchanged`; compatibility `unchanged`; UX `improved` as a design direction
but production acceptance remains `blocked`; performance `unknown`; maintainability
`improved` through a persisted design source; observability `unchanged`;
security `unchanged`.

## 2026-08-10 Direct Start Control And Material Source Repair Follow-up

Base commit and rollback point: `27a1fa5` (`checkpoint: enforce direct channel
value controls`). Worktree at round start already contains the uncommitted
device-scoreboard UI slice plus documentation updates; unrelated untracked
`tmp/` remains untouched. Scope is the visible Workspace waveform/scene UI,
focused static/browser verification and durable planning records. No physical
output, scheduler, watchdog, independent main-client transport, BLE, MQTT,
firmware, credential or physical device binding is changed; hardware evidence
remains `blocked`.

### Before Action

User correction: the outer value-control grammar also applies to the selected
clip timing shortcuts. The visible surface must show the current value and
allow direct typing plus micro-adjustment; expansion is only the secondary
option library. The currently exposed `提前 / 后移 / 缩短 / 拉长` buttons are
useful as fast alternatives, but if they sit naked on the card they become
another small fixed-gear strip and repeat the same defect class as earlier
one-second preset buttons. The selected clip therefore needs an outer current
start-time control, while quick actions and start presets move into one
secondary drawer.

Second correction: the multi-device/time-window visualization still feels too
card-like, and phone screenshots show the material source buttons squeezed into
small overlapping bubbles. The next slice should not add another page or hide
capability; it should make the same surface more legible by turning source
adapters into a full-width material-source row on mobile and making the device
time window read like one shared score band rather than unrelated tiny cards.

`ui-ux-pro-max` invocation evidence for this round: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran UX query
`direct manipulation timeline current value controls multi device dashboard`;
ran Vue stack query `desktop productivity tool timeline control panel vue`.
Selected rules: visible labels, semantic number inputs, active state clarity,
progress/timeline feedback, no horizontal scroll as primary workflow, focus
states, tap target size, progressive disclosure and direct manipulation
alternatives. Rejected weak matches: static deep-linking advice unrelated to
this local component, generic Pinia migration, marketing timeline patterns,
hover-only effects, density-only compression and raw protocol-number forms.

Aceternity evidence for this round: rechecked the official Labs/components
reference and carried forward only transferable principles relevant to this
Vue/Electron surface: timeline/progress spine, active capsules, input/focus
affordance, stateful feedback, draggable/direct manipulation and focus-card
hierarchy. Rejected direct React/Tailwind/Motion imports and any decorative
component-gallery effect that would hide the current value, source material,
start, loop, countdown or blocker.

Planned falsification tests: static contracts must fail if naked clip quick
buttons return outside the drawer, if `trackStartMs` preset helpers accidentally
save duration instead of start, if lane cards lose direct current duration/loop
inputs, if the start-time value cannot be typed without opening a drawer, if
mobile source adapters remain squeezed in a narrow column, if device time
window tracks lose material/start/loop/current-value context, or if old
channel-map/table patterns return. Browser verification must prove direct
typing, preset add/remove, clickable time-window tracks, desktop A/B
side-by-side decks, mobile device/time-window/first-channel visibility and no
critical clipping across the focused width/theme/zoom matrix.

### During Action

Current turn refresh: read the user's new NLE reference text and confirmed it
matches the durable product rule already written into `AGENTS.md` and the
GDDZ requirements charter: one canvas, no beginner/pro split, transparent
presets, material thumbnails/preview, contextual complexity, and body-feel/
professional-parameter linkage. Reread `ui-ux-pro-max` plus quick/pro rules,
ran `NLE timeline waveform workspace progressive disclosure current value
controls multi device channels`, `desktop creative tool timeline canvas dense
professional playful` with design dials, and the Vue responsive stack query.
Selected rules were mobile-first content priority, no horizontal scroll as a
primary workflow, visible current values, semantic inputs, focus states,
progress/timeline feedback, 44px touch targets and reduced-motion safety.
Rejected kinetic-brutalist skinning, purple palette defaults, decorative
marquees/parallax, hover-only controls, raw protocol-number forms and direct
React/Tailwind/Motion component imports.

The first browser rerun reproduced a phone-only regression: at `320px` light
library state, the visible scroller bottom before the mobile STOP bar was
`750px`, while the first real channel lane started at `768px`; the timeline was
visible, but the actual lane had `0px` visible height. Root cause was not the
new start control itself, but the phone material shelf using three vertical
rows before the ruler and device score. The fix keeps all semantics and source
buttons, but compresses only the material shelf into a two-row grid:
`summary + current material` on the first row and full-width
`waveform/file/recording` source adapters on the second row. This recovers the
first channel lane without hiding the device bus, channel card, current-value
controls, source choices or STOP/status.

Updated `layout-contract.test.mjs` so the static guard now requires the new
`summary/rail/sources` grid-area structure instead of the previous all-vertical
mobile material shelf. This is a semantic contract change: the new test rejects
regressing to squeezed source bubbles or losing the compact current-material
row, rather than forcing the old `border-right: 0` rule.

### Result And Evidence

- `implemented`: selected timeline clips expose a direct `当前起点` value control
  with typing and `+/-0.25s` adjustment. The earlier `片段动作` drawer wording was
  later superseded by the 2026-08-10 direct-manipulation correction, which
  rejects visible `提前/后移/缩短/拉长` nudge buttons as the ordinary timeline
  editing model.
- `implemented`: phone material shelf uses a compact two-row
  `summary/rail/sources` structure; source adapters remain a full-width
  three-entry row, not hidden or reduced.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  and now rejects old naked lane action buttons plus the previous mobile
  material-shelf contract.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed, preserving the output-free `xiaonian.scene-project.v2` draft model.
- `implemented`: `npm run build` rebuilt the current Vue/CSS bundle.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  production-browser matrix for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, `125%` zoom, keyboard order,
  direct start input, preset drawers, JSON intake, CUNZHI fail-closed,
  candidate blocked state, top device score header, clickable time-window
  tracks, desktop A/B side-by-side decks, phone device/time-window/first-channel
  visibility and output-free virtual preview.
- `implemented`: inspected regenerated screenshots
  `output/playwright/waveform-workspace/320-light-library.png`,
  `320-light-library-editor.png` and `1440-light-library.png`; the first phone
  viewport now shows the first DG-Lab A/B channel card while retaining the
  material source row and mobile STOP bar.
- `implemented`: `git diff --check` passed.

### Hostile Review

This fixes the specific first-viewport failure without deleting controls, but
it is still focused UI evidence rather than product acceptance. The phone view
now exposes the first channel card, yet the larger user concern remains:
material intake, transparent preset templates, waveform thumbnails, output-free
hold preview, richer multi-clip timeline drawing, undo/history, generation
management, calibration/readback/drift recovery, packaged native evidence,
low-end performance and real-user acceptance are still unfinished. No hardware
transport, scheduler, watchdog, BLE, MQTT, firmware, credentials or physical
device binding changed; hardware evidence remains `blocked`.

Quality dimension assessment: functionality `improved` for direct clip-start
editing and phone first-viewport usability; safety `unchanged` because all
changed flows remain output-free preview; evidence integrity `improved` through
static/browser guards that caught and then proved the mobile failure; installation
`unchanged`; compatibility `unchanged`; UX `improved` for the focused slice but
final visual acceptance remains `blocked`; performance `unknown` beyond the
focused browser matrix; maintainability `improved` through explicit
`summary/rail/sources` and start-control contracts; observability `unchanged`;
security `unchanged`.

## 2026-08-10 Device Scoreboard Visualization Follow-up

Base commit and rollback point: `27a1fa5` (`checkpoint: enforce direct channel
value controls`). Worktree at round start contains only unrelated untracked
`tmp/`, which remains untouched. Scope is the visible Workspace waveform/scene
UI, focused static/browser verification and durable planning records. No
physical output, scheduler, watchdog, independent main-client transport, BLE,
MQTT, firmware, credential or physical device binding is changed; hardware
evidence remains `blocked`.

### Before Action

User correction: the outer current-value grammar is now accepted as the
direction, but the multi-device/channel visualization still does not feel
natural enough. The screenshot shows a heavy device identity rail, repeated
mini-card metadata, and phone layouts where material, device, time-window and
channel layers compete for the first viewport. This can pass geometry tests
while still feeling like a generated card pile. The next slice must keep direct
value input intact while making one concrete device read as a unified
multi-track instrument: device identity, shared time window, child channels,
current values, materials, start, loop, countdown and blockers should feel
connected, not stacked as unrelated rows or forms.

False assumption removed: a left identity rail plus a right channel deck is
enough to prove parent/child hierarchy. Corrected assumption: hierarchy must be
visible through one device module, one shared score/timeline area and child
tracks that share the same visual parent. The right editor remains a detailed
focus panel, but the user should understand each device's active tracks from
the device module itself.

`ui-ux-pro-max` invocation evidence for this round: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran UX query
`multi track device workbench parent child timeline direct manipulation current
value mobile first`; ran product query `audio editor timeline tracks channel
mixer direct manipulation`; ran chart query `timeline tracks direct
manipulation multi channel visualization`. Selected rules: mobile-first content
priority, active state clarity, visible progress/timeline feedback, no
horizontal-scroll primary workflow, semantic number inputs, focus states,
parent/child grouping, direct manipulation alternatives and readable current
values. Rejected rules or matches: Sankey/radar visualizations, marketing
hero/gallery patterns, hover-only effects, mobile-hostile flow diagrams,
density-only compression and any raw protocol-number default surface.

Aceternity evidence for this round: registry breadth was checked with
`design:aceternity:list` at offsets `0`, `100` and `200`, confirming 276
available items. Searches for `timeline`, `bento`, `input`, `stateful` and
`draggable` returned relevant families. Viewed `@aceternity/timeline`,
`@aceternity/bento-grid`, `@aceternity/input`,
`@aceternity/stateful-button` and `@aceternity/draggable-card`. Adopted
transferable principles: one progress spine, parent/child bento containment,
clear input focus glow, stateful command feedback and visible drag/resize
affordances. Rejected direct React/Tailwind/Motion imports, scroll-marketing
timeline, decorative shader/terminal/globe/pricing/testimonial components,
gesture-only draggable stacks and effects that obscure task ownership.

Planned falsification tests: static contracts must fail if the device module
returns to a left identity rail plus right card pile, if channel cards lose
direct current-value controls, if the shared device time window loses
material/start/loop/current-value context, if the old duplicate channel-map
layer returns, or if mobile hides the channel meaning to pass first-viewport
checks. Browser verification must prove top device header plus below workbench,
desktop A/B siblings side-by-side inside one deck, visible direct values,
clickable time-window tracks, mobile device/time-window/first-channel
visibility, no clipping across width/theme/zoom, and output-free virtual
preview integrity. Visual acceptance remains `blocked` until the user reviews
the actual surface.

### During Action

Changed each concrete device group from a left identity rail plus right card
stack into a single full-width device score module. The device header now sits
above the workbench and carries device identity, shared window duration,
enabled/blocked counts and per-channel current-value chips. The shared
`设备时间窗` remains operable, but its track buttons now read more like compact
score lanes: channel/current value on one side, material/start/loop/countdown
context on the other, and a timing rail below them.

Reworked the channel deck from separate rounded cards toward one continuous
child-track board. A/B or typed endpoints still have independent cards,
current-value chips, direct inputs, micro-adjust buttons, preset drawers,
timeline canvas, clip handles and quick timing buttons, but their borders and
backgrounds now share one device deck instead of looking like unrelated
forms. Static and browser tests were updated to reject the old side-rail
geometry and require the top device score header plus below workbench.

Visual inspection of regenerated screenshots shows the desktop hierarchy is
clearer and less table-like. The phone screenshot still exposes only the top
of the first channel card in the initial viewport, so the broader one-page
"丝滑控制" target remains unfinished rather than accepted. No hardware,
scheduler, transport, credential, independent-main-client, firmware, BLE or
MQTT code was touched.

### Result And Evidence

- `implemented`: device groups now use a top `scene-project__lane-group-head`
  score header with `scene-project__lane-group-channels` summary chips, rather
  than a heavy left identity rail.
- `implemented`: `设备时间窗` tracks use a compact score-lane layout with
  current value, material, start, loop, countdown and timing rail in one
  button.
- `implemented`: channel cards remain directly editable but sit in one
  integrated child-track deck instead of separate rounded card piles.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  and now rejects the old left-rail CSS geometry while preserving direct
  current-value controls and no-channel-map contracts.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed, preserving output-free scene v2 behavior.
- `implemented`: `npm run build` completed successfully.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  production-browser matrix for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, `125%` zoom, keyboard order,
  top device score header, clickable time-window tracks, desktop A/B
  side-by-side decks, phone device/time-window/first-channel visibility,
  JSON intake, CUNZHI fail-closed, candidate blocked state and output-free
  virtual preview. Screenshots were regenerated under
  `output/playwright/waveform-workspace/`.

### Hostile Review

This is a structural improvement, not final UI acceptance. The desktop view now
reads more like a device score with child tracks, but the mobile first viewport
still needs a stronger solution so users can reach direct controls without
feeling that material, device and channel layers are fighting for space. The
surface also still lacks the true combined material manager, multi-clip
waveform drawing/copy/undo/history, richer device generation management,
sensor-threshold capture, stale-preview recovery, virtual readback/drift/
disconnect recovery, packaged/native/low-resource evidence and real-user
acceptance.

Quality dimension assessment: functionality `improved` for multi-device
hierarchy and same-surface context; safety `unchanged` because the workflow
remains output-free preview only; evidence integrity `improved` because static
and browser tests now reject the old side-rail geometry; installation
`unchanged`; compatibility `unchanged`; UX `improved` on desktop structure but
final visual acceptance remains `blocked`; performance `unknown` beyond
focused browser inspection; maintainability `improved` through explicit score
header/channel deck contracts; observability `unchanged`; security `unchanged`.

## 2026-08-10 Current-Value Grammar And Device Channel Visualization Follow-up

Base commit and rollback point: `1cb92e2` (`checkpoint: shape device channel
deck`). Worktree at round start contains only unrelated untracked `tmp/`,
which remains untouched. Scope is the visible Workspace waveform/scene UI,
focused static/browser verification and durable planning records. No physical
output, scheduler, watchdog, independent main-client transport, BLE, MQTT,
firmware, credential or physical device binding is changed; hardware evidence
remains `blocked`.

### Before Action

User correction: the outer surface of a value control must be the current
value control itself. Users must see the current value, type into it and make
micro-adjustments without expanding anything. The expanded layer is only a
preset-grade library where common grades can be selected, added or removed.
This rejects loose one-second/five-second button strips as the main operation
and also rejects hiding useful values behind a drawer. The drawer manages
options; the outer control owns the current state.

Second correction: the multi-device/channel visualization still risks feeling
like a table or a bundle of detached rows. The required mental model is a
concrete device module: device identity, shared device time window, local
channel deck, per-channel current value, material, start point, loop and
blocker are visible in context. A/B or typed endpoints remain independent, but
they must read as children of one physical device, not as unrelated rows. The
waveform/material count also needs honest wording: the count comes from the
combined material pool fed by default waveforms, imports and recordings; final
add/remove/sort material management remains unfinished until the next material
intake slice.

False assumptions removed: passing the browser first-viewport geometry means
the UI is intuitive; a visible number plus an input somewhere means the value
control grammar is satisfied; and putting channels side-by-side means the
device hierarchy is clear. Corrected assumption: the visible hierarchy must
make the current value, source material, timing and parent device obvious
without cross-reading the side editor.

`ui-ux-pro-max` invocation evidence for this round: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran design-
system query `desktop companion waveform multi device channel visualization
direct value one page workbench` with `--variance 8 --motion 6 --density 7`;
ran UX query `multi device channel timeline direct manipulation current value
presets no table mobile first`; ran Vue stack query `Vue accessible timeline
direct input responsive performance`. Selected rules: mobile-first content
priority, no horizontal scroll as primary workflow, visible labels, semantic
number inputs, focus states, state near the action, parent/child bento
hierarchy, timeline as task spine, visible drag/resize alternatives and
reduced-motion safety. Rejected generated suggestions: newsletter/content-
first pattern, purple cyber palette, decorative parallax, marketing hero,
hover-only effects, density-only compression and raw protocol-number forms as
the default workflow.

Aceternity evidence for this round: registry breadth was checked at offsets
`0`, `100` and `200`, returning 276 items. Searches for `timeline`, `bento`,
`input`, `stateful`, `draggable` and `file` returned relevant families. Viewed
`@aceternity/timeline`, `@aceternity/bento-grid`,
`@aceternity/stateful-button`, `@aceternity/draggable-card` and
`@aceternity/file-upload`. Adopted transferable principles: progress spine,
parent/child card grouping, explicit input focus, stateful command feedback,
visible drag/resize boundaries and a single material intake pool. Rejected
direct React/Tailwind/Motion imports, scroll-driven marketing timeline,
hover-only card behavior, gesture-only card stacks, decorative shader/globe/
terminal/pricing/testimonial components and any effect that hides task
ownership.

Planned falsification tests: static contracts must fail if current-value
controls lose direct input/stepper, if preset drawers become primary controls,
if the device time window lacks material/start/loop/current-value semantics,
if the channel card loses per-channel metadata, if mobile hides the time-window
meaning to pass first-viewport checks, or if old matrix/channel-map/table
patterns return. Browser verification must prove readable current values,
clickable device time-window tracks, desktop A/B side-by-side device decks,
mobile device/time-window/first-channel visibility, direct typing/preset
add-remove and no clipping under the focused width/theme/zoom matrix. Visual
acceptance remains `blocked` until the user reviews the actual surface.

### During Action

Made the outer current-value grammar concrete inside every editable channel
card: each card now exposes `当前每圈` and `当前循环` with visible values,
direct number input and micro-adjust buttons before any drawer is opened. The
drawer is now only a per-card preset library for adding, deleting and selecting
common grades. This preserves full duration and loop control at the point of
action instead of reducing the workflow to a few one-off buttons.

Projected right-editor context back into each visible device lane. Device
time-window buttons and channel cards now show current value, material, start,
loop and countdown relationship in the same device module, so the user does
not need to cross-read the side editor just to understand what one channel is
doing. Track cards use `role="group"` rather than fake nested buttons; focus
and pointer entry still select the authoritative track without bubbling into
accidental card actions.

Responsive CSS was tightened around this new direct-control surface: mobile
layouts no longer rely on hidden horizontal scrolling, the timeline subtitle
and ruler compress intentionally, value labels keep a fixed unit column, preset
tools use a stable two-column layout, and reduced-motion includes the new
drawer transition. Browser evidence caught and fixed several real failures:
track-selection synchronization, first-lane visibility at `320px`, unit label
clipping at `768px`, and preset-button clipping around `1000px`.

No hardware, scheduler, transport, credential, independent-main-client,
firmware, BLE or MQTT code was touched.

### Result And Evidence

- `implemented`: every editable device/channel card now has direct outer
  current-value controls for duration and loop count; preset drawers no longer
  function as the primary operation.
- `implemented`: device time-window tracks and channel cards expose material,
  start, loop and countdown context beside the action.
- `implemented`: channel cards use group semantics with direct input/focus
  behavior instead of nested button-card false semantics.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  and rejects loss of direct current controls, old channel-map shortcuts and
  clipped critical label contracts.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed, preserving the output-free scene v2 data contract.
- `implemented`: `npm run build` completed successfully for the changed Vue/CSS
  bundle.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the current
  production-browser matrix for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, `125%` zoom, keyboard order,
  card direct input, preset drawers, JSON intake, CUNZHI fail-closed, candidate
  blocked state and output-free virtual preview. Screenshots were regenerated
  under `output/playwright/waveform-workspace/`.

### Hostile Review

This closes the specific value-control grammar defect, but it does not close
the user's broader visual acceptance concern. Real screenshots still show that
the multi-device visualization can feel like stacked mini-cards: the device
identity rail is visually heavy, the time-window buttons and channel cards
repeat similar metadata, and phone widths compress several conceptual layers
into a cramped first viewport. The next UI round should keep direct current
editing intact while making the device module read more like one natural
multi-track instrument: shared device time window, visually connected child
tracks, stronger selected-track continuity and less form-card repetition.

Quality dimension assessment: functionality `improved` for direct values and
per-channel context; safety `unchanged` because the workflow remains
output-free preview only; evidence integrity `improved` because browser tests
caught and fixed real responsive failures; installation `unchanged`;
compatibility `unchanged`; UX `improved` for current-value grammar but final
visual acceptance remains `blocked`; performance `unknown` beyond focused
browser inspection; maintainability `improved` through explicit track helpers;
observability `unchanged`; security `unchanged`.

## 2026-08-10 Device Module Channel Deck Follow-up

Base commit and rollback point: `e11b7a8` (`checkpoint: refine current value
time window`). Worktree at round start contains only unrelated untracked
`tmp/`, which remains untouched. Scope is the visible Workspace waveform/scene
UI, focused static/browser verification and durable planning records. No
physical output, scheduler, watchdog, independent main-client transport, BLE,
MQTT, firmware, credential or physical device binding is changed; hardware
evidence remains `blocked`.

### Before Action

User correction: the value-control grammar is now explicit. The outer control
is the current value editor: visible number, direct input and micro-adjust are
available without expansion. Expansion is only the preset library for selecting,
adding and deleting common grades. The remaining user concern is the multi-
device channel visualization: it still risks reading as "device header plus
channel rows" instead of a natural device module. A concrete device should feel
like one physical control surface with a shared time window and a local channel
deck; A/B or typed endpoints remain independent, but they must be perceived as
children of the same device rather than detached table rows.

False assumptions removed: if device groups have borders and A/B channels are
side-by-side, the UI is automatically intuitive. Corrected assumption: the
parent device must own the visual frame, the shared `设备时间窗` must sit in the
same workbench as the channel deck, and each channel card must carry its own
current value and timeline without looking like a spreadsheet row. Mobile may
stack channel cards, but must not rely on hidden horizontal sliding or a barely
visible first lane.

`ui-ux-pro-max` invocation evidence for this round: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran design-
system query `desktop companion waveform multi device channel visualization
direct value one page workbench` with `--variance 8 --motion 6 --density 7`;
ran UX query `multi device channel timeline direct manipulation no table
mobile first`; ran Vue stack query `Vue dashboard timeline accessible input
performance`. Selected rules: mobile-first content priority, no horizontal
scroll as a primary workflow, visible labels and input affordance, semantic
buttons, focus states, direct manipulation with visible alternatives, bento
parent/child hierarchy, timeline/status near the action, touch target minimums
and reduced-motion safety. Rejected generated suggestions: newsletter/content-
first pattern, purple cyber palette, decorative parallax, marketing hero,
hover-only effects, density-only compression and raw protocol-number forms as
the default workflow.

Aceternity evidence for this round: registry breadth was checked at offsets
`0`, `100` and `200` and still returns 276 items. The first combined search
`timeline bento draggable input stateful button` returned 0 and was rejected as
non-evidence; separate searches for `timeline`, `bento`, `draggable`, `input`
and `stateful` returned relevant families. Viewed `@aceternity/timeline`,
`@aceternity/bento-grid`, `@aceternity/input`,
`@aceternity/stateful-button` and `@aceternity/draggable-card`. Adopted
transferable principles: progress spine, parent/child bento grouping, explicit
input affordance, selected-state feedback and visible drag/resize boundaries.
Rejected direct React/Tailwind/Motion imports, scroll-driven marketing
timeline, hover-only card behavior, gesture-only card stacks, testimonials,
pricing, globe, terminal and decorative shader components.

Planned falsification tests: static contracts must fail if the device workbench
wrapper is missing, if the channel deck collapses back to the old table-like
left-row layout, if channel cards lack visible current-value chips, or if the
old duplicate `scene-project__channel-map` layer returns. Browser verification
must prove each DG-Lab/YCY EMS group has one visible device workbench, the
shared time window remains clickable, desktop A/B siblings remain side-by-side
inside the channel deck, mobile widths still show device identity, time-window
controls and the first real channel card above STOP, and no changed labels clip
under continuous resize or 125% zoom. Visual acceptance remains `blocked` until
the user reviews the actual surface.

### During Action

Moved each timeline group from a header-plus-lane-list shape into a concrete
device module: the left rail now owns device identity and a compact current-
device status, while a new `.scene-project__device-workbench` owns the
operable `设备时间窗` and the local `.scene-project__channel-deck`. Each channel
card now carries a `.scene-project__lane-current` chip so A/B or typed tracks
show their current value inside the card, not only in the shared time-window
overview or the side editor. The channel card layout changed from a left label
column to a top label strip plus timeline canvas, reducing spreadsheet/row
read without removing independent channel editing.

The first browser matrix attempt exposed a real regression at `1024px`: DG-Lab
A/B channels stacked vertically inside the new device workbench, which would
recreate the user's "one row per channel" objection. The fix reduced the
channel-card minimum width from `252px` to `188px` and narrowed the device
identity rail from `150px` to `132px`, while keeping text-fit checks, center
hit-tests and mobile first-viewport checks intact. A visual pass then found the
identity rail status was floating at the bottom and creating empty-card feel;
it now aligns near the device title instead of using `space-between`.

No hardware, scheduler, transport, credential, independent-main-client,
firmware, BLE or MQTT code was touched.

### Result And Evidence

- `implemented`: each concrete device group has a dedicated
  `.scene-project__device-workbench` containing its shared `设备时间窗` and local
  `.scene-project__channel-deck`.
- `implemented`: channel cards now use a top header with a visible
  `.scene-project__lane-current` value chip instead of a table-like left-row
  label column.
- `implemented`: desktop channel cards have a lower minimum width so DG-Lab
  and YCY EMS A/B siblings remain side-by-side at `1024px`.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  31 tests and now rejects missing device workbench/channel deck/current-value
  chips or return of the old table-like grid contract.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed 17 tests, preserving output-free scene v2 model behavior.
- `implemented`: `npm run build` completed successfully after the final CSS
  change.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  production-browser matrix for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, `1.25` zoom, keyboard order,
  direct current-value typing/presets, device workbench geometry, clickable
  time-window tracks, desktop A/B side-by-side channel decks, phone
  device/time-window/first-channel visibility, JSON intake, CUNZHI fail-
  closed, candidate blocked state, virtual preview start/stop and regenerated
  screenshots under `output/playwright/waveform-workspace/`.

### Hostile Review

This is a meaningful UI-structure repair, not final product acceptance. The
surface now reads more like concrete devices with local channel decks, and the
test suite caught an actual 1024px single-column regression before it could be
called accepted. However the broader waveform workbench is still a transitional
slice: combined material/file intake, richer multi-clip waveform editing,
copy/undo/history, deeper generation management, sensor-threshold capture,
stale-preview recovery, virtual readback/drift/disconnect, packaged/native/
low-resource evidence and real-user review remain P0/P1. Physical-device
readback remains `blocked` until explicitly authorized.

Quality dimension assessment: functionality `improved` for channel ownership
and current-value visibility; safety `unchanged` because the preview remains
output-free; evidence integrity `improved` because browser verification caught
and fixed a real desktop regression; installation `unchanged`; compatibility
`unchanged`; UX `improved` but final visual acceptance remains `blocked`;
performance `unknown` beyond focused browser matrix; maintainability
`improved` through explicit device workbench/channel deck semantics;
observability `unchanged`; security `unchanged`.

## 2026-08-10 Current-Value Control And Device Map Intuition Follow-up

Base commit and rollback point: `2ac3b6d` (`checkpoint: make device bus
operable`). Worktree at round start contains only unrelated untracked `tmp/`,
which remains untouched. Scope is the visible Workspace waveform/scene UI,
focused static/browser verification and durable planning records. No hardware
output, scheduler, watchdog, independent main-client transport, BLE, MQTT,
firmware, credential or physical device binding is changed; hardware evidence
remains `blocked`.

### Before Action

User correction: the outer layer of every value control is the actual current
value control. The user must immediately see the current number, step it up or
down, and type into the value field without expanding anything. The expansion
layer is only a preset-grade drawer: select common values, add the current
value as a preset, or remove that preset. This rejects loose `1s/2s/5s` button
strips as the primary UI and also rejects raw professional numeric boxes as the
default workflow. The current implementation has the right data contract, but
its visual language can still read as repeated form blocks rather than one
confident value control with a secondary preset drawer.

Second user correction: the multi-device channel visualization is still not
quite mature. The latest operable device bus removes the duplicate channel-map
layer, but screenshots still risk reading as "device header plus small channel
tags plus repeated lane cards." The next improvement should make every concrete
device feel like a physical module with a shared active window and local
channel map, then let A/B or typed tracks remain independent inside that
module. Mobile must not pass by compressing the bus to a barely meaningful
strip or relying on horizontal sliding; desktop must not return to per-device
or per-channel row tables.

`ui-ux-pro-max` invocation evidence for this round: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran UX query
`waveform timeline direct manipulation presets current value device channels`;
ran design-system query `desktop entertainment tool timeline control workbench
tactile polished` with variance 8, motion 6 and density 7; ran UX query
`forms feedback progressive disclosure direct input sliders`; ran Vue stack
query `vue accessible buttons forms responsive`. Selected rules: visible
labels, input affordance, semantic number inputs with `inputmode`, direct
manipulation with keyboard/button fallback, mobile-first priority, no
horizontal-scroll primary workflow, bento parent/child hierarchy, active state
near the action and timeline as the task spine. Rejected generated suggestions:
marketing hero that displaces task ownership, decorative-only parallax,
hover-only effects, density-only compression, raw engineering forms as the
primary surface and any color/style recommendation that fights the existing
XiaoNian glass language.

Aceternity evidence for this round: corrected the CLI usage after
`npm run design:aceternity:search -- timeline` was rejected because the query
must use `-q`; `npm run design:aceternity:list` plus `--offset 100` and
`--offset 200` confirmed 276 registry items; focused searches for `timeline`
and `bento` returned the relevant candidate families; viewed
`@aceternity/timeline`, `@aceternity/bento-grid`, `@aceternity/input`,
`@aceternity/stateful-button` and `@aceternity/draggable-card`. Adopted
transferable principles: progress spine, parent/child bento modules, explicit
input affordance, direct manipulation feedback, stateful action feedback and
visible drag/resize boundaries. Rejected direct React/Tailwind/Radix/Motion
imports, scroll-driven marketing timeline, hover-only cards, animated shader
decoration, testimonials/pricing/terminal/navbar/gallery components and any
effect that hides task ownership.

Planned falsification tests: static contracts must fail if value controls lose
their outer direct number input/stepper or if preset clouds escape their drawer
as primary controls; fail if the old `scene-project__channel-map` or a device
row/table/matrix copy returns; fail if the bus track becomes a passive label
instead of a real button. Browser verification must prove visible direct value
input and preset add/remove, bus track center click selects the authoritative
editor, desktop DG-Lab and YCY EMS A/B channels remain side-by-side and
independent, 320/375 phone widths keep a meaningful device identity, bus map
and first real lane above STOP, and no changed labels clip under continuous
resize or 125% zoom. Visual acceptance remains `blocked` until the user reviews
the actual surface.

### During Action

Converted value-stepper numeric inputs from delayed `@change` to live `@input`
updates, then removed the browser verifier's manual `dispatchEvent('change')`
calls so the test exercises the same immediate typing path a user uses. Added
`formatControlDuration` and `formatControlCompactDuration` for editable values
so the outer current-value label, input field, selected-track headline, device
time-window chip and clip label share the same precision instead of showing
`3.0 秒` beside a `2.95` input.

Renamed the visible device header from the engineering-flavored `设备总线` to
`设备时间窗` while preserving the same operable per-channel buttons and timing
rails. This is a language and information-hierarchy correction, not a new
device protocol. The track editor's current-value controls were then changed
from a squeezed two-column label/stepper layout to a stacked label plus full
stepper, and the stepper columns were widened to keep both the current number
and `-0.25s/+0.25s` micro-adjust buttons visible.

Browser verification and visual inspection found two non-obvious issues. First,
the drag-resize path produced honest two-decimal values such as `3.08 秒`, so a
one-decimal test assertion was stale and was corrected. Second, a screenshot
showed the input value and right micro-adjust button clipped inside the right
track editor even though the outer label had been fixed; stacking the track
editor value header repaired that visual squeeze. No hardware, scheduler,
transport, credential or independent-main-client code was touched.

### Result And Evidence

- `implemented`: outer value controls now update immediately on input, not on
  blur/change, and the preset drawer remains the only place for selecting,
  adding or removing common grade values.
- `implemented`: editable duration/current-value labels use the same visible
  precision as the number field, preventing misleading label/input
  disagreement after direct typing or timeline dragging.
- `implemented`: `设备总线` visible copy became `设备时间窗`; the same
  per-channel buttons remain authoritative selectors for the track editor.
- `implemented`: right-side track-editor value controls now stack their label
  above a full-width stepper so the current number and both micro-adjust
  buttons remain visible.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  31 tests and now rejects change-only value steppers, missing `设备时间窗`
  copy, and a side-editor value header that squeezes the stepper into two
  columns.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed 17 tests, preserving the output-free scene v2 model and concrete
  device/channel edits.
- `implemented`: `npm run build` completed successfully.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  production-browser matrix for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, `1.25` zoom, keyboard order,
  direct current-value typing without manual change events, preset add/remove,
  device time-window track selection, JSON intake, CUNZHI fail-closed,
  candidate blocked state, virtual preview start/stop and regenerated
  screenshots under `output/playwright/waveform-workspace/`.

### Hostile Review

This is a real interaction correction but not final visual acceptance. The
outer current-value contract is now stronger: the value is visible, editable,
step-adjustable and kept in sync with its label without opening the drawer.
The multi-device visualization is also slightly less engineering-coded because
the header is now a `设备时间窗`, but the overall workbench still needs a
larger composition pass before it can honestly be called the "eye-opening"
one-page control surface the user wants. The current layout remains a
conservative transition: material intake, device time windows, channel lanes
and the selected editor are coherent enough for `mock-tested` evidence, but
not yet final product taste, real-user acceptance, native packaged evidence or
hardware binding.

Residual P0/P1 work: combined material/file intake, richer per-device/per-
channel waveform assignment, multi-clip draw/copy/undo/history, device
generation management, sensor-threshold capture, stale-preview recovery,
virtual readback/drift/reconnect, packaged/native/low-resource evidence, real
user review and physical-device readback after explicit authorization.

Quality dimension assessment: functionality `improved` for direct value entry
and device-time-window selection; safety `unchanged` because the preview is
still output-free; evidence integrity `improved` by removing synthetic change
events and adding screenshot-discovered clipping guards; installation
`unchanged`; compatibility `unchanged`; UX `improved` but final visual
acceptance remains `blocked`; performance `unknown` beyond the focused browser
matrix; maintainability `improved` through one value-control grammar;
observability `unchanged`; security `unchanged`.

## 2026-08-10 Device Bus Channel Visualization Follow-up

Base commit and rollback point: `cd2882a` (`checkpoint: refine direct value
controls`). The worktree is otherwise clean except unrelated untracked `tmp/`,
which remains untouched. Scope is the visible Workspace multi-device/channel
visualization, focused static/browser verification and durable documentation.
No physical output, real device identity, transport, watchdog, scheduler,
firmware, credential, BLE, MQTT or independent main-client code is changed;
hardware evidence remains `blocked`.

### Before Action

User correction: the current-value control grammar is correct only when the
outer surface itself shows and edits the current value; expansion is solely the
preset grade library. The remaining concern is that multi-device/channel
visualization still does not feel quite right. Current screenshots show a
better parent device grouping, but the visible shape still reads as a device
header plus a passive bus, summary pills, duplicate channel shortcut buttons
and repeated channel cards. The bus must become an operable device-film
selector instead of decoration.

False assumptions removed: passing "no table" contracts and making A/B tiles
side-by-side is enough to make the surface natural. Corrected assumption: each
concrete device needs one visible bus/time window first, then local channel
tracks inside that bus. Channel independence must remain complete, but the user
should perceive one device module before reading A/B or typed endpoints.

`ui-ux-pro-max` invocation evidence for this round: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran design
system query `desktop companion waveform multi-device direct value preset
device bus track editor`; ran UX query `direct manipulation numeric input
presets progressive disclosure status feedback`; ran product query `multi
device channel timeline bento dashboard no table`; ran Vue stack query `Vue
dashboard timeline input accessibility performance`.
Selected rules: Smart Home/IoT dashboard and status-page real-time monitoring
patterns, bento grouping for parent/child hierarchy, timeline/status near the
action, visible labels, semantic buttons, input affordance, no hidden
horizontal primary workflow, focus states and mobile-first responsive truth.
Rejected rules and generated suggestions: marketing single-column hero,
newsletter/showcase CTA structure, purple/pink cyber palette, decorative
parallax, density-only compression, hover-only controls and raw protocol-number
forms as the primary workflow.

Aceternity evidence for this round: `npx shadcn list @aceternity` inspected
registry offsets `0`, `100` and `200`; `view` inspected
`@aceternity/timeline`, `@aceternity/bento-grid`,
`@aceternity/stateful-button`, `@aceternity/focus-cards` and
`@aceternity/background-lines`. Adopted transferable principles: timeline spine
with filled progress rails, bento parent/child hierarchy, stateful visual
feedback, selected-focus emphasis and subtle line ambience that supports the
workbench. Rejected direct React/Tailwind/Motion imports, scroll-driven
marketing timeline, hover-only focus cards, infinite background animation,
testimonial/pricing/globe/terminal items and any component-gallery decoration.

Planned falsification tests: static contracts must fail if the operable device
bus is missing, if the old duplicate `scene-project__channel-map` shortcut
layer returns, if phone widths lose the visible device-bus tracks and first
real channel lane, or if lane cards become an isolated device board. Browser
verification must prove each DG-Lab/YCY EMS group has visible per-channel bus
track controls, desktop A/B siblings remain independent and side-by-side,
phone widths keep bus plus first real lane above STOP, and A/B editing is still
center-clickable. Visual acceptance remains `blocked` until the user confirms
it feels like a natural one-page workbench rather than a prettier generated
scaffold.

### During Action

Replaced the passive shared line plus separate `scene-project__channel-map`
buttons with an operable `scene-project__device-bus` film. Each bus track is a
real button containing the channel name, timing rail and current clip summary;
selecting a bus track selects the same authoritative lane/editor. The group
summary remains a compact secondary readout on desktop, while phone widths keep
the device name, bus tracks and first actual lane without the duplicate
shortcut layer.

Browser verification exposed two useful hazards and both were repaired. First,
the initial phone layout pushed the first real lane fully below the STOP bar.
Second, the first compression only exposed eight pixels of the lane, which was
still not a meaningful first-viewport signal. The mobile timeline spacing,
ruler height and bus-track density were tightened without hiding the bus or
relaxing the test. No hardware, scheduler, transport or credential code was
touched.

### Result And Evidence

- `implemented`: each device group now contains operable
  `.scene-project__device-bus-track` buttons with visible per-channel timing
  rails, followed by local editable channel tracks.
- `implemented`: the old duplicate `.scene-project__channel-map` layer is
  removed and guarded against return by static and browser contracts.
- `implemented`: phone widths preserve the device bus and first actual channel
  lane instead of repeating or hiding channel shortcuts in the first viewport.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  31 tests and now rejects missing operable device-bus structure or return of
  the old channel-map/card/matrix/device-board patterns.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed 17 tests, preserving the output-free scene v2 model.
- `implemented`: `npm run build` completed successfully.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  production-browser matrix for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, `1.25` zoom, keyboard order,
  direct value/preset edits, desktop operable device-bus and A/B side-by-side
  checks, phone device-bus/first-lane checks, old channel-map absence, CUNZHI
  fail-closed, candidate blocked state, virtual preview start/stop and
  regenerated screenshots under
  `output/playwright/waveform-workspace/`.

### Hostile Review

The visible workbench is more coherent, but still not final user acceptance.
Desktop now reads more like a parent device module whose bus is also a channel
selector, while phone shows a meaningful first real lane after the bus instead
of a false sliver or duplicate shortcut row. This is honest `mock-tested`
improvement, not award-level UI completion.
Remaining high-value work is combined material/file intake, multi-clip drawing
and copy, richer per-channel waveform assignment, undo/history, stale-preview
recovery, virtual readback/drift/disconnect, packaged/native/low-resource
evidence, real-user review and physical-device readback after explicit
authorization.

Quality dimension assessment: functionality `improved` for device/channel
legibility and bus selection; safety `unchanged` because preview remains
output-free; evidence integrity `improved` through stricter visible-geometry
and old-layer negative checks; installation `unchanged`; compatibility
`unchanged`; UX `improved` but final acceptance `blocked`; performance
`unknown` beyond focused browser matrix; maintainability `improved` by making
the device bus the single header-level channel selector; observability
`unchanged`; security `unchanged`.

## 2026-08-10 Value Control And Device Channel Visualization Follow-up

Base commit and rollback point: `c582d8e` (`checkpoint: refine waveform
workbench channel lanes`). The inherited work was checkpointed after
`git diff --check` and `node --test tests/frontend/layout-contract.test.mjs`.
Untracked `tmp/` remains unrelated and untouched. Scope is limited to the
visible Workspace wave/scene UI, static/browser verification and durable
documentation. No physical output, device runtime, scheduler, watchdog,
transport, BLE, MQTT, firmware, device registry, credential or independent
main-client code is changed; hardware evidence remains `blocked`.

### Before Action

User correction: the outer control must show the current value and allow direct
stepper/input editing without expansion. Expansion is only the preset-grade
library where the user selects, adds or removes common values. The same
semantics must apply consistently across duration, loop, countdown, strength,
speed, device-linked durations and actuator percentages instead of mixing
numeric inputs, range-only rails, hidden "current value" details and isolated
short preset buttons. The user also flagged that the
multi-device channel visualization is still not quite right: the current
parent-lane repair reduces repetition but still visually reads too much like
per-channel rows inside a card.

False assumptions removed: fixed preset strips are enough for beginner UX, and
showing every channel as a full horizontal row is the clearest way to preserve
independent channel editing. Corrected assumptions: one value-control grammar
must teach itself everywhere, and each concrete device should read as one
device module with A/B or typed channel tiles clustered inside it. Desktop
wide layouts should show sibling channels side-by-side where possible; mobile
may stack, but must keep the parent device identity and channel ownership
visible without hidden horizontal swipes.

`ui-ux-pro-max` invocation evidence for this round: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran design
system query `desktop companion waveform scene multi device direct value
preset control` with `--variance 8 --motion 6 --density 7`; ran UX query
`direct manipulation numeric input presets progressive disclosure device
channel visualization`; ran UX query `timeline tracks visible status no
horizontal scroll mobile priority direct manipulation`; ran Vue stack query
`Vue dashboard timeline drag accessible performance input latency`. Selected
rules: visible input labels, real numeric input affordance, inputmode for
mobile keyboards, focus states, no horizontal-scroll primary workflow, direct
manipulation plus visible fallback controls, active status near the action,
mobile-first priority and reduced-motion safety. Rejected rules and generated
suggestions: newsletter/marketing pattern, purple cyber palette, decorative
parallax, hover-only effects, density-only compression, and dumping protocol
numbers as the default workflow.

Aceternity evidence for this round: live registry list still returns 276
items at offsets `0`, `100` and `200`. Focused searches covered `timeline`,
`input`, `draggable`, `slider` and `bento`. Adopted transferable principles:
timeline as the spine, bento as parent/child device grouping, input/label as
current-value affordance, slider/draggable references as direct manipulation
with fallback controls, focus/stateful buttons for visible active state and
subtle background line/noise ambience as hierarchy support. Rejected:
React/Tailwind/Motion imports, marketing hero blocks, testimonial/pricing/
globe/terminal components, hover-only card effects, gesture-only swipe stacks
and component-gallery decoration.

Planned falsification tests: static contracts must fail if strength/speed or
linked device duration return to range-only/fixed-preset-only controls, if
value pickers lack preset drawers and add/remove tools, if the desktop channel
surface stays a single-column row stack, or if the time ruler keeps a left-row
offset intended for the old table layout. Browser verification must directly
input and add/remove a value preset, prove strength/speed current values are
editable outside the drawer, prove YCY cup A/B/C percentages are visible and
directly editable outside any drawer, prove YCY EMS A/B channels sit
side-by-side in one device module on desktop widths, and keep the 320/375
first-viewport, continuous-resize, zoom, source-switch and virtual-preview
checks green.
Visual acceptance remains `blocked` until user review confirms the direction.

### During Action

Extended the inherited value-picker work instead of introducing another
control grammar. Strength, speed, per-track duration, start, loop count, global
loop duration, total countdown, linked YCY cup/enema duration and CUNZHI01
motion strength/duration now share the same surface contract: visible current
value, direct stepper/input editing, and a separate preset drawer with
add-current and remove-current controls. The old range-only rails and fixed
duration/motion preset strips remain deleted.

Expanded the channel-visualization fix beyond the literal A/B layout. The
device header now contains a compact channel mini-timeline for each A/B or typed
track, so users can see channel ownership and relative clip position before
reading the detailed lane tiles. Corrected a deeper sibling defect where
CUNZHI01 was displayed as separate `CUNZHI01 E #1` and `CUNZHI01 M #1` pseudo
devices; it now remains one concrete `CUNZHI01 #1` module with E electrical and
M vibration typed tracks under the same device identity. `activeSlotCount` now
comes from scene device slots rather than display rows, preventing channel
splits from inflating the device-instance count.

This follow-up corrected two remaining semantic/visual mismatches from the
user's latest review. YCY cup A/B/C motor percentages are now visible mini
current-value controls with direct input/stepper editing and their own preset
drawers; they are no longer hidden behind an "A/B/C 当前值" disclosure. The
CUNZHI01 motion card no longer repeats a hidden "精细调节" numeric input for the
same value already shown outside. Each device group header also shows a compact
window/enabled/blocked summary beside the channel map so users can understand
the device module before reading every lane. Browser checks exposed four
implementation hazards during the repair: the new summary initially pushed the
320px first lane below the mobile STOP bar, candidate blocked text inherited a
single-line channel-map style, the cup editor inherited a three-column device
grid that collapsed its preset summary to zero width, and short 1-second
actuator clips did not have enough readable capsule width. All four were fixed
without adding a new page, hiding capability or moving controls into an expert
drawer.

Aceternity follow-up evidence: registry pages at offsets `0`, `100` and `200`
were inspected; individual searches/views covered `timeline`, `bento-grid`,
`input`, `draggable-card`, `stateful-button`, `slider`, `label` and
`folder-with-files`. `folder-with-files` is token-gated and was rejected as
implementation evidence. Adopted principles were visible timeline spine,
parent/child bento grouping, explicit input affordance, draggable feedback with
button fallback and stateful progress feedback. Rejected direct
React/Tailwind/Motion imports, token-gated examples, hover-only gestures and
marketing/gallery components.

One-step horizon: make the current workbench less table-like without deleting
channel independence. Ten-step horizon: the mini-timeline header must survive
multi-clip drawing, per-channel material assignment, undo/history, device
generation add/remove and stale-preview recovery without becoming another
detached editor. Hundred-step horizon: the same device-instance versus
capability-channel distinction must carry to DG-Lab, YCY/Yokonex, CUNZHI01,
future devices, desktop/mobile/pet/Tavern projections and hardware-readback
evidence. Counterfactual: if mini-timelines become too dense, collapse their
metadata first while preserving the one-device module, not by splitting channels
back into separate rows or pages.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` keeps the preset drawer as the only
  preset-management layer and adds direct current-value editing to the linked
  device duration/strength controls inherited from this round, plus visible
  YCY cup A/B/C current-value controls.
- `implemented`: each device header renders `.scene-project__channel-map-track`
  mini-timelines plus window/enabled/blocked summary, and CUNZHI01 is
  represented as one `CUNZHI01 #n` device module instead of E/M pseudo devices.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  31 tests and now rejects missing device summaries, missing channel-map mini
  timelines, hidden cup A/B/C values, old rail/preset strips and CUNZHI01 E/M
  pseudo-device labels.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed 17 tests, preserving the output-free scene v2 draft semantics.
- `implemented`: `npm run build` completed successfully.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  production-browser matrix for 320/375/768/1024/1440/1920 widths, light/dark
  themes, library/dglab/ycy sources, continuous 320..1920 resize, 1.25 zoom,
  keyboard order, JSON file intake, CUNZHI01 fail-closed control, candidate
  generation blocking, direct strength/speed/YCY cup A/B/C value input,
  preset add/remove behavior, channel summary and channel mini-timeline
  visibility.
  Screenshots were regenerated under `output/playwright/waveform-workspace/`.

### Hostile Review

The change still does not prove final product feel, true user acceptance,
native packaged behavior, low-resource performance, multi-clip drawing,
sortable material intake, undo/history, stale-preview recovery, live device
readback or any physical output. The latest screenshots are more coherent, but
still conservative compared with the user's "眼前一亮、一页轻松控制" target.
Raw protocol fields still exist only in the collapsed engineering/calibration
area and remain acceptable only because they are not the default workflow.
No secrets, tokens, BLE/MQTT/device runtime or physical identifiers were added.

Quality dimension assessment: functionality `improved` for direct value
editing and CUNZHI01 device identity; safety `unchanged` because output remains
preview-only; evidence integrity `improved` through stricter browser/static
guards; installation `unchanged`; compatibility `improved` for typed
device/channel modeling; UX `improved` but final acceptance `blocked`;
performance `unknown` beyond focused browser matrix; maintainability
`improved` by one control grammar; observability `unchanged`; security
`unchanged`.

## 2026-08-10 Waveform Workbench Intuition Reset

Base commit and rollback point: `ab14137` (`checkpoint: preserve blocked
waveform workspace review`). The previous UI iteration is preserved as a
recoverable blocked checkpoint, not accepted visual evidence. Untracked `tmp/`
contains unrelated research artifacts and remains untouched. Scope is limited
to the visible Workspace wave/scene UI, focused browser/static verification and
durable documentation. No physical output, device runtime, watchdog, scheduler,
transport, BLE, MQTT, firmware, credential or independent main-client code is
changed; hardware evidence remains `blocked`.

### Before Action

User defect report: the surface is getting worse and less intuitive. The real
root cause is not clipping anymore; it is product structure. The current
visible surface still duplicates the same device/channel truth in the visual
timeline, a separate device-card board, a selected-track editor, a quick deck,
compatibility summaries and a hidden device shelf. That makes the user read a
generated engineering cockpit instead of operating one natural workbench.

False assumption removed: making every channel independently editable means it
must appear as a repeated row or card. Corrected assumption: independent A/B
and typed tracks must remain complete, but they should live inside one concrete
device module with local track ribbons, one selected inspector and visible
fallback controls. Device quantity and generation choices should be visible as
a compact dock near the action, not buried in a late hidden shelf or duplicated
as another device board.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md`; ran design
system query `desktop companion waveform scene workspace direct manipulation
multi device` with variance `8`, motion `6` and density `6`; ran UX query
`direct manipulation timeline tracks visible status progressive disclosure no
horizontal swipe`; ran Vue stack query `Vue desktop dashboard timeline drag
accessible performance`. Selected rules: no horizontal-scroll or hidden swipe
as a primary workflow, visible status/feedback near the action, visible labels,
focus states, touch-size fallback controls, reduced-motion support, and
responsive truth for every label and unit. Rejected: marketing single-column
hero as product structure, hover-only focus effects, decorative parallax, raw
professional number grids as the default workflow and density-only compression.

Aceternity evidence: live registry list returned 276 items at offsets `0`,
`100` and `200`; searches covered `timeline`, `bento` and `file upload`;
`view` inspected `timeline`, `bento-grid`, `floating-dock`, `file-upload`,
`stateful-button`, `draggable-card`, `tabs`, `focus-cards`,
`background-lines` and `loader`. `empty-state-with-cards` and
`hero-with-chat-input` were visible in the list but blocked by registry
authorization, so they were not used as implementation evidence. Adopted as
transferable principles: timeline as the task spine, bento as a parent/child
grid hierarchy rather than repeated cards, material/file objects as visible
chips, dock as compact nearby device access without stealing the workflow,
selected focus emphasis, stateful preview feedback, direct manipulation with
visible handles, and subtle line ambience. Rejected: direct
React/Tailwind/Radix/Motion imports, hover-only card blur, random physics,
full-screen marketing backgrounds, terminal/globe/testimonial components,
paid/unauthorized blocks, and component-gallery decoration.

Planned falsification tests: static contracts must fail if the duplicate
`.scene-project__device-board`, `.scene-project__device-card`,
`.scene-project__track-chip` or `.scene-project__device-library` return, if
device/generation controls are only available in a hidden shelf, if mobile
hides inactive device families to fake simplicity, or if timeline lanes keep
the old table structure. Browser verification must select and edit YCY EMS B
through the timeline itself, prove material/source switching preserves the
selected track, prove device dock controls are center-clickable, prove CUNZHI01
can be added from the visible dock, and keep required
width/theme/continuous-resize/zoom checks green. Visual acceptance remains
`blocked` until user review confirms the direction.

### During Action

Removed the obsolete device-card/track-chip board and hidden device-library
path from the verification contract, removed their dead helper functions, and
made tests reject their return. Updated the device dock to behave as a visible
device layer near the timeline rather than a late hidden shelf: common
arrangements remain visible, all device families remain reachable on mobile,
and fleet cards use a less table-like adaptive grid. Updated the browser
verifier so YCY EMS B is selected, edited, dragged and resized directly through
the timeline lane rather than through the deleted device-chip board.

One-step horizon: remove one duplicate layer and make the timeline/device dock
feel like the primary workbench without deleting capability. Ten-step horizon:
the new shape must support multi-clip editing, undo/history, material sorting,
per-channel assignment, generation add/remove, preview stale recovery and
virtual readback without reintroducing control islands. Hundred-step horizon:
the same grammar must survive DG-Lab, YCY/Yokonex, CUNZHI01, future device
families, desktop/mobile/pet/Tavern projections, licensing boundaries and
physical readback gates. Counterfactual: if compact device modules obscure A/B
agency, keep richer labels inside each device module rather than rebuilding a
separate row table or control page.

## 2026-08-10 Waveform Intuition Regression Correction

Base commit and rollback point: `7527ec3` (`checkpoint: add direct timeline
clip manipulation`). Inherited dirty work from the material-pool coherence
round is intentionally preserved; untracked `tmp/` is unrelated and untouched.
Scope remains visible Workspace UI, static contracts, browser verification and
durable documentation only. No hardware output, transport, watchdog, BLE, MQTT,
firmware, device registry, physical scheduler, credentials or independent
control-panel runtime is changed; physical evidence remains `blocked`.

### Before Action

User defect report: the workspace is becoming less intuitive even after
geometry checks pass. Screenshots confirm the browser gate can be green while
the visible result still feels like a generated card pile: the top command hero,
material shelf, device rows, selected-track editor and side status compete for
attention; on mobile, the first viewport only shows the beginning of the
timeline, and any claimed horizontal/hidden affordance is not user-visible.

False assumption removed in this round: a channel row per device is acceptable
as long as it is visually grouped. Corrected assumption: the time surface should
read like one operational bench, where each concrete device is a parent lane
and its A/B or typed capability tracks sit inside that device lane without
repeating the same table-like left labels. The first viewport must prioritize
current task, material, playable timeline, selected track and safe preview over
secondary rack, compatibility and calibration cards.

`ui-ux-pro-max` invocation evidence for this correction: reread `SKILL.md`,
`quick-reference.md` and `pro-rules.md`; ran design-system query `desktop
companion waveform scene multi device natural control playful glass` with
`--variance 8 --motion 7 --density 6`, UX query `one page operational workspace
direct manipulation timeline device control`, and Vue stack query `Vue
responsive dashboard interaction layout`. Selected rules: direct manipulation
with visible fallback buttons, active state, touch targets, no hidden horizontal
gesture as primary workflow, content priority on mobile, no density-only
compression, no marketing hero, and visible error/blocked repair near the
action. Rejected results: app-store landing structure, decorative parallax,
generic bento as card pile, raw numeric forms, and any split between simple
view and hidden expert editor.

Aceternity evidence for this correction: `shadcn list @aceternity` returned 276
items, and offsets `0`, `100` and `200` were inspected. Relevant families
selected as principles: `timeline` for parent/child progression, `file-upload`
and `folder-with-files` for material objects, `tabs` and `navbar-pill` for
active capsules, `focus-cards` for selected-track emphasis,
`stateful-button`/`loader` for preview state, `draggable-card(s)` for visible
drag handles plus fallback buttons, and `background-lines`/`noise-background`
for subtle workspace ambience. Rejected: testimonial, pricing, globe,
terminal, marketing hero, hover-only cards, token-gated examples and direct
React/Tailwind/Motion imports.

Planned falsification tests: static contracts must fail if the device timeline
does not contain an explicit parent-lane stack, or if the old row-only mental
model is reintroduced. Browser verification must continue proving source
switches preserve the current material/timeline/editor, selected timeline clips
remain center-clickable and draggable, and mobile first viewport still exposes
a timeline lane without relying on a hidden horizontal scroll. Visual
acceptance remains `blocked` until the user approves the direction; focused
green tests are only `mock-tested`.

One-step horizon: reduce visual competition and compress parent device lanes
without deleting any channel capability. Ten-step horizon: this lane model must
support multi-clip drawing, undo/history, per-channel material assignment,
device add/remove, stale-preview recovery and virtual readback without another
control center. Hundred-step horizon: the same visual grammar must survive
DG-Lab, YCY/Yokonex, CUNZHI01 and future devices, desktop/mobile/pet/Tavern
projections, licensing boundaries and physical readback gates. Counterfactual:
if parent-lane compaction hides channel agency, revert to fuller per-channel
labels but keep them in the same device lane rather than rebuilding a table or
brand page.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` now renders each concrete device as a
  parent timeline lane with A/B or typed capability child lanes inside a
  `.scene-project__lane-stack`. The semantic command summary keeps mobile
  safety visible as `只预演` without spending a separate full-width pill row.
- `implemented`: `workspace.css` uses explicit device/track label width
  variables, fixed timeline-canvas height and responsive overrides so selected
  quick actions do not overlap draggable clips and mid-width labels keep
  readable dimensions.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests after the new
  parent-lane contract and mobile summary contract were added.
- `implemented`: `npm run build` completed successfully after the UI changes.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed with
  six required widths, light/dark themes, `library/dglab/ycy` sources,
  continuous `320..1920` resize, `1.25` zoom, keyboard order, source-preserving
  material/timeline behavior, virtual preview checks and screenshots under
  `output/playwright/waveform-workspace/`.
- `mock-tested`: the browser verifier first failed on a real selected-clip
  center-hit interception and then on continuous `520px` label clipping. Both
  were fixed before the passing run, so the final evidence is not a false green
  caused by weakening checks.

### Hostile Review

The change improves the timeline's information architecture but does not make
the workspace visually accepted. It reduces repeated device rows, preserves
independent channel agency and keeps mobile safety visible, but the surrounding
surface still has conservative card weight and the old source-specific editors
remain below the workbench. The next UI risk is that adding multi-clip editing,
device generation controls and richer sensor tracks could re-expand the card
pile unless those capabilities are carried by direct manipulation, inline track
affordances and one material intake model.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Parent lanes preserve all existing tracks while reducing repeated timeline labels |
| Safety | unchanged | No physical output path or scheduler behavior changed; UI still states output-free preview |
| Evidence integrity | improved | Static, build and browser checks caught and fixed two real visual/interaction defects |
| Installation | unchanged | No packaged or fresh-install run was performed |
| Compatibility | unchanged | Vue/Electron frontend only; no backend route, protocol or source adapter contract changed |
| UX | improved | Device/channel timeline is less table-like and mobile safety summary uses less first-viewport space |
| Performance | unchanged | CSS-only layout changes; no new dependency or animation loop |
| Maintainability | improved | Parent-lane stack gives a clearer contract for future multi-clip/device expansion |
| Observability | unchanged | No logging or telemetry changes |
| Security | unchanged | No credentials, endpoints, physical identifiers or external routes changed |

### Residual And Rollback

Visual acceptance remains `blocked` pending user review and deeper work:
combined material/file intake, true multi-clip drawing/copying, undo/history,
device generation management, richer per-device/per-channel assignment,
sensor-threshold capture, stale-preview recovery, virtual readback/drift/
disconnect recovery, packaged/native/low-end evidence and real-user acceptance.
Physical hardware evidence remains `blocked` because no device output was
authorized. Roll back this correction to `7527ec3` plus the previous inherited
material-pool draft if the parent-lane model proves less usable in review.

## 2026-08-10 Waveform Material Pool Coherence Round

Base commit and rollback point: `7527ec3` (`checkpoint: add direct timeline
clip manipulation`). The worktree is clean except untracked `tmp/`, which is
not part of this round and remains untouched. Scope is limited to the visible
Workspace material/timeline UI, static/browser verification and durable
documentation. No hardware output, physical binding, scheduler, watchdog,
transport, BLE, MQTT, firmware, pairing, credential, replay endpoint or
independent-main-client behavior is changed; physical evidence remains
`blocked`.

### Before Action

User defect report: the interface still feels less intuitive after the latest
rounds. The current implementation has real clip drag/resize, but the workspace
still reads as several source-shaped tools stitched together: a source dock
switches `波形库 / 导入文件 / 录制动作`, each source opens its old studio below,
and the timeline consumes only the current source. This preserves too much of
the implementation/source shape, so Pulse, file import, YCY recording and the
generic library still feel like peer products instead of materials feeding one
scene.

Latest-commit decay risk: `7527ec3` improved timeline direct manipulation, but
it can still pass browser geometry checks while leaving the user workflow
fragmented. False assumption removed in this round: a renamed source tab is
enough to make materials unified. Correct model: material intake must be a
persistent shelf/pool near the timeline, with visible material objects that can
be selected and assigned without changing the user's place in the scene.

`ui-ux-pro-max` invocation for this round: reread `SKILL.md`, reread
`quick-reference.md` and `pro-rules.md`; ran design-system query `desktop
companion waveform device control material pool one page timeline` with
`--variance 8 --motion 6 --density 7`; the tool suggested bento/app-store
patterns, but the landing-page pattern and pink/dark palette were rejected as
marketing/product mismatch. Ran UX query `material intake sortable clips
timeline direct manipulation contextual controls`, which returned zero results,
then retried broader UX query `direct manipulation keyboard gesture feedback
touch controls`. Selected rules: keyboard navigation, visible focus, 44px touch
targets, 8px spacing, no horizontal swipe as the primary interaction, direct
manipulation with non-gesture alternatives, source switching that preserves
task context, and responsive truth for labels/controls. Rejected rules/patterns:
data-dense tables, density-only compression, hover-only effects, marketing
hero, decorative animation, raw engineering numeric forms as the primary
surface, and any imported React/Tailwind/Motion component code.

Aceternity evidence this round: `npx shadcn list @aceternity` returned 276
items; offsets `0`, `100` and `200` were inspected. Viewed `timeline`,
`file-upload`, `draggable-card`, `tabs`, `bento-grid`, `focus-cards`,
`stateful-button`, `background-lines`, `loader` and
`features-section-demo-3`. `expandable-card-on-click` and
`hero-section-with-tabs` were token-gated and rejected as unavailable. Adopted:
material upload as a visible object shelf, active capsules with state
continuity, selected-card/focus emphasis, bento only as hierarchy reduction,
stateful preview feedback, drag affordance language with keyboard alternatives,
and subtle line ambience only where it reinforces timeline work. Rejected:
component-gallery decoration, hover-only blur, draggable physics without
fallback, infinite loaders/backgrounds, cobe/globe marketing blocks, testimonial
or hero blocks and framework dependencies.

Planned falsification tests: static contracts must fail if the visible
Workspace lacks a material shelf, selected material chips, source-to-material
adapters, or if the old source tabs are the only material model. Browser
verification must fail if a material chip cannot be center-clicked, if selecting
`导入文件` or `录制动作` loses the currently selected track/timeline editor, if
the current timeline/editor cannot show the selected material, or if the new
material shelf clips at required widths/zoom. Existing drag/resize and virtual
preview checks must continue to pass.

One-step horizon: add a persistent material shelf above the timeline and make
material chips select/assign to the current track without moving the user to a
different page. Ten-step horizon: this shelf becomes sortable multi-clip intake,
file import landing, recording capture, undo/history and stale-preview recovery
without creating another editor. Hundred-step horizon: the material model must
survive DG-Lab, YCY/Yokonex, CUNZHI01 and future adapters as one canonical
scene asset layer. Counterfactual: if a visible material shelf adds clutter, the
fallback is not to hide it behind an expert drawer but to merge it with the
timeline ruler or selected-track overlay while preserving one-step assignment.

## 2026-08-10 Waveform Direct Timeline Affordance Round

Base commit and rollback point: `b2c12c3` (`checkpoint: correct mobile waveform
intuition regression`). The worktree is clean except untracked `tmp/`, which is
not part of this round and remains untouched. Scope is limited to the visible
Workspace waveform/device-linking UI, browser/static verification and durable
documentation. No hardware output, physical binding, scheduler, watchdog,
transport, BLE, MQTT, firmware, pairing, credential, replay endpoint or
independent-main-client behavior is changed; physical evidence remains
`blocked`.

### Before Action

User defect report: the visible surface still feels less intuitive even after
several rounds. The current implementation has a same-page workbench, but the
user job is still broken into many regions: current status hero, material dock,
timeline, device cards, selected-track side editor, global rhythm deck, preview,
compatibility and device shelf. This creates the same "generated card pile"
feeling even though the old matrix and control center have been removed.

Latest-commit decay risk: `b2c12c3` correctly fixed a phone semantic regression,
but it still optimized mainly for text visibility and first-viewport geometry.
The browser verifier can prove clipping and lane visibility, but it cannot yet
falsify whether the timeline itself feels like a directly adjustable object.
That is the false assumption for this round: a clickable row plus a distant
side editor is not enough direct manipulation.

`ui-ux-pro-max` invocation for this round: reread `SKILL.md`, reread
`quick-reference.md` and `pro-rules.md`; ran design-system query `desktop
companion waveform device control one page direct manipulation timeline` with
`--variance 8 --motion 6 --density 7`; ran UX query `timeline direct
manipulation drag handles keyboard alternatives contextual controls`; ran style
query `bento dashboard control cockpit workflow direct manipulation`; ran Vue
stack query `Vue accessible dynamic controls responsive timeline keyboard`.
Selected rules: direct manipulation must have visible handles plus keyboard or
button alternatives; touch/click targets must remain reachable; no horizontal
swipe as the primary interaction; no hiding required capability behind an
expert layer; stateful buttons must show the current operation; focus order and
labels must remain semantic. Rejected rules/patterns: generated minimal landing
page output, raw data-dense dashboard tables, hover-only focus behavior,
decorative animation as proof of polish, density-only compression and any
React/Tailwind/Motion code import.

Aceternity evidence this round: registry list still exposes 276 items; offsets
0, 100 and 200 were inspected. `search` with appended keywords fails in the
current shadcn CLI by treating the keyword as another registry namespace, so the
fallback was direct `view` of relevant families. Viewed `timeline`,
`bento-grid`, `tabs`, `file-upload`, `stateful-button`, `draggable-card`,
`focus-cards`, `background-lines`, `floating-dock` and `loader`. Adopted:
timeline progress as the task-bearing object, bento hierarchy only where it
reduces decision cost, active capsules for source/material selection, file
intake as one material shelf, stateful preview action, focus emphasis for the
selected track, visible drag/resize affordance language translated into
buttons/handles, and subtle line ambience only behind work. Rejected:
React/Radix/Motion dependencies, hover-only dock/focus interactions, draggable
physics without keyboard fallback, animated background loops, token-gated or
marketing-only blocks and component-gallery decoration.

Planned falsification tests: static contracts must fail if timeline clips lack
visible start/end handles, same-surface adjustment controls or keyboard/click
alternatives. Browser verification must fail if a selected timeline lane cannot
be center-clicked, if its handles are missing, if "后移/拉长" adjustments do
not update the selected-track editor, if the new controls clip at required
widths/zoom, or if mobile first-viewport status/timeline evidence regresses.

One-step horizon: add visible timeline clip handles and small same-lane nudge
controls that edit the same selected track state already used by the side
editor. Ten-step horizon: this becomes the bridge to real drag/resize,
undo/history, clip material ordering, stale-preview recovery and sensor
threshold capture without inventing another page. Hundred-step horizon: the
timeline must remain the standard scene editor across DG-Lab, YCY/Yokonex,
CUNZHI01 and future devices; low-level protocol units remain translation
evidence, not the default user surface. Counterfactual: if visible handles add
too much local clutter, the fallback is not to hide them in an expert drawer but
to make a selected-track overlay or popover that preserves directness and
keyboard access.

### Completed In This Round

- `implemented`: timeline clips now have visible start/end handles plus a real
  pointer interaction path. Dragging the clip body moves the selected track
  start time; dragging the right handle changes the per-loop duration; dragging
  the left handle keeps the end fixed and changes start/duration together. The
  existing `提前`、`后移`、`缩短`、`拉长` buttons remain visible keyboard/click
  alternatives and update the same track edit state.
- `implemented`: drag listeners are cleaned up on pointer end, cancel and
  component unmount; the root exposes `data-timeline-dragging` so the UI can
  suppress accidental text selection and show the correct grabbing cursor.
- `implemented`: the board gives the timeline slightly more desktop width and
  reduces the visual weight of device/track cards so the time axis reads more
  like the primary task object instead of one more card in a generated stack.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests. Static
  contracts now fail if the clip body/handles, pointer modes, dragging state or
  button alternatives disappear.
- `mock-tested`: `npm run build` passed.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed
  `320/375/768/1024/1440/1920`, light/dark themes, `library/dglab/ycy`
  sources, continuous `320..1920` resize, 125% zoom, keyboard source order,
  plan-only compilation, JSON intake, CUNZHI fail-closed mutation control and
  candidate-generation blocked state. The verifier now really drags YCY EMS V2
  B's clip body from `500ms` back to `0ms`, then drags the end handle to expand
  per-loop duration beyond `2.5s`.
- `mock-tested`: refreshed screenshots were inspected at
  `output/playwright/waveform-workspace/1024-light-library.png`,
  `1440-dark-library.png`, `320-light-library.png` and
  `375-dark-library-editor.png`. They show a more honest timeline object with
  visible clip handles, but not final user acceptance.

### After Action Review

First-time user: improved because a visible timeline clip is no longer a fake
affordance; it can be moved and resized directly without opening raw numeric
fields. Daily operator: improved because B-channel timing changes are visible
on the timeline and synchronized to the editor and preview draft. Designer:
improved but still `blocked`; the stage still has conservative card weight
below the main axis and does not yet deliver the requested "眼前一亮" one-page
composition. Maintainer/future integrator: improved because the drag path uses
the existing track edit store rather than adding another waveform editor.

Remaining `blocked`: one combined draggable/sortable material/file intake,
true multi-clip drawing/copying, left-handle browser negative proof, undo/
history, stale-preview recovery, sensor threshold capture, richer device
generation management, virtual readback/drift/reconnect recovery, packaged
native visual matrix, low-resource proof, real-user acceptance, independent
main-client binding and all physical output/readback evidence.

Quality dimensions: functionality `improved` for timeline direct manipulation;
safety `unchanged` with no physical output path touched; evidence integrity
`improved` through static and browser drag/resize checks; installation
`unchanged`; compatibility `improved` for browser widths/zoom only; UX
`improved but blocked`; performance `unchanged`; maintainability `improved`
because the interaction reuses one track-edit owner; observability `improved`
through refreshed screenshots and concrete drag assertions; security
`unchanged`.

## 2026-08-10 Waveform Intuition Regression Correction Round

Base commit and rollback point: `0ef45b8` (`checkpoint: improve waveform
workbench intuition`). Inherited dirty work exists from the mobile first-
viewport repair round: docs, `frontend/src/styles/workspace.css` and
`scripts/verify-waveform-workspace-browser.js` are modified, and untracked
`tmp/` remains excluded. This round does not commit the inherited correction as
accepted because the user correctly reports that the surface became less
intuitive. Scope is limited to UI composition, browser verification and durable
evidence. No hardware output, scheduler, transport, credential, pairing,
firmware, BLE, MQTT or WebSocket behavior is changed; physical evidence remains
`blocked`.

### Before Action

Latest visible defect: the previous phone repair optimized for "timeline/lane
visible in first viewport" by shrinking or hiding the workbench title, selected
track explanation, source-dock identity and timeline explanation. It also let a
legacy mobile rule make the `安全` tile in the global advanced-judgment strip
span a full row. The result technically exposed the timeline, but the first
screen became a fragmented dashboard of small pills and compressed cards. That
matches the user's criticism: more pixels were visible, but the interaction
became less natural and less product-like.

False product assumption being removed: first-viewport success can be measured
by geometry alone. Correct model: the first screen must keep a clear task
anchor, readable current-track context, visible safety/state projection and the
first manipulable timeline lane without relying on hidden horizontal scroll,
tiny labels, or status-card sprawl.

`ui-ux-pro-max` invocation for this correction: reread `SKILL.md`, scanned
`quick-reference.md` sections for accessibility, touch, performance, layout,
typography, animation, forms and navigation, and reread `pro-rules.md`; ran
design-system query `desktop entertainment control waveform timeline direct
manipulation cockpit` with `--variance 8 --motion 6 --density 7`; ran UX query
`timeline direct manipulation touch controls progressive disclosure`; ran style
query `bento dashboard control cockpit workflow`; ran Vue stack query `Vue
accessibility responsive keyboard layout`. Selected rules: content priority,
recognition over recall, no hidden main interaction, no horizontal swipe as the
primary path, minimum 44px touch targets, semantic buttons/switches, readable
current state, and restrained motion. Rejected rules/patterns: mobile kinetic
brutalist skinning, decorative marquee/parallax, "minimal landing page" hero,
hover-only focus effects, and density-only compression that hides the task.

Planned falsification tests: browser verification must fail if the global
advanced-judgment rail at `320px`/`375px` expands into a multi-row card stack,
if the first viewport loses the timeline/lane again, if the current-track
semantic summary clips or disappears, or if source tabs, preview buttons and
status controls become off-screen or overlapped by the mobile STOP bar.

### Completed In This Round

- `implemented`: the mobile global advanced-judgment strip now overrides the
  inherited `flow-dashboard__tile:nth-of-type(3)` sprawl, so `安全` remains a
  compact clickable status tile instead of consuming a full row on phones.
- `implemented`: `StatusCockpit` now exposes a deliberate short model label for
  narrow viewports (`已配置` / `待配置`) while desktop keeps the full `模型已配置` /
  `模型待配置` wording.
- `implemented`: the waveform workbench phone layout restores the visible
  `波形工作台` task title, current-track explanation and material-source identity,
  then replaces the previous four tiny status pills with one semantic
  material/device/track/countdown summary line.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests.
- `mock-tested`: `npm run build` passed.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed
  `320/375/768/1024/1440/1920`, light/dark themes, sources
  `library/dglab/ycy`, continuous `320..1920` resize, 125% zoom, keyboard
  source order, plan-only compilation, JSON file intake, CUNZHI fail-closed
  mutation control and candidate-generation blocked state. The verifier now
  additionally asserts that the phone global status rail stays compact and that
  the default phone workspace still exposes timeline plus first concrete lane.

### After Action Review

First-time user: improved from the immediate regression because the first
screen again names the workbench and current track instead of presenting only
small disconnected pills. Daily operator: improved because the global
judgment/safety/model strip no longer pushes the timeline down by a full
mobile row. Designer: improved but still `blocked`; this restores task meaning
and responsive truth, not the final direct-manipulation "eye-opening" editor.
Maintainer/future integrator: improved by adding a browser guard against the
specific geometry-only failure mode.

Remaining `blocked`: combined material/file intake as manipulable clips,
direct waveform/timeline drag and resize, undo/history, stale-preview recovery,
sensor-threshold capture, richer device-generation management, packaged/native
visual matrix, low-resource proof, real-user acceptance, independent main
client binding and all physical output/readback evidence.

Quality dimensions: functionality `unchanged` with no capability removed;
safety `unchanged`; evidence integrity `improved`; installation `unchanged`;
compatibility `improved` for responsive browser widths and zoom only; UX
`improved but blocked`; performance `unchanged`; maintainability `improved`;
observability `improved` through refreshed screenshots; security `unchanged`.

## 2026-08-10 Waveform Mobile First-Viewport Repair Round

Base commit and rollback point: `0ef45b8` (`checkpoint: improve waveform
workbench intuition`). The working tree is clean except untracked `tmp/`, which
remains excluded. This round responds to the user's review that the interface
is becoming less intuitive. Scope is limited to the visible waveform workspace,
layout contracts, browser verification and durable documentation. No scheduler,
transport, BLE, MQTT, WebSocket, pairing, firmware, credential or physical
output path is changed; hardware evidence remains `blocked`.

### Before Action

- Current defect: the `320px` first viewport still shows the global judgment
  strip, navigation, a large current-operation hero and material dock, then only
  reaches the `设备联动` header. The first real timeline lane sits below the
  screen. That makes the surface feel like another generated status/card stack
  instead of a direct operational workbench.
- False product assumption being removed: compressing labels and hiding page
  headings is enough for mobile. Correct model: mobile must keep safety and
  source switching reachable while advancing the first concrete timeline lane
  into the first viewport, so users immediately see what can be manipulated.
- `ui-ux-pro-max` invocation for this round: reread `SKILL.md`,
  `quick-reference.md` and `pro-rules.md`; ran design-system query
  `desktop companion waveform device control one page direct manipulation
  operational workbench` with `--variance 8 --motion 6 --density 8`; ran UX
  query `mobile first viewport timeline direct manipulation contextual status`;
  ran Vue stack query `semantic controls responsive performance stateful
  buttons timeline`.
- Selected rules: mobile-first content priority, no horizontal scroll, 44px
  phone actions, semantic buttons/switches, visible focus, contextual status,
  no hidden primary interaction, no raw engineering form as the main workflow,
  and stateful button feedback that does not block input.
- Rejected rules/patterns: the generated minimal landing-page recommendation,
  kinetic-brutalist skinning, infinite marquees, parallax, hover-only focus
  cards, full Aceternity React/Tailwind/Motion imports, and any mobile
  compression that hides capability or turns the surface into an expert drawer.
- Aceternity evidence refreshed this round: live registry list still exposes
  276 items; current searches/viewed candidates covered timeline/progress,
  bento grid, file upload/material intake, stateful button, draggable card,
  tabs/active capsules, focus cards and background lines. Adopted principles:
  task-bearing timeline first, compact bento density, material shelf, stateful
  preview action, selected-track focus and restrained ambience. Rejected
  decorative background loops, hover-only blur focus, physics dragging without
  keyboard fallback, private framework code and marketing hero displacement.

### Planned Falsification Tests

- Browser verifier must fail if, at `320px` or `375px`, the timeline or first
  timeline lane does not intersect the visible native content area above the
  mobile STOP bar from scroll top.
- Existing responsive truth checks must still pass for all measured labels,
  buttons, status values, source tabs, device chips and editor controls at
  `320/375/768/1024/1440/1920`, continuous resize and 125% zoom.
- Static contracts must continue proving the authoritative task order:
  transport/status, material pool, timeline before device cards, selected-track
  editor before global rhythm deck, preview before compatibility, and no return
  of the rejected matrix/control-center language.

### Completed In This Round

- `implemented`: tightened the phone-width workspace composition so the
  task-bearing hero becomes a compact current-track command strip, material
  source tabs stay reachable as a one-line shelf, and the visual timeline moves
  high enough to enter the `320px`/`375px` first viewport without hiding the
  global STOP or safety projection.
- `implemented`: reduced only visual overhead at `max-width:480px`; the
  underlying device instances, independent A/B or typed tracks, selected-track
  editor, loop/countdown controls, device shelf, compatibility review and
  output-free preview remain in the same authoritative workbench.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests.
- `mock-tested`: `npm run build` passed.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed
  `320/375/768/1024/1440/1920`, light/dark themes, sources
  `library/dglab/ycy`, continuous `320..1920` resize, 125% zoom, keyboard
  source order, plan-only compilation, JSON file intake, CUNZHI fail-closed
  mutation control and candidate-generation blocked state. The verifier now
  asserts that the default `波形库` source exposes both the timeline and first
  timeline lane in the `320px` and `375px` first viewport.

### After Action Review

First-time user: improved because the phone first viewport now shows real
waveform lanes instead of stopping at the `设备联动` header. Daily operator:
improved because the start/stop action, current material, current track and
timeline are visible together on phones. Designer: improved, but still not
final acceptance; the mobile result is a functional compression, not the
complete eye-opening direct-manipulation editor the user ultimately wants.
Maintainer/future integrator: unchanged safety boundary; the change is CSS plus
browser verification only.

Remaining `blocked`: direct waveform/clip drag and resize, undo/history,
combined material/file intake as manipulable clips, stale-preview recovery,
sensor-threshold capture, richer device-generation management, packaged/native
visual matrix, low-resource proof, real-user acceptance, independent main
client binding and any physical output/readback.

Quality dimensions: functionality `unchanged` with no capability removed;
safety `unchanged`; evidence integrity `improved` through a new first-viewport
browser assertion; installation `unchanged`; compatibility `improved` for
responsive web widths and zoom only; UX `improved but blocked`; performance
`unchanged`; maintainability `improved` through focused regression checks;
observability `improved` through refreshed screenshots; security `unchanged`.

## 2026-08-10 Waveform Workbench Intuition Repair Round

Base commit and rollback point: `1c9ed04` (`checkpoint: preserve inherited
waveform workbench draft`). The working tree already contains uncommitted
waveform workspace edits inherited from the previous round. Those edits are
explicitly not accepted: the user reports the UI is getting worse and less
intuitive, and the current screenshot review confirms an information-
architecture regression rather than a mere taste mismatch. Untracked `tmp/`
remains excluded. Hardware output remains unauthorized; this round is limited
to Vue/CSS/static contracts, browser verification and durable documentation.

### Before Action

- Current visual evidence captured from the exact built worktree:
  `output/playwright/waveform-workspace-review/desktop-top.png`,
  `desktop-mid.png`, `mobile-top.png` and `mobile-mid.png`. The desktop first
  viewport still spends too much space on page heading, material filters and a
  large hero before the user can manipulate tracks. The mid-scroll screenshot
  shows a large numeric device-generation table with wasted right-side space
  and the rhythm controls detached below it. The 320px screenshot pushes the
  real device/channel work below the first screen and fractures the status
  projection into small blocks.
- False product assumption being removed: showing the schema as device cards,
  track chips, generation rows and a sticky editor is sufficient. Correct
  model: a user should see material, concrete devices, each device's A/B or
  typed tracks, the selected track editor, loop/countdown, preview/STOP and
  blockers as one natural operational surface. Device add/remove is a nearby
  shelf, not a full engineering form that steals the page.
- `ui-ux-pro-max` invocation for this round: reread `SKILL.md`,
  `quick-reference.md` and `pro-rules.md`; ran design-system query
  `desktop companion waveform multi device control workspace direct
  manipulation` with `--variance 8 --motion 6 --density 7`; ran UX query
  `direct manipulation timeline controls progressive disclosure no horizontal
  scroll`; ran Vue stack query `Vue accessible dynamic forms semantic
  controls`.
- Selected rules: semantic Vue controls, visible labels, no hidden horizontal
  scroll, no hover-only primary interaction, reduced motion, 44px touch targets
  where phone-width actionable, direct manipulation, active state clarity,
  no raw numeric forms as the primary workflow, and one authoritative task
  path with contextual repair.
- Rejected rules/patterns: the generated marketing landing-page result,
  decorative parallax, component-gallery composition, hidden expert-only
  surfaces, source-shaped duplicate workspaces and default engineering-number
  tables.
- Aceternity reference evidence refreshed this round: `npm run
  design:aceternity:list` plus offsets `100` and `200` returned 276 registry
  items. Viewed `@aceternity/timeline`, `bento-grid`, `tabs`, `file-upload`,
  `stateful-button`, `draggable-card`, `floating-dock`, `focus-cards`,
  `background-lines` and `loader`. `empty-state-with-cards` is listed but view
  is token-gated, so it is used only as an empty-state family signal. Adopted
  principles: task-bearing timeline/progress, bento hierarchy, material drop
  zone/shelf, stateful preview button, direct selected-card focus, quick anchors
  without hover dependence, subtle line/noise ambience and immediate loading/
  blocked feedback. Rejected React/Tailwind/Motion imports, fixed component
  code, hover-only dock behavior, animated background loops that obscure work,
  and private token-gated component copying.
- Current focused baseline: inherited static contracts and build were used only
  as a starting point. The first fresh browser matrix failed at `1024px light
  library` because `电刺激 A / 电刺激 B` was clipped inside the compatibility
  slot summary, proving the current layout still hid information instead of
  accommodating it.

### Planned Falsification Tests

- Static contract must reject material intake before the workbench, old
  `节奏与倒计时` ordering, `设备轨道`/`预演状态` labels, old board/library order,
  raw per-channel row-matrix language, and a source panel that blocks the first
  screen.
- Browser verifier must prove the new workbench at `320/375/768/1024/1440/1920`
  in both themes, three sources, continuous resize and 125% zoom without text
  clipping, hidden horizontal scroll, intercepted buttons, mobile STOP overlap
  or inaccessible source/editor/preview controls.
- Visual review must specifically inspect that the device shelf no longer
  becomes a giant numeric table, selected track editing remains near the device
  cards, material selection is visible but not dominant, and preview/compat
  feedback is adjacent to execution rather than a separate summary island.

### Completed In This Round

- `implemented`: renamed the task focus from English/scene phrasing to Chinese
  user-task wording (`当前联动`, `波形工作台`) and changed the visible material
  buttons from source/product-shaped labels to one material-pool language:
  `波形库`, `导入文件`, `录制动作`.
- `implemented`: made visual timeline rows keyboard/click selectable, so the
  user can select a concrete device/channel track from the timeline itself and
  edit the same selected track editor without hunting through a separate device
  card list.
- `implemented`: changed the 1024 and sidecar compatibility slot summary to
  stop clipping explanatory details; changed 600px-and-below behavior so the
  current task title and status pills use honest vertical space instead of
  squeezed two-column `nowrap` truncation.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed for
  `320/375/768/1024/1440/1920`, light/dark, library/file/recording sources,
  continuous `320..1920` resize, 125% zoom, keyboard source order, file intake,
  virtual preview start/stop/final-zero, CUNZHI fail-closed behavior and
  candidate generation visibility. Screenshots are under
  `output/playwright/waveform-workspace/`.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests after contracts
  were updated to require direct timeline selection and the compact material
  source tabs.

### After Action Review

First-time user: improved on desktop because the page now reads as a single
waveform/device workbench, with timeline, device cards and selected editor in
one surface. Remaining risk: at 320px the global judgment strip plus bottom
STOP still leave the first viewport showing the task focus and material pool
but not the full timeline, so mobile first-viewport compression remains
`blocked`.

Daily operator: improved because timeline rows are actionable and the source
buttons no longer make Pulse/JSON look like a separate product. Remaining risk:
direct drag/resize of clips, undo/history, stale preview recovery and richer
sensor-threshold capture are still not implemented.

Designer: improved compared with the rejected source-shaped draft, but not
accepted as award-level UI. The surface still needs a bolder, less card-like
mobile composition and stronger visual hierarchy around the active playhead.

Maintainer/future integrator: unchanged safety boundary. No physical output,
transport, token or real device path was added; all evidence stays
output-free. Hardware acceptance remains `blocked`.

Quality dimensions: functionality `improved` by direct timeline selection and
material-pool wording; safety `unchanged` and still fail-closed; evidence
integrity `improved` through browser matrix and screenshots; installation
`unknown` because no fresh install/package was run; compatibility `improved`
for responsive web widths but packaged/native matrix remains `blocked`; UX
`improved` but not user-accepted; performance `unchanged`; maintainability
`improved` through contract tests; observability `unchanged`; security
`unchanged` with no new secret surfaces.

## 2026-08-10 Inherited Waveform Workbench Draft Checkpoint

Base commit and rollback point: `de49b2c` (`checkpoint: correct waveform
workspace readability`). The working tree inherited an uncommitted waveform UI
draft after the user rejected the direction as less intuitive. This checkpoint
exists only to preserve the current state before a new information-architecture
repair round; it is not accepted visual evidence and not a release claim.
Untracked `tmp/` remains excluded.

### Before New Action

- Current user-visible problem: the waveform/device workspace still feels like
  an engineered form stack. Although it uses device cards and track chips, it
  presents the flow in the wrong mental order, keeps raw engineering language
  too visible, duplicates preview/compatibility result areas and makes device
  generation/count controls feel detached from the track surface.
- False assumption to remove: adding cards, chips or a functional hero is
  enough to create intuitive control. Correct model: the primary surface must
  follow the user job in one pass: material, concrete devices, per-device/per-
  channel tracks, timing/loop/countdown, visible blockers/repair and output-free
  preview.
- Current-round evidence loaded before this checkpoint:
  `evidence-led-delivery/SKILL.md`, `/Users/apple/.agent/DEVELOPMENT.md`,
  `ui-ux-pro-max/SKILL.md`, `quick-reference.md`, `pro-rules.md`, project
  `AGENTS.md`, product roadmap, complete requirements charter, verification
  matrix, migration plan, Tavern README, managed ledger and Aceternity guide.
- `ui-ux-pro-max` evidence: design-system query
  `desktop device waveform workbench direct manipulation one page operational
  console`; UX queries `direct manipulation waveform tracks timeline device
  channel controls no raw forms` and `desktop dashboard one page operational
  workspace visual hierarchy sticky command bar`. Selected rules include
  visible labels, no hidden horizontal scroll, semantic controls, active state,
  bulk/direct editing instead of repeated row actions, sticky command awareness,
  consistent type hierarchy and responsive text-fit measurement. Rejected the
  generated marketing/single-column pattern and any raw numeric primary
  workflow.
- Aceternity evidence refreshed in this round: live registry list shows 276
  items across offsets `0`, `100` and `200`; viewed representative
  `timeline`, `bento-grid`, `stateful-button`, `file-upload`, `focus-cards`,
  `draggable-card` and `background-lines`. Adopted transferable ideas only:
  task-bearing timeline/progress, bento hierarchy, stateful action feedback,
  visible file/material intake affordance, selected-card focus, explicit drag/
  resize affordances and restrained background line/noise ambience. Rejected
  React/Tailwind/Motion imports, hover-only discovery, marketing hero blocks
  and decorative movement that does not clarify the task.

### Current Evidence

- `blocked`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` currently passes 47 of 48 tests
  and fails `waveform arrangement follows one task path instead of disconnected
  control islands` because the static assertion still expects the older
  preview-button state expression. This must be repaired together with the
  next UI structure.
- `implemented`: inherited code has already removed the duplicated Workspace
  global status rail, renamed several `设备槽` user strings to `设备实例`, moved
  material intake before the scene project panel and moved device generation/
  linked controls into `设备联动`. Those changes are insufficient by themselves
  because the visible result still does not satisfy the user's intuitive
  one-page control requirement.

### Next Repair Hypothesis

Move the surface from "header -> timing deck -> device controls -> timeline ->
preview -> advanced/result" to a more natural operational flow: current-scene
focus, material intake, concrete device stage with inline add/remove, selected
track editor, visual timeline/preview and one compact compatibility/translation
feedback strip. Keep complete capability reachable at the point of action, but
replace default raw engineering forms with labeled translations, presets,
ranges and contextual evidence.

## 2026-08-10 Waveform Intuition Regression Correction

Base commit and rollback point: `8a60f29` (`feat: redesign waveform device
board`). This round responds to the user's explicit rejection that the visible
waveform workspace was becoming less intuitive. The change remains limited to
Vue/CSS/layout contracts and documentation. It does not touch physical output,
device runtime, scheduler dispatch, BLE, MQTT, WebSocket, pairing, firmware,
credentials or hardware readback. Untracked `tmp/` remains excluded.

### Before Action

- User-visible defect: the previous correction still read as a generated card
  stack rather than a natural one-page control surface. The failure was not
  merely subjective: the browser verifier reproduced concrete clipping in the
  contextual status row and command bar, and desktop device cards still made
  A/B channels feel like separate table rows.
- Root false assumptions corrected: a status row can be compressed by width
  alone; a device/channel workbench becomes clearer if every channel is listed
  vertically; and a green build is evidence for visual quality. Correct model:
  status uses semantic two-line state plus repair, concrete device cards expose
  channel chips as an in-device panel, explanatory text can wrap, and visual
  acceptance remains blocked until real-user review.
- Current-round evidence loaded: `evidence-led-delivery/SKILL.md`,
  `/Users/apple/.agent/DEVELOPMENT.md`, `ui-ux-pro-max/SKILL.md`,
  `quick-reference.md`, `pro-rules.md`, project `AGENTS.md`, product roadmap,
  complete requirements charter, migration plan, Tavern README, managed ledger,
  quality ledger and verification matrix.
- `ui-ux-pro-max` evidence: design-system query
  `desktop companion waveform device control one page direct manipulation
  operational workbench` with `--variance 8 --motion 5 --density 8`; UX query
  `one page device control timeline direct manipulation accessibility no
  horizontal scroll contextual repair`; UX query `forms feedback progressive
  disclosure error recovery visible labels touch target`; Vue stack query
  `semantic controls responsive performance stateful buttons timeline direct
  manipulation`.
- Selected rules: no horizontal scroll, semantic Vue controls, visible labels,
  error/repair near the problem, 44px touch targets, direct manipulation,
  active state, responsive text-fit measurement and reduced-motion support.
  Rejected the generated single-column marketing recommendation, kinetic
  brutalism as a product skin, forced parallax/marquee effects, raw numeric
  forms as the primary surface and any component-gallery import.
- Aceternity evidence: `npm run design:aceternity:list -- --limit 80` returned
  the live 276-item registry page. Previously inspected relevant families
  remain the reference set: timeline/progress, bento/layout, tabs, floating
  dock, file upload, focus cards, stateful buttons, background lines and
  draggable cards. Adopted only transferable principles; no React/Tailwind/
  Motion component code was imported.

### During Action And Evidence

- `implemented`: `waveform-workspace__context` now uses a stable two-line
  state plus right-side repair layout at all widths instead of squeezing label,
  value and repair into one row. The `max-width:1100px` contract keeps small
  desktop and tablet widths readable.
- `implemented`: `scene-project__track-chips` now auto-fits channel chips inside
  each concrete device card, so DG-Lab/YCY A/B tracks scan as a device panel
  rather than one row per channel. Explanatory chip summaries may wrap, while
  action labels and status values stay measurable.
- `implemented`: the command bar stacks below `1100px`, preventing the 840px
  continuous-resize failure where `跟随时间线` was clipped. The command subtitle
  no longer uses hard ellipsis for body copy.
- `mock-tested`: verifier failures were intentionally preserved until fixed:
  `320px light library` first exposed 5px-wide status values and invisible
  `模型待配置`; later runs exposed the same model-state squeeze at `768`,
  `1024` and `1440`; continuous resize then exposed `840px` command-bar
  clipping. These failures falsified the old responsive assumptions.
- `mock-tested`: after the corrections, `node --test
  tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests, `npm run
  build` passed, and `npm run verify:waveform-workspace:browser` passed widths
  `320/375/768/1024/1440/1920`, light/dark themes, sources
  `library/dglab/ycy`, continuous resize `320..1920` by `40`, 125% zoom,
  keyboard order, plan-only compilation, JSON file intake, CUNZHI fail-closed
  mutation control and candidate-generation blocked state.
- Visual spot-check: `1440-light-library.png` now shows DG-Lab and YCY A/B
  channels side-by-side inside their devices, and `320-light-library.png` /
  `320-light-library-editor.png` show readable status, material intake, current
  operation, preview and the first device card without clipping. This is still
  a correction pass, not final product acceptance.

### After Action

- Completed evidence level: `mock-tested` for focused responsive/layout
  correction only.
- Still `blocked`: final UI acceptance, real-user approval, native/Electron
  matrix, packaged/fresh install, low-resource proof, a truly combined
  material/file intake, direct timeline manipulation, undo/history,
  virtual readback/drift/recovery, richer device generation management,
  sensor-threshold capture, independent main-client binding and physical
  hardware readback.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged | No capability removed; only visible layout/contract changed |
| Safety | unchanged | Output path untouched; preview remains output-free |
| Evidence integrity | improved | Multiple red browser failures caught the real responsive defects before the final pass |
| Installation | unchanged | No installer/package evidence claimed |
| Compatibility | unchanged | Vue/CSS only; no React/Tailwind/Motion runtime import |
| UX | improved but blocked | Status and channel layout are more readable; final intuitive workflow still needs user acceptance |
| Performance | unchanged | No new dependency or heavy animation |
| Maintainability | improved | Static contracts now guard channel auto-fit and 1100px status/command breakpoints |
| Observability | improved | Browser matrix screenshots refreshed under `output/playwright/waveform-workspace/` |
| Security | unchanged | No secret, auth, transport or credential surface touched |

## 2026-08-10 Waveform Functional Hero Browser Fit Follow-up

Base commit and rollback point: `8a60f29` (`feat: redesign waveform device
board`). This round continues the inherited waveform/workspace UI slice on
branch `GDDZ`. It changes only Vue/CSS/browser verification and documentation;
it does not touch device runtime, scheduler dispatch, BLE, MQTT, WebSocket,
pairing, provisioning, firmware, credentials or any physical-output path.
Untracked `tmp/` remains excluded.

### Before Action

- Latest-commit risk: the current workbench had a stronger same-surface
  `设备联动` shape, but visual evidence was incomplete and the hero/status
  density could still hide text. A previous assistant update also used the
  phrase "horizontal sliding" even though the actual option group was a visible
  wrapping grid; that wording risked normalizing hidden controls the user
  explicitly rejects.
- False assumption corrected: a task-bearing hero may be useful, but it cannot
  squeeze status into unreadable micro-cards or rely on invisible scrolling.
  A beginner control surface must preserve capability through readable status,
  visible wrapping options, direct track chips, live device translation and
  output-free preview, not through clipped labels or hidden gestures.
- Required context reread this round: `evidence-led-delivery/SKILL.md`,
  `/Users/apple/.agent/DEVELOPMENT.md`, `ui-ux-pro-max/SKILL.md`,
  `quick-reference.md`, `pro-rules.md`, project `AGENTS.md`, product roadmap,
  complete requirements charter, long-term action plan, migration plan,
  Tavern README, managed ledger, quality ledger, verification matrix and
  Aceternity guide.
- `ui-ux-pro-max` evidence: design-system search
  `desktop companion waveform multi device scene timeline direct manipulation
  polished one page` with `--variance 9 --motion 7 --density 8`; UX search
  `one page device control timeline direct manipulation accessibility z-index
  loading responsive`; Vue stack search `vue semantic controls responsive
  performance stateful buttons timeline`.
- Selected rules: direct manipulation, active state, bulk edit over repeated
  row actions, z-index discipline, loading/stateful feedback, no horizontal
  overflow, visible focus, semantic Vue buttons/inputs and responsive text-fit
  measurement. Rejected the generated landing-page pattern, default pink/dark
  palette, decorative parallax, invisible horizontal scrolling and any solution
  that clips task status or hides required controls.
- Aceternity evidence: `npm run design:aceternity:list -- --limit 80` again
  returned the live 276-item registry page. Previously inspected relevant
  families remain the reference set: timeline/progress, bento/layout density,
  tabs/active capsules, floating dock/anchors, file/material intake, focus
  cards, stateful buttons, background lines and draggable/resizable cards.

### Adoption And Rejection

| Reference family | Adopted into Vue/CSS | Rejected |
| --- | --- | --- |
| Functional hero/focus region | Current material, selected track, device slots, blockers, countdown and preview action live in one task-bearing hero | Marketing-only hero, slogan-first layout and squeezed four-column status chips |
| Bento/focus cards | Hero status and track cards use hierarchy and active focus rather than identical card piles | Component-gallery decoration and unrelated glass depths |
| Tabs/dock/file intake | Material source buttons are visible same-surface intake shortcuts | Hidden horizontal scrolling, source-shaped duplicate workspaces and React/Tailwind imports |
| Timeline/progress/stateful buttons | Existing output-free virtual preview remains visible with start/stop, playhead, final-zero status and loading state | Any physical dispatch, hover-only discovery or animation that blocks STOP/status |

### During Action And Evidence

- `implemented`: renamed misleading `scene-project__segments--scroll` to
  `scene-project__segments--wrap` so the code and product language describe
  visible wrapping options, not invisible sliding.
- `implemented`: changed the hero status panel from cramped four-column status
  chips to readable `2x2` status blocks and increased the hero panel minimum
  width so `跟随时间线` is not clipped at desktop widths.
- `mock-tested`: first browser run failed at `1024px light library` with
  `跟随时间线: clipped 70/51`; after the first fix, a second run failed at
  `1440px light library` with `跟随时间线: clipped 70/48`. The failures correctly
  falsified the density assumption before acceptance.
- `mock-tested`: after the final CSS change, `npm run build`,
  `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` and
  `npm run verify:waveform-workspace:browser` all passed. The browser verifier
  covered widths `320/375/768/1024/1440/1920`, light/dark themes, sources
  `library/dglab/ycy`, continuous resize `320..1920` step `40`, 125% zoom,
  keyboard order, plan-only compilation, JSON file intake, CUNZHI fail-closed
  mutation control and candidate-generation blocked state. Screenshots were
  refreshed under `output/playwright/waveform-workspace/`.
- `implemented`: visual spot-check of `1440-light-library.png`,
  `320-light-library.png` and `320-light-library-bottom.png` found no hidden
  horizontal option scrolling, but did reveal residual product issues: the
  right-side current-session/status rail still steals horizontal room from the
  main workbench on desktop, and the mobile first viewport still leaves too much
  of the hero action/status below the fixed STOP area.

### After Action

- Completed evidence level: `mock-tested` for the focused visible waveform
  workbench fit and interaction verifier only.
- Still `blocked`: final UI acceptance, real-user approval, native/Electron
  matrix, packaged/fresh install, low-resource proof, direct timeline editing,
  combined material/file intake without source-shaped duplication, undo/history,
  virtual readback/drift/recovery, right-rail responsibility redesign, mobile
  first-viewport compression, independent main-client binding and physical
  hardware readback.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Functional hero, same-surface material shortcuts and preview controls are present |
| Safety | unchanged | Output path untouched; preview remains output-free and plan-only |
| Evidence integrity | improved | Two failing browser runs caught real clipping before the final pass |
| Installation | unchanged | No package or installer evidence claimed |
| Compatibility | unchanged | Vue/Electron stack unchanged; no React/Motion/Tailwind runtime import |
| UX | improved but blocked | Text-fit and no-hidden-scroll issue fixed; right rail and mobile compression remain |
| Performance | unchanged | No new runtime dependency; build size essentially unchanged |
| Maintainability | improved | Class name now reflects visible wrapping behavior |
| Observability | improved | Browser matrix and screenshot paths record current visible state |
| Security | unchanged | No secrets, auth, transport or credential files touched |

## 2026-08-10 User Correction Documentation Hardening

Base commit and rollback point: `8a60f29` (`feat: redesign waveform device
board`). The user pointed out that the latest component-library/UI-depth
requirements still had not been written clearly enough into durable project
documents, and then corrected an over-broad rejection of hero-style composition.
This round is documentation/rules/provenance only. It touches no device
runtime, scheduler, BLE, MQTT, WebSocket, pairing, provisioning, firmware,
secret-bearing file or physical-output path. Inherited dirty UI/code work and
untracked `tmp/` remain outside this documentation hardening.

### Evidence Before Edit

- `node /Users/apple/.agent/verify-entrypoints.js` passed.
- Reread `evidence-led-delivery/SKILL.md`, `/Users/apple/.agent/DEVELOPMENT.md`,
  `ui-ux-pro-max/SKILL.md`, `quick-reference.md`, `pro-rules.md`, project
  `AGENTS.md`, the complete requirements charter, managed ledger, Aceternity
  guide and verification matrix.
- Ran `ui-ux-pro-max` search for `desktop device waveform control one page direct
  manipulation` and a high-variance design-system search for `tool dashboard
  waveform timeline device channels polished`. Selected: direct manipulation,
  active state, bulk edits, bento hierarchy, state feedback, focus/keyboard
  support, responsive verification and the possibility of a strong focus/hero
  region when it carries actual task state.
- Rejected: marketing-only hero blocks that displace task ownership, decorative
  motion that does not improve the task, raw engineering-number primary
  workflows, hidden expert-only controls and conservative component sampling.
- `npm run design:aceternity:list` returned 276 items in the live registry,
  proving that a breadth-first component-library pass is available for later
  UI implementation. This round does not claim visual acceptance.

### Result

- `implemented`: strengthened `AGENTS.md`, `docs/design/aceternity-labs-
  integration.md`, `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/plan/2026-08-08-gddz-long-term-action-plan.md`,
  `docs/plan/managed-delivery-ledger.md`, `docs/test/current-verification-
  matrix.md`, this ledger and desktop/global rules with an explicit 2026-08-10
  correction.
- `blocked`: current visible UI still needs a materially improved one-page
  waveform/device control surface, combined material/file intake, direct
  timeline/track manipulation, per-device/per-channel control without
  capability loss, visible parameter translation, browser/Electron matrix and
  real-user acceptance.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged | Documentation-only hardening |
| Safety | unchanged | No runtime or output path touched |
| Evidence integrity | improved | The user correction is now traceable in rules, plans, ledger and matrix |
| Installation | unchanged | No package or installer change |
| Compatibility | unchanged | No runtime dependency change |
| UX | improved but blocked | Acceptance gates are clearer; visible product acceptance still missing |
| Performance | unchanged | No rendering/runtime change |
| Maintainability | improved | Future rounds have fewer excuses to forget the requirement |
| Observability | improved | Later UI rounds must record adoption/rejection and visual evidence |
| Security | unchanged | No secrets or authorization state touched |

## 2026-08-10 UI Requirement Persistence Follow-up

Base commit and rollback point: `8a60f29` (`feat: redesign waveform device
board`). This round is a documentation, rules and evidence-provenance update
after the user correctly pointed out that the latest component-library and
UI-depth requirements were not hard enough in durable files. No product runtime,
device scheduler, BLE, MQTT, WebSocket, pairing, provisioning, firmware,
physical output path or secret-bearing file is touched. The inherited worktree
already contains active waveform UI/code/test changes and untracked `tmp/`,
which remain outside this documentation-only edit.

### Before Action

- Latest-commit risk: the current visible waveform workbench has improved from
  the rejected table/matrix, but the persisted rules could still be read as
  "Aceternity is optional polish." That would allow future UI rounds to keep
  conservative layouts, raw professional number boxes, too-few simplified gears
  and hidden official capability while claiming the component library was
  considered.
- Root false assumption: using a design component library means picking one
  pretty component. Correct assumption: use `ui-ux-pro-max` to choose product
  constraints, then mine the component library broadly for transferable
  interaction principles, reject incompatible code/dependencies, and prove the
  result in the current Vue/Electron surface.
- Skill/reference evidence: reread `evidence-led-delivery/SKILL.md`,
  `/Users/apple/.agent/DEVELOPMENT.md`,
  `evidence-led-delivery/references/operating-principles.md`,
  `ui-ux-pro-max/SKILL.md`, `ui-ux-pro-max/references/quick-reference.md`,
  `ui-ux-pro-max/references/pro-rules.md`, repository `AGENTS.md`, roadmap,
  complete requirements charter, managed ledger, verification matrix, the
  Aceternity guide, `/Users/apple/.codex/AGENTS.md`, `/Users/apple/AGENTS.md`
  and `/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md`.
- `ui-ux-pro-max` searches run this round:
  `desktop companion waveform device control one page natural direct manipulation`
  with `--design-system --variance 9 --motion 7 --density 8`, UX search
  `one page device control timeline direct manipulation accessibility z-index loading`,
  and Vue stack search `vue semantic controls responsive performance stateful
  buttons timeline`.
- Component-library evidence: `npm run design:aceternity:list` returned 276
  items; offsets `100` and `200` displayed the remaining registry pages. Viewed
  `@aceternity/timeline`, `bento-grid`, `tabs`, `floating-dock`, `file-upload`,
  `focus-cards`, `stateful-button`, `background-lines` and `draggable-card`.
  Direct `npm run design:aceternity:search -- timeline` failed because `shadcn
  search` needs `-q`; `npx shadcn search --help` confirmed the correct syntax.
- Selected rules: one-page task ownership, semantic Vue controls, active state,
  z-index discipline, loading/stateful buttons, material/file intake,
  timeline/progress visibility, bento density used for hierarchy rather than
  card spam, focus-card emphasis without hover-only dependence, dock-like
  same-page anchors, direct manipulation with keyboard alternatives, subtle
  background/noise/line ambience that does not block controls.
- Rejected rules: direct React/Next/Tailwind/Radix/Motion imports; marketing
  hero/parallax/terminal blocks; hover-only discovery; precision-only drag;
  decorative effects that cover STOP/status; raw engineering-number workflows;
  duplicate control centers, brand pages, plugin HUDs or component galleries.
- Planned falsification: future UI implementation must fail acceptance if it
  lacks a component-family adoption/rejection table, hides official capability
  in an expert drawer, removes per-device/per-channel editing, uses raw numeric
  boxes as the main surface, or cannot prove text/control fit and task flow in
  the current browser/Electron matrix.

### Result

- `implemented`: strengthened project `AGENTS.md`, Aceternity design guide,
  complete requirements charter, long-term action plan, managed-delivery
  ledger, verification matrix, this quality ledger, global agent standards and
  the desktop universal rule document so the latest user requirements persist
  beyond conversation memory.
- `blocked`: this is not visible UI acceptance. The waveform workspace still
  needs the actual one-page natural control surface, combined material/file
  intake, direct timeline editing, richer device instance/generation
  management, per-channel assignment, undo/history, mobile compression,
  packaged/native/low-end/real-user evidence and hardware authorization before
  any stronger claim.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged | Documentation-only persistence; no product behavior changed |
| Safety | unchanged | No device runtime, scheduler or physical output path touched |
| Evidence integrity | improved | Missing requirement persistence is now recorded with skill, search and registry evidence |
| Installation | unchanged | No installer or package boundary changed |
| Compatibility | unchanged | No runtime API or dependency change |
| UX | improved but blocked | Future UI acceptance now rejects conservative/raw numeric/component-gallery outcomes; visible surface still unaccepted |
| Performance | unchanged | No code or rendering path changed |
| Maintainability | improved | Rules now reduce future drift across project, global and desktop documents |
| Observability | improved | Adoption/rejection and component-library breadth evidence are required in ledgers |
| Security | unchanged | No secrets or authorization files touched; token handling rules remain in force |

## 2026-08-10 Rule Synchronization Audit

Base commit and rollback point: `8a60f29` (`feat: redesign waveform device
board`). This is a documentation/provenance audit only: no product code, device
runtime, scheduler, BLE, MQTT, WebSocket, pairing, provisioning, firmware or
physical output path is touched. The inherited GDDZ worktree is already dirty
from the active waveform/workspace and rules round, and untracked `tmp/` remains
out of scope.

### Finding

- The project rules are not missing from `xiaonian-client`: `AGENTS.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`, the long-term
  action plan, managed delivery ledger, product roadmap and verification matrix
  already contain the user's clarified requirements for first-party source
  ownership, YCY/DG-Lab brand-level scope, global XiaoNian pet geometry,
  advanced-judgment placement, device/control/settings consolidation,
  waveform-workbench ownership, same-surface capability depth, semantic controls
  and component-library usage boundaries.
- The cross-project rules are also present: `/Users/apple/.agent/DEVELOPMENT.md`,
  `/Users/apple/.codex/AGENTS.md`, `/Users/apple/AGENTS.md` and
  `/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md` now state that UI
  simplicity must not reduce capability, raw engineering parameters must not be
  the default work surface, installed design skills/component libraries must be
  mined deeply as evidence inputs rather than dumped as decoration, source
  boundaries must distinguish user-authored first-party code from third-party
  references, and the agent must proactively inspect sibling defects instead of
  waiting for the user to provide one example at a time.
- The user-visible confusion has a separate cause: this Codex task's loaded
  environment still points at the old
  `/Users/apple/projects/st-iot-bridge/.claude/worktrees/cranky-tereshkova-c4490b`
  project context, and that worktree path is currently absent locally. That can
  make the task display stale `st-iot-bridge` project instructions even though
  the active implementation repository and durable GDDZ facts are under
  `/Users/apple/projects/xiaonian-client`.

### Evidence And Residual Risk

- `implemented`: `node /Users/apple/.agent/verify-entrypoints.js` passed before
  this audit.
- `implemented`: direct `rg`/`sed` inspection found the synchronized rules in
  the project `AGENTS.md`, project planning/verification ledgers, global
  `DEVELOPMENT.md`, both global `AGENTS.md` files and the desktop standalone
  universal rule document.
- `blocked`: this audit does not change the app's already-loaded task context.
  Future execution should explicitly set or confirm the working repository as
  `/Users/apple/projects/xiaonian-client` on branch `GDDZ` before relying on
  closest-project instructions. The old `st-iot-bridge` context remains a
  first-party historical source, not the implementation baseline.

## 2026-08-10 Aceternity Labs Design Tooling

Base commit and rollback point: `6609d11` (`feat: wire scene v2 virtual
preview`). Inherited dirty work remains in the waveform workspace, browser
verifier and related tests from the active device-track-matrix round; this
tooling slice must not overwrite that work. Untracked `tmp/` remains research/
cache and must not be committed. The local Codex config was backed up at
`/Users/apple/.codex/config.toml.bak-aceternity-20260810024220` before adding a
secret-free shadcn MCP entry. No device runtime, physical output, BLE, MQTT,
WebSocket, pairing, provisioning, firmware or scheduler dispatch is touched.

### Before Action

- Latest-commit audit: the project already requires `ui-ux-pro-max` and a
  product-coherence audit for UI work, but Aceternity Labs was only a user
  conversation reference. Without persistent rules, a later UI slice could
  either ignore the reference or wrongly import React/Tailwind components into
  the Vue/Electron client.
- Root false assumption to prevent: "installing a design component library" is
  not the same as making XiaoNian visually mature. For this repository,
  Aceternity is useful as a registry/MCP/reference source after product rules
  pick the real user task; direct component copying would add stack drift,
  bundle cost and another route for generated-looking UI.
- UI skill evidence: reread `evidence-led-delivery/SKILL.md`,
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md`,
  `references/pro-rules.md`, repository `AGENTS.md`, product roadmap,
  complete requirements charter, managed ledger and verification matrix. Ran
  `ui-ux-pro-max` searches for `desktop companion waveform timeline multi
  device intuitive tool layered motion`, `animation accessibility z-index
  loading progressive disclosure direct manipulation`, and Vue stack guidance
  for responsive forms/realtime keyed lists.
- External source evidence: checked Aceternity's official Labs/CLI pages on
  2026-08-10. The official path is shadcn registry/CLI plus an optional shadcn
  MCP server; the documented registry pattern is
  `https://ui.aceternity.com/registry/{name}.json`. The CLI help confirms a
  `codex` MCP client target.
- Selected rules: keep product IA before polish; use z-index scale and
  hit-target evidence to avoid overlays intercepting controls; prefer visible
  labels, reduced motion and direct manipulation with alternatives; adapt
  visual ideas into Vue/CSS; keep Aceternity as a candidate source recorded
  after `ui-ux-pro-max`.
- Rejected rules: no direct React, Next.js, Tailwind, Radix, Framer/Motion or
  shadcn-generated production component import; no decorative-only ambient
  effects; no hover-only editing; no effect that revives control centers,
  brand pages, plugin HUDs, backend terminals or duplicate waveform editors.
  Current `@aceternity/timeline` was viewed and depends on React plus `motion`,
  so this round explicitly treats the component as design reference only.
- One-step horizon: install the registry/CLI/MCP hooks and document the
  adoption boundary. Ten-step horizon: later waveform, pet and conversation
  UI rounds can inspect Aceternity candidates without changing stack or losing
  accessibility gates. Hundred-step horizon: if a future team deliberately
  changes stack, the current docs/tests force an explicit architecture decision
  rather than silent dependency creep.
- Counterfactual: adding shadcn as a dev CLI can still grow the dependency tree
  and encourage copying. Mitigation: keep it development-only, add static tests
  against React/Next/Framer/Motion production dependencies, and document candidate
  adaptation/rejection requirements.

### Planned Falsification

- A delivery test must fail if `components.json` loses the `@aceternity`
  registry, if the list/search/view npm scripts disappear, if the guide stops requiring
  `ui-ux-pro-max` first, or if React/Next/Framer/Motion are added as production
  dependencies for this tooling.
- A live CLI command must prove the registry is reachable in the current
  environment.
- `npm ls` must show shadcn as tooling and no installed React/Next/Framer/Motion
  runtime package.
- `git diff --check`, focused delivery tests and build must pass after the
  tooling/doc changes.

### During Action And Evidence

- `implemented`: added `components.json` with `@aceternity`, shadcn dev CLI
  scripts for list/search/view, `docs/design/aceternity-labs-integration.md`,
  project `AGENTS.md` rules, requirements-charter guidance, managed-ledger
  evidence and verification-matrix tracking.
- `implemented`: added a local Codex shadcn MCP entry
  `[mcp_servers.shadcn] command = "npx" args = ["shadcn@latest", "mcp"]`.
  This is outside the repository and requires a Codex restart before it can be
  observed as an MCP tool in a new task.
- `mock-tested`: `npm run design:aceternity:list -- --limit 5` returned 276
  Aceternity items and displayed the first five registry entries.
- `mock-tested`: `npm run design:aceternity:search -- -q "timeline" --limit
  3` returned Aceternity timeline candidates for the next waveform-workspace
  design review.
- `mock-tested`: `npm run design:aceternity:view -- @aceternity/timeline`
  returned a React component with a `motion` dependency, confirming why only
  the timeline interaction principle may be adapted into Vue/CSS.
- `blocked`: `shadcn docs @aceternity/timeline` is not a reliable Aceternity
  registry command in the current CLI/config shape, so the unverified docs
  script was removed instead of leaving a fake tool entry.
- `mock-tested`: `node --test tests/delivery/designTooling.test.js` passed 2
  tests, covering registry/scripts/guide and no forbidden production dependency.
- `mock-tested`: `npm run test:delivery` passed 17 tests, including the new
  Aceternity tooling guard.
- `mock-tested`: `npm run build` produced the Vite production bundle.
- `mock-tested`: `git diff --check` passed.
- `mock-tested`: `npm ls shadcn --depth=0` shows `shadcn@4.16.2`.
- `mock-tested`: `npm ls react react-dom next framer-motion motion --depth=0`
  returned an empty tree; npm exits with code 1 for the empty query, so the
  evidence is absence output rather than a green command exit.

### Quality Dimensions After Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Aceternity registry/CLI/MCP reference path is installed and documented |
| Safety | unchanged | No output path, device runtime or scheduler changed |
| Evidence integrity | improved | Static tests guard the tooling boundary and dependency intent |
| Installation | unchanged | Runtime installer/package behavior is not claimed |
| Compatibility | unchanged | Vue/Electron production stack remains unchanged; shadcn is dev tooling |
| UX | improved | Future UI rounds have a higher-quality inspiration source with explicit constraints |
| Performance | unchanged | No production UI dependency added; dev dependency tree grows only for tooling |
| Maintainability | improved | Project rules prevent silent Aceternity misuse or forgotten setup |
| Observability | unchanged | No runtime telemetry changed |
| Security | unchanged | No secrets added; local config backup remains outside repo |

Residual risks: the shadcn MCP server cannot be observed in this already-running
Codex task until restart; Aceternity components remain React/Tailwind-first and
must be translated deliberately; this slice does not fix the existing waveform
browser click-interception blocker or prove any visual acceptance.

## 2026-08-10 Device Track Interaction Rework

Base commit and rollback point: `6609d11` (`feat: wire scene v2 virtual
preview`). This round continues on top of the inherited uncommitted waveform
workspace matrix work and the verified Aceternity reference-tooling slice. No
physical output, BLE, MQTT, WebSocket, pairing, provisioning, firmware or
hardware acceptance is authorized.

### Before Action

- Latest user review rejects the visible matrix interaction as too fragmented:
  device identity, channel identity and waveform timing are repeated in a
  grid-like engineering form. The false product assumption is that "each device
  channel is individually editable" implies "every channel needs a full form
  visible at the same time."
- Keep the `xiaonian.scene-project.v2` data model because it correctly supports
  concrete device slots and per-channel tracks. Replace the presentation layer
  with a device-first board: one card per concrete device, compact selectable
  track chips inside the device, and one in-place editor for the selected track.
- UI skill evidence for this round: reread `evidence-led-delivery/SKILL.md`,
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md`, repository
  `AGENTS.md`, roadmap, requirements charter, verification matrix, migration
  plan and Tavern README. Ran `ui-ux-pro-max` searches for `desktop waveform
  timeline z-index click interception overlay hit target responsive` and `Vue
  realtime timeline controls keyed list form click target responsive`. Ran
  `npm run design:aceternity:search -- -q "timeline" --limit 5`; Aceternity is
  used only as timeline/spatial-continuity reference, not production code.
- Selected rules: group related controls by proximity and common region; keep
  one visible owner per device; use stable keyed Vue lists; visible labels and
  error/recovery near the selected track; no hover-only controls; all buttons
  must be center-clickable after scroll settling; maintain 44px hit targets on
  narrow widths.
- Rejected direction: adding more fields, another "advanced" foldout, a music
  app skin, or a second brand/control page. Rejected direct Aceternity import
  because its timeline candidates are React/Motion references.
- One-step horizon: refactor the matrix surface to device-first track chips
  while preserving the existing per-cell edit object and v2 draft semantics.
  Ten-step horizon: the same selected-track editor can later hold waveform
  drawing, undo/history and per-device binding without duplicating editors.
  Hundred-step horizon: future YCY generations and CUNZHI sensors can add typed
  tracks inside the same device card without collapsing into brand pages.
- Counterfactual: hiding fields behind selected chips could obscure channel
  independence. Mitigation: each chip must show material, loop/duration and
  active/blocked state, and tests must still prove YCY EMS B can independently
  change duration and loop without changing siblings.

### Planned Falsification

- Static layout contract must require a device-first board and reject the old
  all-cells-visible matrix fields.
- Browser verification must prove the selected YCY EMS B track editor edits only
  that channel, key action buttons are center-clickable, and no overlay catches
  the preview start/stop buttons.
- Focused model tests must keep the same per-channel edit semantics and reject
  physical identifiers.

### During Action And Evidence

- `implemented`: replaced the visible `设备轨道矩阵` table-like surface with
  `联动编队`: concrete device cards, selectable per-channel/typed-track chips
  and one in-place selected-track editor. The internal `matrixTrackEdits`
  object remains only as the v2 track-edit data seam.
- `implemented`: moved the board before the waveform timeline in the DOM so the
  user first arranges concrete devices and channels, then reads the timeline as
  visual feedback. This avoids CSS-only visual reordering and keeps keyboard/
  screen-reader order aligned with the visible task order.
- `implemented`: adapted Aceternity-style ideas as Vue/CSS only: bento-like
  device cards, focus-card selected state, a subtle non-intercepting light
  layer, track-chip status bars and a raised current-track editor. No React,
  Next, Tailwind, Radix, Framer or Motion production dependency was added.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests. The contract
  now requires `scene-project__board`, `scene-project__device-card`,
  `scene-project__track-chip` and `scene-project__track-editor`, and rejects
  visible `scene-project__matrix*` classes. The draft tests still prove a
  YCY EMS B edit changes only that concrete channel and keeps physical
  identifiers/tokens out.
- `mock-tested`: `npm run build` passed after the UI reorder and style repair.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed six widths
  (`320/375/768/1024/1440/1920`), light/dark, library/DG-Lab/YCY sources,
  continuous `320..1920` resize, 125% zoom, keyboard order, plan-only
  compilation, JSON file intake, CUNZHI fail-closed mutation control and
  candidate-generation blocking. The browser script now center-hit-tests the
  YCY EMS B chip plus virtual preview start/stop buttons so glare/focus layers
  cannot silently intercept clicks.
- `mock-tested`: `npm run test:delivery` passed 17 delivery/boundary tests,
  including Aceternity tooling guards; `git diff --check` passed; `npm audit
  --omit=dev --audit-level=low` returned `found 0 vulnerabilities`.
- `mock-tested`: screenshot inspection of
  `output/playwright/waveform-workspace/1440-light-library.png` and
  `1024-dark-library.png` shows the desktop workspace now presents the
  device-first board and selected-track editor in the primary working area.
- `blocked`: mobile first viewport still reaches the board only after the
  global status strip, source selector and quick timing controls. A later
  mobile-specific pass must compress or progressively disclose lower-priority
  setup state before this can be called an accepted one-page workflow.

### Quality Dimensions After Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Per-channel edits still alter only the selected concrete track while the visible UI is no longer a repeated form matrix |
| Safety | unchanged | No transport, scheduler, BLE/MQTT, physical binding or output dispatch changed |
| Evidence integrity | improved | Browser verification now checks center clickability for the previously fragile preview controls |
| Installation | unchanged | No installer or packaged activation evidence claimed |
| Compatibility | improved | Vue/Electron stack remains unchanged; visible matrix classes are rejected by static contract |
| UX | improved, still blocked for acceptance | Desktop now exposes a device-first board before the timeline; mobile first viewport and final user acceptance remain blocked |
| Performance | unchanged | Small device-card list uses CSS effects with pointer-events disabled; no runtime design dependency added |
| Maintainability | improved | The selected-track editor is one owner for future waveform drawing, undo/history and binding details |
| Observability | improved | Track chips show state, timing and countdown participation beside the selected editor |
| Security | unchanged | No tokens, physical IDs, transport endpoints or credentials added to template/tests |

Residual risks: the board is a better interaction slice, not final award-level
design. It still needs a combined material/file intake, richer direct timeline
editing, undo/history, mobile compression, Electron packaged visual evidence,
low-resource measurement and real-user acceptance.

## 2026-08-10 Device Link Precision Controls

Base commit and rollback point: `8a60f29` (`feat: redesign waveform device
board`). The worktree starts clean except untracked `tmp/` research/cache,
which is not part of this round. No physical output, BLE, MQTT, WebSocket,
pairing, provisioning, firmware or hardware acceptance is authorized.

### Before Action

- Latest user review identifies three defects in the freshly committed
  Workspace: `联动编队` is awkward terminology, the quick timing row exposes too
  few presets, and the beginner `强弱` simplification currently feels like a
  feature reduction compared with official/device capabilities.
- False product assumption: beginner-friendly controls can replace complete
  capability expression. Correct rule for this product is same-surface
  capability completeness: the core workspace must keep the official/first-party
  capability set reachable where the user acts, while controls express intent
  through feeling, rhythm, duration, loop, device/channel binding, timeline
  handles and live translation. The UI must not cut features for simplicity,
  dump raw protocol numbers as the default, or hide required controls in a
  second "expert" place.
- UI skill evidence: reread repository `AGENTS.md`, product roadmap,
  requirements charter, verification matrix, migration plan and Tavern README.
  Ran `ui-ux-pro-max` search for `desktop device control slider presets
  progressive disclosure exact value beginner advanced`; it returned zero
  results, so it is not used as evidence. Retried broader `forms feedback
  progressive disclosure touch target exact value` and selected touch target,
  touch spacing, input type, input affordance and inline feedback rules. Vue
  stack guidance selected `v-model.number`, semantic buttons/inputs and dynamic
  ARIA/state. Reran `ui-ux-pro-max` design-system search for `desktop creative
  control surface timeline track visual editor direct manipulation` with high
  variance/motion/density; selected bento/focus hierarchy, meaningful motion,
  touch targets, visible labels, no horizontal overflow and reduced-motion
  checks, while rejecting marketing hero structure and raw purple-on-dark style
  as product direction.
- Aceternity reference evidence: `shadcn search @aceternity` found timeline,
  card, background, button and hover candidates; inspected
  `@aceternity/timeline`, `@aceternity/focus-cards`, `@aceternity/glare-card`,
  `@aceternity/stateful-button` and `@aceternity/hover-border-gradient`.
  Selected principles are scroll/progress continuity, focus-card emphasis,
  non-intercepting light/glare boundaries, visible async/success button states
  and animated affordance on actionable boundaries. Rejected direct React,
  Tailwind, `motion`, console-logging glare behavior, hover-only focus and
  marketing/parallax blocks for this Vue/Electron workspace.
- Selected rules: rename to user-task language (`设备联动`), keep controls
  touch-sized, keep complete capability access at the point of action, use
  visible sliders/chips/timeline feedback rather than raw numeric forms, and
  make device-specific official units/ranges appear as live translation and
  calibration evidence instead of pretending a cross-brand percentage is the
  official device unit.
- Rejected directions: using only four coarse chips; reducing official
  functionality in the name of "simple"; exposing raw protocol numbers as the
  default surface; adding another collapsed "professional" page that users will
  not discover; direct Aceternity component import or new runtime dependencies.
- One-step horizon: rename the board and reshape quick controls into a fuller
  one-page control deck while preserving the v2 output-free draft and current
  safety boundary. Ten-step horizon: later per-device adapters can map the same
  intent controls to DG-Lab, YCY EMS and CUNZHI01 capability ranges without
  duplicating brand pages or forcing users to page-hop.
  Hundred-step horizon: richer generation-specific controls must come from
  official/first-party/hardware evidence and remain blocked when unsupported,
  not from UI labels.
- Counterfactual: adding more presets can still become "water more, add flour;
  flour more, add water" if the interaction remains indirect. Mitigation:
  every added control must either change the visible timeline/device state
  immediately, expose a missing official capability at its actual point of use,
  or be removed. More controls without stronger direct manipulation is not an
  improvement.

### Planned Falsification

- Static layout tests must require `设备联动`, richer user-intent controls and
  same-surface capability wording, and reject the visible `联动编队` label plus
  a return to "professional settings" as the default escape hatch.
- Browser verification must still pass all viewport/theme/zoom/clickability
  checks after the denser controls.
- Draft/model tests must still prove no physical identifiers, tokens or
  transport commands enter the scene project.

### During Action And Evidence

- `implemented`: updated the project `AGENTS.md`, complete requirements
  charter, product roadmap, long-term action plan, managed delivery ledger and
  verification matrix so same-surface capability completeness is the durable
  rule: simple UI must not cut functionality, required controls must not hide
  in an expert escape hatch, raw engineering parameters are device translation
  and calibration evidence rather than the default user task, and component
  libraries/design skills must be mined for principles instead of dumped into
  the interface.
- `implemented`: synchronized the same cross-project rule into
  `/Users/apple/.agent/DEVELOPMENT.md`, `/Users/apple/.codex/AGENTS.md`,
  `/Users/apple/AGENTS.md` and the desktop reference document
  `/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md`. These global files
  are process guidance and do not replace project-specific facts.
- `implemented`: renamed the visible board from `联动编队` to `设备联动`,
  replaced the old quick row with a same-surface hand-feel/timing deck, expanded
  strength/speed/loop/countdown presets without turning the surface into raw
  engineering forms, changed `专业设置` to `设备翻译与校准`, added live translation
  chips for frequency/period, clip loop and total countdown, compressed the
  mobile global judgment strip without removing STOP, and added mobile content
  bottom scroll padding.
- `implemented`: updated the browser verifier so center-click checks scroll
  inside the real `.native-shell__content` container, hidden-parent elements do
  not create false visual failures, and bottom STOP overlap is checked against
  the actually visible region after scroll-container clipping.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs
  tests/frontend/waveformProjectDraft.test.mjs` passed 48 tests, including the
  contract requiring `设备联动`, `手感时间盘`, `设备翻译与校准`, richer presets and
  rejection of the old visible `联动编队`/`专业设置` wording.
- `mock-tested`: `npm run build` produced the current production bundle.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  current production-browser matrix: 320/375/768/1024/1440/1920, light/dark,
  library/DG-Lab/YCY sources, continuous 320..1920 resize, 125% zoom, keyboard
  order, plan-only compilation, JSON file intake, CUNZHI fail-closed mutation
  control, candidate generation blocking, selected YCY EMS B center-click,
  virtual preview start/stop center-click and bottom STOP overlap clipping.
  The verifier generated screenshots for inspection, then the screenshot files
  were deleted before delivery-boundary scanning because repository delivery
  rules reject unregistered binary evidence under `output/`.
- `mock-tested`: the first `npm run test:delivery` failed only because the
  freshly generated PNG screenshots were `UNSCANNABLE_PATH` artifacts. After
  deleting those generated PNG files and empty directories, `npm run
  test:delivery` passed 17 tests.
- `mock-tested`: `git diff --check` passed, and `node
  /Users/apple/.agent/verify-entrypoints.js` still reports managed development
  entrypoints verified.
- `blocked`: this is still not user-accepted final UI, not packaged native
  visual evidence, not low-end performance evidence, not a full Electron matrix
  and not physical-device evidence.

### Quality Dimensions After Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Same-surface controls expose richer timing/feel choices without deleting the v2 draft or per-channel edit contract |
| Safety | unchanged | No physical output, scheduler, BLE, MQTT, WebSocket, pairing, provisioning or firmware path changed |
| Evidence integrity | improved | Browser verifier now checks real scroll-container clickability and bottom STOP clipping, and delivery artifact hygiene is recorded |
| Installation | unchanged | No fresh install or packaged artifact evidence claimed |
| Compatibility | improved | Vue/Electron stack stays unchanged; global/project rules now align on component-library usage boundaries |
| UX | improved but not accepted | `设备联动` wording, hand-feel/timing deck and device translation reduce raw engineering exposure while keeping capability reachable |
| Performance | unknown | Visual CSS grew modestly but no low-end measurement was run |
| Maintainability | improved | Global, project and desktop rules now share the same anti-feature-reduction UI principle |
| Observability | improved | Translation strip shows how user controls map to device/timing concepts |
| Security | unchanged | No secrets, tokens, physical identifiers or transport endpoints added |

Residual risks: screenshot artifacts are currently transient because delivery
boundary scanning rejects unregistered PNGs; later accepted visual milestones
need either a registered evidence location or a documented cleanup/provenance
flow. The current UI is a better direction, not final award-level acceptance.

## 2026-08-10 Device Instance Track Matrix

Superseded for visible UI by `2026-08-10 Device Track Interaction Rework`.
This entry records the intermediate model/contract step that proved concrete
device-instance channel edits. Its requested visible `设备轨道矩阵` surface was
later rejected by user review and must not be restored as product UI.

Base commit and rollback point: `6609d11` (`feat: wire scene v2 virtual
preview`). The worktree is clean except untracked `tmp/` research/cache, which
is not part of this round and must not be committed. No physical output, BLE,
MQTT, WebSocket, pairing, provisioning, firmware or hardware acceptance is
authorized.

### Before Action

- Latest-commit audit: the previous checkpoint correctly connected the
  output-free v2 virtual runner to the visible Workspace, but the editing model
  still has source-level and profile-level scaffolding. A/B electrical lanes
  are global toggles, YCY cup/enema/CUNZHI01 controls are type-level panels, and
  users still cannot look at `DG-Lab #1 A`, `YCY EMS #2 B`,
  `YCY cup #1 motor C` or `CUNZHI01 M` as independent editable cells.
- Root false assumption to remove: adding more device cards or protocol fields
  is not the same as natural multi-device orchestration. The user wants a
  concrete arrangement surface where each device instance and each proven
  channel owns its own clip timing, loop and blocked reason beside the timeline.
- UI skill evidence: reread `evidence-led-delivery/SKILL.md`,
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md`,
  `references/pro-rules.md`, repository `AGENTS.md`, product roadmap,
  requirements charter, managed ledger and verification matrix. Ran
  `ui-ux-pro-max` searches for `desktop device control natural music software
  workflow multi-track waveform`, `timeline editor device channel matrix
  progressive disclosure direct manipulation`, `progressive disclosure form
  labels error recovery`, `real time dashboard timeline chart controls`,
  `navigation hierarchy visible status current location` and Vue stack guidance
  for realtime keyed lists.
- Selected rules: visible labels for every editable field; error/recovery near
  the blocked cell; no color-only meaning; progressive disclosure for
  engineering fields; pause/stop and current value visible for realtime
  previews; one active workspace instead of nested navigation; stable keyed
  Vue lists for matrix rows; no horizontal scroll or clipped non-wrapping
  labels at the required viewports.
- Rejected rules: a generic music-app skin, dark/purple/neon styling, a new
  brand page, a new control center, hover-only track editing, and hiding the
  problem in another collapsed advanced panel. The first UI search returned no
  direct match for the exact matrix concept, so this slice uses the general
  accessibility, forms, chart and navigation rules instead of pretending a
  preset exists.
- One-step horizon: add a visible device-instance track matrix and make its
  per-cell enable, start, duration and loop settings alter the output-free v2
  scene draft. Ten-step horizon: per-cell material assignment, undo/history,
  stale-preview revisions, virtual readback/drift/reconnect recovery and
  independent-main-client binding can reuse the same cell identity. Hundred-step
  horizon: later device generations and platform surfaces add endpoints to the
  matrix without reintroducing brand pages or unsupported controls.
- Counterfactual: a matrix can become another dense engineering grid and make
  the UI feel worse. Mitigation: keep beginner labels first, default cells to
  current behavior, show blocked/candidate cells as explanatory state rather
  than disabled clutter, preserve advanced protocol detail below, and continue
  marking material-per-cell assignment and real execution as `blocked`.

### Planned Falsification

- Frontend draft tests must prove per-slot/per-channel edits change only that
  concrete scene track's start, duration and loop count while siblings retain
  defaults.
- UI contract tests must require a `设备轨道矩阵` surface with concrete DG-Lab,
  YCY EMS, YCY cup, YCY enema and CUNZHI01 cell labels, and must reject a return
  to only global A/B/profile controls.
- The v2 schema must still reject physical identifiers, unsupported command
  fields and CUNZHI01 frequency-sensitive output without explicit lossy preview.
- Browser verification must continue to pass 320/375/768/1024/1440/1920,
  light/dark, continuous resize, 125% zoom, keyboard order, virtual preview and
  blocked candidate-generation checks.

### Quality Dimensions Before Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | v2 preview is visible, but per-cell editing is not implemented |
| Safety | unchanged | This round is output-free only |
| Evidence integrity | improved | The current scaffolding gap is explicitly named before editing |
| Installation | unchanged | No installer behavior planned |
| Compatibility | unknown | Layout and browser verifier selectors may need updates |
| UX | degraded | Current controls still require users to infer per-device routing from global switches |
| Performance | unknown | Matrix row count is small now; future large lists need virtualization or paging |
| Maintainability | improved | Cell identity can become the stable seam for future material binding |
| Observability | unchanged | Preview state exists; per-cell observability not yet present |
| Security | unchanged | No secrets or transports planned |

## 2026-08-10 Workspace Natural Arrangement And Device Fleet UI

Base commit and rollback point: `1cac7d1` (`feat: add scene v2 virtual
runner`). The inherited worktree already contained uncommitted Workspace,
fleet UI, draft-model, runtime, test and ledger changes from the current
long-running design round; untracked `tmp/` research cache is not part of this
round and must not be committed. No physical
device, BLE, MQTT, WebSocket, pairing, provisioning, firmware or real output
operation is authorized.

### Before Action

- Latest-commit audit: the previous commit correctly added an output-free
  `xiaonian.scene-project.v2` virtual runner, but the visible Workspace still
  reads as a source-shaped composition: `波形库 / 导入文件 / 音频录制` remain peer
  selectors, device addition is mostly type toggles, and the UI does not yet
  let a user naturally express "one DG-Lab plus one or more YCY devices plus
  CUNZHI01 on one scene clock" before seeing engineering parameters.
- Root false assumption to remove: professional depth is not achieved by
  exposing every protocol field. The beginner workflow must first answer what
  material is used, which concrete device instances join, which channel/track
  owns it, how long it runs, how it loops, why it is blocked and how it stops.
- User correction absorbed this round: the intended analogy to music software
  is task rhythm and natural arrangement, not a music-app visual skin. The
  UI must feel like arranging tracks, clips and devices; it must not become
  another control center, gallery, protocol terminal or pile of generated
  cards.
- UI skill evidence: reread `evidence-led-delivery/SKILL.md`,
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md`,
  `references/pro-rules.md`, repository `AGENTS.md`, product roadmap,
  requirements charter, verification matrix, migration plan and SillyTavern
  README. Ran `ui-ux-pro-max` searches for `desktop companion waveform timeline
  multi device intuitive tool`, `timeline editor progressive disclosure status
  repair controls`, `navigation hierarchy progressive disclosure responsive
  status visible`, `tool productivity dashboard workspace hierarchy`,
  `progressive disclosure form labels helper text error recovery`,
  `navigation hierarchy visible status current location repair`,
  `real time dashboard chart timeline data controls` and
  `vue component accessibility responsive forms`.
- Selected rules: productivity tools need clear hierarchy plus functional
  colors; semantic `button/nav/main/label` controls; visible labels; visible
  status and submit feedback; progressive disclosure for engineering detail;
  no horizontal scroll; one-line stability for labels/status; focus states; and
  touch targets at small widths.
- Rejected rules: the design-system search suggested cinematic dark/pink
  neon and app-store landing patterns. Those are rejected for this round
  because they decorate rather than fix the product task hierarchy, and they
  risk increasing the "AI scaffold" feeling the user rejected.
- One-step horizon: make the Workspace visibly timeline-first, demote source
  buttons into one material pool, add a device-fleet strip with instance counts
  and generation choices, and show independent A/B electrical tracks before
  the compatibility check. Ten-step horizon: bind this visible fleet to the v2
  virtual runner, add undo/history/stale-preview revisions, then retire source-
  shaped replay islands. Hundred-step horizon: later device generations,
  sensors, mobile/native surfaces and official protocol changes can add
  profiles without recreating brand pages or exposing unsupported controls.
- Counterfactual: adding fleet controls before real binding could overpromise.
  Mitigation: keep this round output-free, label the compatibility check as
  type-level, keep multi-instance execution/readback as `blocked`, and preserve
  v2 runner as the next evidence-bearing seam.

### Planned Falsification

- Layout contracts must reject the old source-shaped priority and require a
  material-pool wording plus a timeline-first ordering.
- Frontend draft tests must prove simultaneous A/B electrical tracks can be
  generated without device identifiers and can still compile through the
  plan-only path.
- UI contracts must require DG-Lab, YCY EMS, CUNZHI01, YCY cup and YCY enema
  as a device fleet with instance counts or generation disclosure, rather than
  three independent brand toggles.
- A visible Workspace draft must compile to a valid `xiaonian.scene-project.v2`
  object accepted by the backend schema, with concrete device slots and
  per-slot/per-channel tracks. Candidate generations must stay visible but
  output-free, and CUNZHI01 must not receive frequency-sensitive output unless
  the explicit lossy envelope preview is enabled.
- The Workspace verifier must still pass width/theme/zoom/text-fit checks
  after labels change; any visual evidence remains `mock-tested`, not product
  acceptance or hardware readiness.

### Quality Dimensions Before Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | degraded | Visible UI cannot express multi-instance device fleets even though v2 schema/runner can |
| Safety | unchanged | No output path is touched; all planned work is preview/configuration only |
| Evidence integrity | improved | The source-shaped UI and v1 type-level compiler limitation are explicitly named |
| Installation | unchanged | No installer behavior planned |
| Compatibility | unknown | Browser verifier and scripts need selector/text updates |
| UX | degraded | User review rejects source tabs, naked engineering controls and missing device quantity/generation controls |
| Performance | unchanged | No heavy runtime planned; CSS/layout complexity may increase slightly |
| Maintainability | improved | A single fleet/timeline mental model should reduce future brand-page duplication |
| Observability | unchanged | No new backend telemetry planned |
| Security | unchanged | No secrets, endpoints or transport code planned |

### During Action And Evidence

- `implemented`: added a frontend `buildWorkspaceSceneProjectV2` draft
  builder plus summary helper. The visible Workspace now turns the selected
  material, device fleet, per-generation counts, A/B electrical lanes, YCY cup
  A/B/C actuator tracks, YCY enema pump tracks and CUNZHI01 vibration/envelope
  choices into a `xiaonian.scene-project.v2` object with logical device slots,
  slot-bound tracks, loop timing, total countdown, automatic sampling policy
  and no physical identifiers.
- `implemented`: added a restrained `同步预演草稿` strip near the timeline. It
  shows device-slot count, output-track count, total countdown, candidate
  generation count and per-slot track summaries before the device-fleet editor,
  preserving the natural "arrange tracks/devices" priority without imitating a
  music app skin.
- `implemented`: aligned the v2 backend profile catalog with the current
  visible/v1 compiler's DG-Lab V4 draft profile so the UI cannot generate a
  scene profile that the backend schema rejects. This is output-free contract
  alignment only, not official/hardware proof.
- `implemented`: discovered and fixed an adjacent unsafe mapping during tests:
  two A/B electrical tracks cannot both be collapsed into CUNZHI01's single
  envelope output. The lossy CUNZHI01 preview now takes one synthetic envelope
  track instead of duplicating an E target.
- `implemented`: updated the browser verifier to inspect the new sync strip and
  candidate-generation summary.
- `implemented`: wired the output-free v2 virtual runner into the real
  Workspace surface through strict backend preview routes, frontend API
  methods, runtime lease/timer ownership, a visible progress meter, playhead,
  stop action, remaining-time readout, final-virtual-zero status and virtual
  target summaries. This preview is deliberately not a scheduler, transport,
  BLE, MQTT, WebSocket, pairing, provisioning or firmware path.
- `implemented`: the workspace verifier now serves the current worktree build
  through an owned temporary backend by default, so visual evidence does not
  accidentally reuse a stale Vite or old local service.
- `mock-tested`: `node --test backend/tests/sceneProjectV2Schema.test.js
  backend/tests/sceneProjectV2Runner.test.js backend/tests/routes.test.js`
  passed 52 tests on 2026-08-10, including output-free preview routes,
  route-level stale lease rejection and no control-panel dispatch.
- `mock-tested`: `node --test tests/frontend/api-client.test.mjs
  tests/frontend/runtime.test.mjs tests/frontend/waveformProjectDraft.test.mjs
  tests/frontend/layout-contract.test.mjs` passed 83 tests on 2026-08-10,
  including relative preview APIs, runtime timer ownership, sibling replay
  blocking and stale-preview cleanup.
- `mock-tested`: `npm run build`, `npm run verify:waveform-workspace:browser`
  and `git diff --check` passed on 2026-08-10 after this visible Workspace
  preview round. The browser verifier covered 320/375/768/1024/1440/1920,
  light/dark, continuous resize from 320 to 1920, 125% zoom, keyboard order,
  library/DG-Lab/YCY source switching, JSON file intake, virtual preview start/
  stop/final-zero display, CUNZHI01 fail-closed with explicit lossy preview,
  and blocked candidate generation visibility.

### Hostile Review And Remaining Risks

- Hostile review so far: no BLE/MQTT/WebSocket/pairing/provisioning/firmware or
  scheduler path was added. The new v2 draft contains logical slot ids only and
  tests reject credential/physical identifier shapes. Candidate YCY cup/enema
  generations remain optional/diagnostic slots; they do not create output
  tracks.
- Final hostile diff review: changed frontend/backend production files contain
  no `OutputScheduler`, control-panel dispatch, BLE, MQTT, WebSocket, pairing,
  provisioning, firmware, credential, token or physical-device identity
  surface. The only new routes are the output-free
  `/api/scene-projects/v2/preview/*` routes, and route tests reject command
  fields, physical identifiers, remote endpoints and stale leases. A newly
  added-line-only hostile scan over changed production files returned no
  matches for those risk terms.
- Residual P0: the visible Workspace now starts, advances and stops the
  output-free v2 virtual runner, but it still lacks virtual readback/drift/
  reconnect recovery, stale revision checks and return-to-task repair.
- Residual P0: per-device/per-channel waveform assignment is structurally real
  in v2 but not yet a user-editable matrix. Current A/B controls still apply
  one material to selected electrical lanes across selected hosts; a future
  editor must let each concrete host/channel pick different clips/waveforms,
  loop time, clip duration and countdown behavior near that track.
- Residual P0: the UI still lacks the mature "arrangement surface" the user is
  asking for. Device generation/count controls are now visible, but they are
  profile counters rather than a natural track arranger where one DG-Lab host,
  one YCY cup/enema/EMS instance and one CUNZHI01 can each expose only their
  proven capabilities, share one clock and keep unsupported generation features
  out of the ordinary flow.
- Residual P0 from latest user review: the next UI slice must replace global
  A/B toggles and type-level linked controls with a concrete device-instance
  track matrix. Rows are specific devices such as `DG-Lab #1`, `YCY EMS #2`,
  `YCY cup #1`, `YCY enema #1` and `CUNZHI01 #1`; cells are proven channels or
  endpoints such as A, B, motor A/B/C, pump, vibration, kegel pressure and
  tiptoe pressure; each editable cell owns material selection, clip duration,
  loop count/loop time, start offset, total-countdown participation and the
  exact blocked reason. The interaction may borrow natural timeline ordering
  from music software, but must not copy a music-app skin or hide depth in
  second-level menus.
- Residual P0: official DG-Lab pages list Coyote V2/V3 plus other device
  families; current v1 compiler still carries a V3/V4 profile split. That
  mismatch is recorded as a migration/official-matrix gap, not hidden by the
  UI.

### Quality Dimensions After Focused Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Visible workspace can generate a backend-schema-valid v2 scene draft and run an output-free virtual preview with concrete slots and slot-bound tracks |
| Safety | unchanged | No physical output or scheduler path was added; CUNZHI01 lossy envelope remains explicit |
| Evidence integrity | improved | Tests caught and fixed duplicate CUNZHI01 E-target collapse; claims remain preview-only |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Backend v2 schema now accepts the current visible DG-Lab V4 draft profile |
| UX | improved | Timeline-adjacent sync summary, playhead and virtual preview project device slots and track ownership near the action; accepted per-device editing remains blocked |
| Performance | improved | Focused browser matrix and build passed without adding runtime transports; low-resource and soak evidence still pending |
| Maintainability | improved | v1 visible inputs now have a v2 draft seam for future runner/progress work |
| Observability | improved | Local preview state exposes virtual time, remaining time, target state and final-zero acknowledgement; no production telemetry added |
| Security | unchanged | No new secret or transport surface added |

## 2026-08-10 Output-Free Scene V2 Virtual Runner

Base commit and rollback point: `ffc97b4` (`feat: define multi-device scene v2
contract`). The round inherited a dirty worktree from the previous slice:
`docs/agent/quality-decay-ledger.md` was already modified,
`backend/services/sceneProjectV2Runner.js` and
`backend/tests/sceneProjectV2Runner.test.js` were untracked, and `tmp/`
contained untracked cloned references/PDFs/binaries that must not be committed.
No physical-device output, BLE write, MQTT/WebSocket transport, pairing,
provisioning, firmware operation or hardware acceptance is authorized.

### Before Action

- Latest-commit audit: `ffc97b4` correctly defines the v2 scene object and
  device-generation boundaries, but it is only a schema. Without a virtual
  runner, future UI could still show a multi-track scene that no execution
  model can falsify for lease ownership, late-action fencing, disconnect
  cancellation, per-target zeroing and final-zero acknowledgement.
- Root false assumption to prevent: a normalized scene is not a runner and a
  progress bar is not evidence. The next proof must consume the normalized
  contract and produce deterministic virtual state transitions without
  dispatching physical output or calling `OutputScheduler`.
- Existing implementation context: `ReplayPlayer` deliberately enters the real
  `outputScheduler` after preview confirmation, while this round must remain
  below that risk line. `waveformProjectCompiler` already models plan-only
  actions and final-zero barriers; the v2 runner should borrow the evidence
  language while keeping scene slots/endpoints as the authority.
- One-step horizon: add a service and adversarial tests that can start a
  normalized v2 scene, advance a monotonic virtual clock, stop or disconnect it
  and prove every output target returns to virtual zero. Ten-step horizon:
  visible workspace progress, undo/history, stale preview revisioning,
  independent-main-client binding and physical hardware all consume this runner
  or an isomorphic contract. Hundred-step horizon: later brands and platforms
  add endpoints without rewriting the stop/final-zero semantics.
- Counterfactual: a virtual runner can give false confidence if it silently
  invents device behavior. Mitigation: preserve `executionReady: false`, expose
  evidence as `mock-tested`, reject physical identifiers via the schema, and
  record hardware binding as blocked until same-run physical readback exists.

### Planned Falsification

- A scene containing DG-Lab A/B, YCY EMS A/B and CUNZHI01 output targets must
  advance on one monotonic clock and update only the concrete target endpoint/
  channel that owns each track.
- Explicit stop, natural duration completion and a `stop-scene` disconnect must
  each produce a final-zero acknowledgement for every output target.
- Late actions after stop/disconnect/lease revocation must be fenced and must
  not restart virtual output.
- Sensor endpoints such as CUNZHI01 kegel pressure and tiptoe pressure must not
  become scheduled output actions.
- The runner must reject stale run IDs, scene revisions, duplicate starts or
  unsupported executable dispatch shapes instead of silently continuing.

### Quality Dimensions Before Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | v2 schema exists but cannot yet prove runtime state transitions |
| Safety | unchanged | No output path is authorized; runner must remain virtual |
| Evidence integrity | improved | The missing runner proof is explicitly recorded |
| Installation | unchanged | No package behavior planned |
| Compatibility | unknown | v1/v2 migration and real bindings remain blocked |
| UX | unchanged | No visible UI changes planned |
| Performance | unknown | Virtual scheduling cost is unmeasured |
| Maintainability | improved | Runner can centralize stop/final-zero semantics for later UI |
| Observability | unchanged | No run log exists yet |
| Security | unchanged | Schema rejects unsafe input; runner must not introduce secrets or endpoints |

### UI Skill And Source Evidence

- Reread `evidence-led-delivery/SKILL.md`, `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, `references/pro-rules.md`, repository
  `AGENTS.md`, product roadmap, complete requirements charter, verification
  matrix, migration plan and SillyTavern README before editing. Ran
  `ui-ux-pro-max` searches for `desktop companion waveform scene multi device
  timeline progressive disclosure natural control`, `desktop productivity
  creative tool timeline editor professional`, `workflow hierarchy proximity
  complex controls waveform editor`, `progressive disclosure error recovery
  visible status complex controls`, `timeline chart interactive multi track
  waveform` and Vue real-time list/state guidance.
- Selected rules: one authoritative workspace; status and blockers near the
  action; visible labels, units and recovery paths; no nested control
  destinations; progressive disclosure for Hz/ms/us/pulse-width/sampling;
  time-series/timeline visualization with pause/zoom/table fallback; no
  color-only state; stable keyed lists for future dynamic tracks. Rejected
  directions: cosmetic music-app imitation, marketing funnels, dark-only/OLED
  bias, pink/purple default palettes, hiding engineering complexity behind a
  bare collapsed panel, and adding new brand/control pages.
- Refreshed source facts without claiming exhaustiveness: `git ls-remote`
  confirmed `YCY-YOKONEX/YCY-YOKONEX-OpenSource@521b9a238ac6807972b1e7685e704d526894e630`,
  `YCY-YOKONEX/API-bridge@245388033c4009041459e782e3ee5d692c7e3c85`,
  `dungeonlab-open/dglab-bluetooth-protocol@0155a23cfc123d1243b96482ea475d147573ce8f`,
  `jiandanzhineng/hardware@0c8b575ece6c7b7b03845bdce50de315abccb796` and
  `MrLing1202/ycy-controller-public@d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f`.
  Existing `tmp/research-20260809/` clones remain untracked reference caches
  and must not be committed.

### During Action And Evidence

- `implemented`: added `backend/services/sceneProjectV2Runner.js`, an
  output-free virtual scene runner that normalizes `xiaonian.scene-project.v2`,
  starts a single virtual scene lease, advances a monotonic logical clock,
  applies only output-target tracks, records per-target virtual state, fences
  late actions after stop/disconnect, handles `stop-scene` disconnects and
  creates final-zero acknowledgements without importing or calling
  `OutputScheduler`.
- `implemented`: added `backend/tests/sceneProjectV2Runner.test.js` with
  adversarial coverage for one DG-Lab host, one YCY EMS host and one CUNZHI01
  target on one clock; CUNZHI01 actuator timing offset through clip placement;
  natural completion; explicit stop; stale lease rejection; stop-scene
  disconnect; sensor-track rejection; stale scene id rejection; actuator events
  outside clips; target overlaps; and unordered but non-overlapping clips on the
  same target channel.
- `implemented`: sorted clip-window intervals by target and start/end time
  before overlap validation so the runner does not misread UI-authored track
  order as chronology.
- `mock-tested`: `node --test backend/tests/sceneProjectV2Runner.test.js`
  passed 5 tests on 2026-08-10.
- `mock-tested`: `node --test backend/tests/sceneProjectV2Schema.test.js
  backend/tests/sceneProjectV2Runner.test.js` passed 10 tests on 2026-08-10.
- `mock-tested`: `npm run test:backend` passed 303 backend tests on
  2026-08-10.
- `implemented`: `npm run build` completed successfully on 2026-08-10.
- `implemented`: `git diff --check` reported no whitespace errors on
  2026-08-10.
- `implemented`: focused code secret/transport scan over
  `sceneProjectV2Runner.js` and `sceneProjectV2Runner.test.js` returned no
  matches for credential, physical identifier or transport keywords. A broader
  docs-inclusive scan only matched existing policy and evidence text, so it was
  not treated as a secret finding.

### Hostile Review And Remaining Risks

- Hostile review: the runner returns `dispatch:
  scene-v2-virtual-runner-no-device-write`, `previewOnly: true` and
  `executionReady: false`. It consumes the schema's secret/physical-identifier
  guards and never accepts direct transport addresses or client-supplied
  device ids. No physical output, BLE, MQTT, WebSocket, provisioning or firmware
  path was added.
- Residual P0: visible Workspace still does not consume the runner. The user-
  accepted UI must next show a natural multi-device timeline with add/remove
  instances, per-host A/B assignment, per-clip loop/time, total countdown and
  task-local blockers before this can be called usable product behavior.
- Residual P0: the runner has virtual state only, not real readback, drift
  correction, reconnect, independent-main-client target binding, packaged
  activation, v1 migration, undo/history, low-resource, real-user or hardware
  evidence.

### Quality Dimensions After Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Virtual v2 scene state transitions, stop/disconnect fencing and final-zero acknowledgement are now covered by focused tests |
| Safety | unchanged | No physical output path was added; runner is preview-only and scheduler-free |
| Evidence integrity | improved | Claims are split into `implemented`, `mock-tested` and `blocked`; focused tests are fresh |
| Installation | unchanged | No package or installer behavior changed |
| Compatibility | unknown | v1 migration, packaged activation and real main-client bindings remain blocked |
| UX | improved | The backend model now supports the requested natural timeline semantics, but visible UI acceptance remains blocked |
| Performance | unknown | Bounded virtual scheduling exists; low-resource/soak measurements were not run |
| Maintainability | improved | Stop/final-zero semantics are centralized for the future Workspace runner |
| Observability | improved | Public run snapshots and event logs expose target state, fences and zero acknowledgements |
| Security | unchanged | Schema guards remain active; no new secret, endpoint or transport surface was added |

## 2026-08-09 Multi-Instance Scene And Device-Generation Contract

Base commit and rollback point: `f6de1cb` (`checkpoint: preserve blocked
waveform workspace exploration`). The worktree was clean except for untracked
`tmp/` research material at entry. No physical-device output, BLE write,
pairing, provisioning, firmware operation or hardware acceptance is authorized.
This round is limited to durable requirements, source audit records and an
output-free v2 scene contract.

### Before Action

- Latest-commit audit: `f6de1cb` correctly preserved the rejected waveform
  exploration as `blocked`, but the existing v1 helper still encodes
  `role + profileId` binding. That model cannot express multiple concrete
  hosts of the same brand/profile, independent A/B waveforms on each host,
  YCY generation differences, CUNZHI01 electrical/vibration/kegel-pressure/
  tiptoe-pressure/game-mode semantics, total countdown timing or per-clip loop
  ownership. Continuing visual polish on top of that model would recreate the same product error with nicer
  styling.
- Root false assumption: a brand or profile is not a device instance, and a
  waveform source is not a workspace. The product object must be
  `scene -> logical slot -> device-instance binding -> typed capability endpoint
  -> channel track`, with profile generation only deciding which controls are
  visible and which adapter can compile safely.
- User review translated into objective sibling checks: the workbench must feel
  as natural as mature music/timeline tools in priority, not in skin; ordinary
  users see device groups, target objects, strength/rhythm/duration/loop and
  total countdown before Hz/ms/us; adding/removing YCY, DG-Lab and CUNZHI01
  instances is a first-class task; one-step repairs beat nested submenus; and
  unsupported generation controls must be absent or blocked rather than shown
  as decorative sliders.
- Source refresh: `git ls-remote` confirmed current public HEADs
  `YCY-YOKONEX/YCY-YOKONEX-OpenSource@521b9a238ac6807972b1e7685e704d526894e630`,
  `YCY-YOKONEX/API-bridge@245388033c4009041459e782e3ee5d692c7e3c85`,
  `dungeonlab-open/dglab-bluetooth-protocol@0155a23cfc123d1243b96482ea475d147573ce8f`
  and `jiandanzhineng/hardware@0c8b575ece6c7b7b03845bdce50de315abccb796`.
  Existing local official/first-party markdown proved YCY toy/cup neutral A/B/C
  motor facts, EMS v2 auxiliary motor/step/IMU capabilities and CUNZHI01
  `pressure`/`pressure1`/`game_mode` semantics. Local PDF text extraction tools
  were unavailable, so unconverted PDF-only details remain `blocked` or
  candidate evidence.

### UI Skill And Decision Evidence

- Reread `evidence-led-delivery/SKILL.md`, `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, `references/pro-rules.md`, repository
  `AGENTS.md`, the roadmap, complete requirements charter, migration plan,
  SillyTavern README, verification matrix and managed ledger. Ran UX/chart
  searches for `desktop companion multi device timeline waveform natural control
  beginner`, `progressive disclosure complex controls waveform editor`, `time
  series timeline chart interactive multi track` and `navigation hierarchy
  desktop app control settings`. This continuation reread the same skills and
  project rules, then ran `desktop companion device waveform natural music
  workspace progressive disclosure` as a design-system query, UX searches for
  workflow hierarchy/proximity and audio-workstation timeline mental models,
  product/color/typography searches for professional desktop tool direction,
  and a Vue stack search for state/performance reminders.
- Selected rules: one authoritative workspace; status and blockers near the
  action; progressive disclosure for engineering parameters; visible labels,
  units and recovery; time-series/timeline visualization with pause/zoom/table
  fallback; keyboard/touch reachable controls; no color-only state; predictable
  hierarchy and no nested control destinations. Rejected rules or directions:
  marketing composition, cosmetic music-app mimicry, new brand pages, hidden
  sampling toggles, profile fan-out, density/font shrinking to hide layout
  failure, and copying third-party code before license review.
- One-step horizon: add a schema/test/document checkpoint that makes the correct
  scene model impossible to forget. Ten-step horizon: workspace UI, revisioned
  preview, undo/history, virtual synchronized runner, readback/drift/reconnect,
  physical binding and Tavern convergence all consume the same contract.
  Hundred-step horizon: later brands, generations, sensors and platforms add
  profiles/endpoints/instances without multiplying pages or rewriting safety
  policy.
- Counterfactual: introducing v2 too early could create parallel schemas and
  migration burden. Mitigation is to keep v2 output-free, contract-level and
  explicitly unbound to the scheduler while recording v1 migration as blocked.

### Planned Falsification

- A scene fixture must contain one DG-Lab host, one arbitrary YCY device and one
  CUNZHI01 simultaneously, with total countdown, per-clip duration, per-clip
  loop count/time and a final-zero barrier.
- Multiple instances of the same brand/profile must be accepted only through
  distinct logical slots; old one-brand/one-profile fan-out and compile-time
  physical identifiers must be rejected.
- DG-Lab and YCY EMS hosts must expose independent A/B channel tracks per
  concrete instance; YCY EMS v2 auxiliary motor/step/IMU facts must not be
  collapsed into A/B waveforms; CUNZHI01 electrical, vibration, kegel pressure,
  tiptoe pressure and game-mode status semantics must remain distinct.
- YCY cup v1 must stay neutral A/B/C motor control until official or first-party
  product mapping proves labels such as rotation, suction or vibration.
- YCY enema generation capability differences must be represented: v1 cannot
  receive flow, water-temperature or air-speed controls; later/GCQ-like
  controls stay candidate/blocked until official or physical evidence exists.

### Quality Dimensions Before Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | degraded | Current v1 role/profile binding cannot express the user-requested scene model |
| Safety | unchanged | Existing work remains output-free; no hardware action is authorized |
| Evidence integrity | improved | Prior blocked checkpoint names the false model instead of accepting it |
| Installation | unchanged | No package behavior is planned |
| Compatibility | unknown | v1-to-v2 migration is not implemented |
| UX | degraded | Current mental model remains too technical and not instance-aware |
| Performance | unknown | Multi-instance normalization cost is unmeasured but expected small |
| Maintainability | degraded | Profile fan-out would create duplicate UI responsibilities if left in place |
| Observability | unchanged | v1 diagnostics exist; per-instance endpoint evidence does not |
| Security | unchanged | The new contract must keep rejecting physical identifiers and secrets |

### During Action And Evidence

- `implemented`: added `backend/services/sceneProjectV2Schema.js` as an output-
  free v2 scene contract. It rejects physical identifiers, token-shaped fields,
  remote endpoints and executable text before normalization. It catalogs
  DG-Lab, YCY/Yokonex and CUNZHI01 profiles as typed capability endpoints
  instead of brand pages or file sources.
- `implemented`: added `backend/tests/sceneProjectV2Schema.test.js` with
  adversarial fixtures for one DG-Lab host plus one YCY device plus one
  CUNZHI01, duplicate same-profile instance rejection, independent A/B tracks,
  CUNZHI01 typed output/sensor separation, unsupported YCY generation controls
  and hostile field rejection.
- `implemented`: refined the device-family facts after local official/first-
  party review. YCY EMS v2 auxiliary feedback motor, step count and IMU are
  typed capabilities; YCY cup v1 remains neutral A/B/C motor control until
  official or first-party mapping proves rotation/suction/vibration labels;
  CUNZHI01 separates `electrical.envelope`, `vibration.power`,
  `pressure.kegel`, `tiptoe.pressure` and firmware `game-mode` status.
- `implemented`: updated the complete requirements charter, product roadmap,
  managed ledger, public-source snapshot, cross-brand audit and verification
  matrix so future Active goals and UI rounds inherit the corrected model.
- `mock-tested`: `node --test backend/tests/sceneProjectV2Schema.test.js`
  passed 5 tests on 2026-08-10.
- `mock-tested`: `npm run test:backend` passed 298 tests on 2026-08-10,
  including the new v2 schema suite.
- `implemented`: `npm run build` completed successfully on 2026-08-10.
- `implemented`: `git diff --check` reported no whitespace errors on
  2026-08-10.

### Hostile Review And Remaining Risks

- Hostile review: the v2 schema deliberately remains `previewOnly: true`,
  `executionReady: false` and `scene-contract-only-no-device-write`; it cannot
  be mistaken for a physical runner unless a future change removes those guards.
  The tests also reject the old profile-only fan-out and duplicate same-profile
  local instance keys, which were the main hidden failure modes in the rejected
  UI.
- Residual P0: the visible workspace still does not consume v2, so current UI
  can remain confusing even though the contract is correct. Next UI work must
  rebuild the workbench around concrete device slots, channel tracks, clip loop
  controls, total countdown and beginner-first labels before more visual polish.
- Residual P0: v1-to-v2 migration, undo/history, stale-preview revisioning,
  synchronized virtual runner, ownership leases, drift/readback/disconnect
  policy, packaged activation and independent main-client binding are all
  `blocked`.
- Residual safety: no physical device was authorized or touched. No BLE, MQTT,
  WebSocket transport, pairing, provisioning, firmware operation or hardware
  readback exists for this v2 scene contract.
- Residual research: YCY cup generation labels beyond neutral A/B/C motor facts,
  YCY enema v2/GCQ-like controls, CUNZHI01 carrier-frequency semantics and
  several PDF-only details remain `blocked` until official, first-party or
  hardware evidence is available.

### Quality Dimensions After Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | v2 output-free scene model now covers multi-instance, multi-brand, typed endpoint and loop/countdown requirements |
| Safety | unchanged | No physical output path was added; execution remains blocked by contract |
| Evidence integrity | improved | Claims are split into `implemented`, `mock-tested` and `blocked`; backend tests and diff check are fresh |
| Installation | unchanged | No installer or package behavior changed |
| Compatibility | unknown | v1-to-v2 migration and Tavern convergence remain blocked |
| UX | improved | Requirements now force beginner-first timeline semantics, but visible UI acceptance remains blocked |
| Performance | unknown | Normalization is bounded; no low-resource or runner performance test was run |
| Maintainability | improved | Device-family facts and future UI ownership now share one scene contract |
| Observability | improved | Diagnostics can name blocked candidate profiles and typed endpoints, but runtime readback is absent |
| Security | improved | Schema rejects secret-shaped fields, physical identifiers, remote endpoints and executable text |

## 2026-08-09 Waveform Workbench Beginner-First Visual Repair

Base commit and rollback point: `df4a468` (`feat: establish safe cross-brand
waveform projects`). The worktree was clean at entry. No physical-device output,
BLE write, pairing, provisioning or hardware acceptance is authorized. This
round may change only source intake, project authoring, visualization and
plan-only compatibility projection; the canonical compiler remains detached
from `OutputScheduler`.

### Before Action

- Latest-commit audit: `df4a468` establishes useful schema, target-profile and
  fail-closed compiler boundaries, but its visible `SceneProjectPanel` mirrors
  those implementation boundaries. It puts six engineering metrics, eleven
  fields, logical profile selection and compiler diagnostics before a visual
  editing task. `WorkspaceView` still treats library, YCY recording and Pulse
  as three peer destinations, and each historical source component repeats
  import/preview/device/confirm/play stages. Browser fit evidence did not test
  whether a beginner could form the correct mental model.
- Root false assumption: correctness and explicit units do not require making
  the compiler's complete vocabulary the default interface. Source format is
  an intake choice, brand is a target capability, and the user's primary object
  is one time-based arrangement. Advanced engineering precision should remain
  available without defining the first-use journey.
- Sibling scope: desktop workspace, pet deep links, source component headings,
  library/Pulse/recording import, old compatibility playback, empty/imported/
  invalid states, all target families, narrow widths, zoom, keyboard and both
  themes. Existing playback endpoints remain accessible but must not masquerade
  as the canonical multi-device runner.

### UI Skill And Decision Evidence

- Reread `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md`,
  `references/pro-rules.md`, repository `AGENTS.md`, the complete requirements
  charter, managed ledger and verification matrix. Ran design-system query
  `desktop waveform scene editor multi-device productivity tool clear hierarchy
  content-dense` with variance 4, motion 3 and density 7; UX queries `task
  workspace navigation avoid duplicate pages progressive disclosure status near
  action` and `forms technical parameters labels units validation progressive
  disclosure`; chart query `real-time waveform chart timeline duration frequency
  units`; and Vue query `responsive forms controls accessibility performance`.
- Selected one authoritative workbench, nearby source intake, progressive
  disclosure, persistent labels/units, errors beside the affected input,
  time-series visualization with numeric fallback, non-color track identity,
  stable responsive hierarchy, visible focus, and reduced-motion-safe feedback.
  Rejected the search's feature-showcase/marketing composition, editorial grid,
  Inter rebrand, teal/orange recolor, scroll-reveal effects and a new route;
  those conflict with the existing restrained dual-theme desktop language and
  operational task priority.
- Chosen direction: one `波形工作台` with a combined `素材与文件` segmented
  intake, a timeline-first arrangement, direct device tracks and beginner
  strength/speed/loop controls. Exact carrier/channel/sample/drift/readback
  fields move into a collapsed `高级工程参数` disclosure and continue to affect
  the same canonical project. Historical single-source playback remains under
  explicitly named compatibility disclosure until the virtual scene runner can
  replace it without losing behavior.
- Alternative rejected: relabel the existing three cards. It preserves the
  duplicate workflows and source-shaped ownership. Alternative deferred: build
  a full draggable DAW-style editor immediately. It would couple selection,
  snapping, undo, accessibility and execution before the visual hierarchy is
  validated. This round establishes the one-workbench hierarchy and live track
  projection first, with direct clip editing and undo retained as unfinished.
- One-step horizon: make the current project understandable and visual without
  execution. Ten-step horizon: direct track editing, revisioned preview, undo,
  virtual synchronized runner, readback and guarded physical binding all reuse
  this hierarchy. Hundred-step horizon: new formats remain import adapters and
  new brands remain capability targets rather than multiplying pages.
- Counterfactual: hiding engineering controls could make expert calibration
  slower or obscure fidelity loss. Preserve one clearly labeled disclosure,
  exact values and per-target diagnostics; keep compatibility checks visible
  before any future execution. The beginner layer must transform real project
  values, not display decorative sliders.
- Planned falsification: source choices must no longer be styled or worded as
  peer products; Pulse must compile to both DG-Lab and YCY; speed and strength
  controls must deterministically change project timing/amplitude; advanced
  values must remain reachable by keyboard; no hidden source function may be
  deleted; timeline rows must fit at 320 through 1920 in both themes and 125%
  zoom; empty and invalid imports must provide a nearby recovery action; and no
  new execute path, device identifier or credential may enter the project plan.

### Quality Dimensions Before Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Canonical project and plan-only compilers exist |
| Safety | improved | New plans are output-free and fail closed |
| Evidence integrity | improved | Compiler fidelity is explicit, but visual acceptance was overstated before user rejection |
| Installation | unchanged | No package behavior changes in this round |
| Compatibility | improved | Three source adapters and old playback paths remain |
| UX | degraded | Duplicate source destinations, implementation vocabulary and no visual multi-track editor |
| Performance | unknown | Current renderer fit passed; low-resource timeline cost is unmeasured |
| Maintainability | degraded | Source components still own repeated full workflows |
| Observability | improved | Compile diagnostics exist but are too prominent for ordinary use |
| Security | improved | Project boundary rejects identities, endpoints and credentials |

### During Action And Blocked Checkpoint

- `implemented`: the native workspace now presents library, Pulse/JSON files,
  YCY recording and audio capture as inputs to one visible timeline; ordinary
  strength, speed and loop controls transform the same draft; raw engineering
  values remain available through one disclosure; duplicate Pulse import was
  removed from the historical library surface. No physical output path was
  added or invoked.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs
  tests/frontend/layout-contract.test.mjs` passed 43 tests and `npm run build`
  completed from the current worktree on 2026-08-09. These checks prove source
  normalization and static ownership contracts only. They do not prove a
  correct multi-device model, synchronized execution or accepted visual UX.
- `blocked`: continuous browser resizing still found the empty-state recovery
  action colliding with the mobile emergency-stop region at about 520 CSS
  pixels. More importantly, user review invalidated the underlying product
  model before visual repair could close: the draft selects one profile per
  brand and fans one electrical source into those profiles, so it cannot model
  multiple concrete hosts, independent A/B waveforms per DG-Lab or YCY EMS
  instance, or CUNZHI01 input and output capabilities separately. The current
  surface must not be called accepted or used as the v2 architecture baseline.
- New mandatory falsification fixture: one scene contains one DG-Lab host, one
  arbitrary YCY device and one CUNZHI01 at the same time. Every concrete device
  is an independent instance with its own model, capabilities, connection,
  ownership, clock correction and stop acknowledgement. DG-Lab and YCY EMS
  instances expose independent A/B output tracks; CUNZHI01 electrical and
  vibration outputs are distinct from pressure and foot-state inputs. A lost
  device follows an explicit scene policy, late actions are fenced, and the
  unified stop barrier proves every output endpoint returns to zero.
- The model must also support zero-to-many instances of each generation and
  type, including mixed YCY EMS, cup and enema generations. Model selection
  reveals only capabilities proved by official or first-party protocol facts;
  unsupported controls remain absent rather than decorative. Total scene
  duration, per-clip duration, start offset, loop count/time and scheduling
  relationship are first-class values. The interaction borrows the natural
  track/time/selection hierarchy of mature music tools without imitating their
  visual skin or exposing engineering vocabulary as the beginner workflow.
- Next action: freeze this rejected exploration as a recoverable non-amended
  checkpoint, complete the official/third-party three-brand protocol and
  license audit, then define and adversarially test a migratable v2 schema:
  `scene -> logical slot -> device-instance binding -> typed capability endpoint
  -> channel track`. Do not continue patching the rejected device-track UI
  before that contract is evidence-backed.

### Quality Dimensions At Blocked Checkpoint

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Unified source intake and draft transformations exist, but concrete multi-device authoring is absent |
| Safety | unchanged | Work remains plan-only and output-free; synchronized stop behavior is not implemented |
| Evidence integrity | improved | User rejection and false model are recorded instead of being converted into acceptance |
| Installation | unchanged | No installation behavior changed |
| Compatibility | unknown | Existing formats remain readable, but v1-to-v2 migration is not designed |
| UX | degraded | One-track-per-brand assumptions and the 520px overlap violate the intended workflow |
| Performance | unknown | Build succeeds; multi-instance timeline and low-end cost are unmeasured |
| Maintainability | degraded | UI and draft helpers encode a profile fan-out that must be replaced |
| Observability | unchanged | Plan diagnostics exist; per-instance timing and readback do not |
| Security | unchanged | No new secret or transport surface was introduced |

## 2026-08-09 Canonical Waveform Project And Heterogeneous Scene Foundation

Base commit and rollback point: `267ae2d` (`refactor: retire control center and
clarify waveform inputs`). The `GDDZ` worktree contains only untracked,
run-scoped official-protocol PDF research under `tmp/pdfs/`; those files are
not product input and must be removed after non-secret facts are persisted. No
physical-device output, BLE write, pairing, provisioning or hardware acceptance
is authorized. This round is limited to deterministic, output-free project
normalization, target compilation, virtual fixtures and honest UI projection.

### Before Action

- Latest-commit audit: `267ae2d` correctly retires the top-level control center,
  makes Settings the owner of persistent device/control authority, keeps raw
  status in advanced diagnostics and presents `Pulse 文件` as one input to the
  waveform workspace. It deliberately leaves the old source-shaped backend
  split intact: `ReplayCompiler.compileYcyRecording` models the first-party YCY
  cup's A/B/C motors, while `compileDglabPulse` models DG-Lab A/B electrical
  frames. There is no canonical electrical track, heterogeneous scene project,
  YCY EMS compiler, CUNZHI01 degradation contract or shared final-zero barrier.
- Root false assumption: a brand, source file or historical replay endpoint was
  treated as a product workflow and as a channel vocabulary. YCY cup A/B/C
  motors, YCY EMS A/B electrical channels, DG-Lab A/B channels, enema pumps and
  CUNZHI01 strength/shock fields are different actuator semantics even when one
  scene should coordinate them.
- Official YCY/Yokonex protocol facts were extracted and visually checked from
  the public first-party manufacturer documents. YCY EMS v2 has two independent
  A/B electrical channels, intensity `1..276`, frequency `1..100 Hz`, pulse
  width `0..100 us`, fixed/realtime/frequency modes, a documented fastest
  realtime update of `100 ms`, and up to 100 frequency/pulse-width pairs for one
  selected channel. YCY cup v1 has A/B/C motors, independently reported fixed-
  mode counts and realtime speed `0..20`. YCY enema v1 has a bidirectional
  peristaltic pump, forward-only extraction pump, two pressure reports every
  `200 ms`, battery state and a single all-pump pause command.
- The enema document exposes fixed protocol cryptographic material. The value
  must not enter source, fixtures, logs, screenshots, ledgers or generated
  plans. This repository records only that the independent device runtime needs
  protected local credential handling; XiaoNian's compiler never accepts or
  emits transport credentials.
- First-party CUNZHI01 evidence proves generic `strength`, `shock`, two pressure
  sensors, reporting and game fields, but does not prove controllable carrier
  frequency or pulse-width semantics. A CUNZHI01 electrical compile therefore
  fails closed by default. An explicitly requested envelope-only preview may be
  generated as `degraded`, strips frequency/pulse-width semantics and still
  requires future calibration plus user confirmation before execution.
- Sibling paths: waveform library, audio/recording, Pulse import, old YCY replay,
  project import/export, no/one/multiple target bindings, duplicate roles,
  invalid units, dense samples, target range mismatch, mixed-brand scenes,
  disconnect policy, drift/readback policy, emergency stop and final zero all
  share the new contract. Existing ReplayPlayer and OutputScheduler are not
  connected to the new compiler in this round.

### Decision And Planned Falsification

- UI skill evidence for the visible projection slice: reread
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md`,
  `references/pro-rules.md`, repository `AGENTS.md`, the requirements charter,
  managed ledger and verification matrix. Ran design-system search `desktop
  companion waveform multi-device orchestration dense operational tool`, UX
  search `capability mapping progressive disclosure full degraded blocked
  visible status contextual repair`, chart search `multi track waveform
  timeline real time device channels engineering units`, and Vue search
  `accessible async form loading inline errors status mapping responsive`.
  Selected explicit units and labels, one in-place mapping editor, progressive
  disclosure for optional actuator tracks, text plus icon status rather than
  color alone, visible async/error feedback, focus/touch targets, a 2D time
  projection with textual fallback, and current-state preservation. Rejected
  the search result's dark-first cinematic theme, Orbitron/monospace rebrand,
  red/blue palette, ambient animated effects, Sankey diagram and a new route:
  they conflict with the established restrained liquid-glass dual-theme client,
  operational typography, low-resource target and one-workspace ownership.
- Visible projection decision: replace the flow's false single-device mapping
  with logical role to profile mappings and backend-produced `full`,
  `degraded` or `blocked` diagnostics inside the existing workspace. Keep one
  compile-preview command and no execute command. Electrical engineering fields
  stay adjacent to electrical targets; cup, enema and CUNZHI01 motion are typed
  optional tracks on the same scene clock, not brand pages or electrical
  channels. The rail continues to own current playback/safety context.

- Introduce one versioned, export-safe project schema with monotonic tracks and
  explicit engineering fields: amplitude percent, carrier frequency in `Hz`,
  pulse width in `us`, sample offset/clip/loop/total duration in `ms`, tempo and
  time signature. Electrical and non-electrical actuator tracks are separate
  types sharing one monotonic scene clock and logical roles.
- Compile logical roles through versioned capability profiles for DG-Lab,
  YCY EMS, YCY cup, YCY enema and first-party CUNZHI01. A compiled plan contains
  no device ID, address, route, token or transport command. It reports `full`,
  `degraded` or `blocked` fidelity, exact warnings/errors, latency metadata,
  readback/drift/disconnect policy and a scene-wide stop/final-zero barrier.
- Alternative rejected: extend the two old replay methods until they call each
  other. That preserves source-format coupling, conflates cup and EMS channels
  and makes each new brand another conditional branch. Alternative deferred:
  connect the canonical plan directly to `OutputScheduler`. Plan-only virtual
  evidence must first prove bounded deterministic compilation and fail-closed
  degradation before any execution owner is added.
- One-step horizon: normalize and compile without physical writes. Ten-step
  horizon: source adapters feed the schema, the workspace edits one timeline,
  virtual devices execute a shared clock with drift/disconnect/final-zero
  checks, and only then the guarded scheduler accepts a confirmed plan.
  Hundred-step horizon: new brands and platforms add profiles and typed
  actuators without forking project files, permissions, history or UI.
- Counterfactual: one canonical schema could become an over-generalized lowest
  common denominator. Preserve device-specific capability metadata and explicit
  unsupported/degraded diagnostics; never discard semantics merely to make all
  targets show green. If a target cannot preserve a required track, the scene
  remains blocked unless the user explicitly accepts a named lossy preview.
- Planned falsification: reject duplicate IDs, non-monotonic or out-of-bounds
  times, unsupported fields/track-target pairs, invalid units and ranges,
  secret-shaped fields/values, device identifiers, executable text, oversized
  arrays, unsupported CUNZHI frequency-sensitive compilation and missing role
  bindings. Prove deterministic output and input immutability, YCY `100 ms`
  cadence handling, DG-Lab range preservation, cup/enema typed actions, stable
  multi-target ordering and one final-zero barrier after every target stop.
  Run a mutation negative control against the CUNZHI fail-closed guard before
  checkpointing.

### Quality Dimensions Before Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | degraded | Three input adapters exist, but no shared project or heterogeneous scene compiler exists |
| Safety | unchanged | Existing scheduler is fail-closed; the new plan has no execution path yet |
| Evidence integrity | improved | Official YCY device-family facts and the CUNZHI unknown are separated explicitly |
| Installation | unchanged | No packaging change is planned |
| Compatibility | unchanged | Existing replay routes remain untouched in this foundation round |
| UX | degraded | UI names one workspace but cannot yet prove cross-brand target mapping |
| Performance | unknown | Compiler bounds are planned but not yet measured |
| Maintainability | degraded | Source-format compilers duplicate workflow and overload YCY channel semantics |
| Observability | unknown | Compile diagnostics and policy projection do not exist yet |
| Security | improved | Protocol credentials are explicitly excluded from project/compiler boundaries |

### Result And Hostile Review

- `mock-tested`: `xiaonian.waveform-project.v1` now normalizes electrical clips
  and typed actuator events on one bounded monotonic project clock. It preserves
  explicit frequency, period, pulse width, duty cycle, phase, sample offsets,
  clip/loop/total duration, tempo, beat and bar semantics. Unknown fields,
  physical identifiers, secret-shaped values, executable content, duplicate
  identities, invalid ranges, non-monotonic events and expanded action floods
  fail before a plan is returned.
- `mock-tested`: capability compilers cover DG-Lab V3/V4, YCY EMS V1/V2, YCY
  cup, YCY enema and first-party CUNZHI01 profiles. The same electrical role may
  compile to DG-Lab and YCY while independently reporting semantic loss. YCY
  EMS is range-checked and resampled to its documented `100 ms` realtime
  cadence. Cup A/B/C motor events, enema pump events and CUNZHI01 M-channel
  relative-strength events remain typed actuator roles on the same scene clock.
- `mock-tested`: CUNZHI01 electrical compilation is `blocked` by default because
  carrier frequency and pulse-width semantics are unproved. The UI mutation
  control selects CUNZHI01, proves a blocked result, then explicitly enables the
  envelope-only option and proves the result becomes only `degraded`, never
  executable. CUNZHI01 M-channel plans also remain degraded pending target-range
  calibration.
- `mock-tested`: the existing waveform workspace now projects engineering units,
  logical target profiles, optional heterogeneous action tracks and per-target
  `full`/`degraded`/`blocked` results in place. The old flow no longer calls one
  selected physical device a mapping. Plan routes and frontend calls have no
  execute command, device identity or transport data; compile requests leave
  control-panel command count unchanged. Every plan is `previewOnly`, every
  target is `executionReady: false`, and one scene-wide final-zero barrier
  requires stop acknowledgement and final zero readback before future execution.
- Focused evidence passed: 71 frontend/API/runtime/layout tests, 53 compiler and
  backend-route tests, production frontend build and `git diff --check`.
  `verify:waveform-workspace:browser` passed 320/375/768/1024/1440/1920, both
  themes, all three source adapters, 40px continuous resizing, 125% effective
  zoom, keyboard order, plan-only compilation and the CUNZHI mutation control.
  `verify:native-desktop` passed against Electron CDP at `1180x800`, including
  the independent pet geometry and current waveform handoffs. Screenshot review
  found and repaired a false `0 ms` beat/bar summary before source preview.
- Hostile diff review found no route from the new compiler to `OutputScheduler`,
  no plan field that can identify a physical device, no persisted protocol
  credential and no optimistic stale-plan retention after API failure. Existing
  source-specific replay endpoints still execute separately and are not evidence
  that the canonical project can run across brands. An isolated source mutation
  replaced the CUNZHI `allowLossyEnvelope` guard with an always-false branch;
  `waveformProjectCompiler.test.js` then failed its CUNZHI fail-closed case as
  expected, proving the guard's regression test can reject the defect.
- Residual risks returned to Unfinished: multi-track timeline editing,
  undo/version/history, normalized import/export migration, a deterministic
  virtual scene runner, ownership lease, late-action fencing, synchronized
  readback/drift/disconnect handling, per-device safe recovery, guarded physical
  binding, low-resource performance, packaged/fresh-install and hardware
  acceptance. CUNZHI carrier semantics and strength calibration remain blocked;
  binding its E and M logical roles to one physical host also needs an explicit
  coalescing and ownership contract in the future runner.
- User visual review rejected the visible projection as a product workflow.
  `波形库` and `Pulse 文件` still expose overlapping import/preview/playback
  responsibilities as source-shaped destinations, while `场景与目标` defaults
  to protocol/compiler language and eleven engineering fields before the user
  can see or manipulate a waveform. The current panel is retained only as an
  `implemented` compiler inspection surface for this rollback point; it is not
  accepted UI/UX and must not be used as the visual baseline for the next
  round. The next surface must provide one waveform workbench, one combined
  material/file intake, a directly manipulable multi-track timeline, device
  tracks on that timeline, beginner controls for rhythm/strength/duration/loop,
  and progressively disclosed engineering parameters with immediate visual
  feedback.

### Quality Dimensions After Change

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | One canonical project and heterogeneous plan compiler replace source-only planning |
| Safety | improved | Plan-only routes, strict bounds, fail-closed CUNZHI and final-zero barrier are enforced |
| Evidence integrity | improved | UI and API distinguish full, degraded, blocked and non-executable plans |
| Installation | unchanged | No installer or package behavior changed; fresh install was not rerun |
| Compatibility | improved | DG-Lab V3/V4 and YCY EMS V1/V2 profiles plus typed device families share one contract |
| UX | degraded | User review found duplicate source-shaped responsibilities, an exposed compiler mental model and no usable visual multi-track editor |
| Performance | unknown | Action limits exist, but compiler latency and low-resource cost are not benchmarked |
| Maintainability | improved | Source adapters feed versioned track and capability boundaries |
| Observability | improved | Per-target diagnostics, action counts, policies and barriers are projected |
| Security | improved | Secret/executable/identifier rejection and credential-free plans have adversarial tests |

Rollback this round to `267ae2d`.

## 2026-08-09 Settings Ownership And Cross-Brand Waveform IA Repair

Base commit and rollback point: `1b4c71a` (`fix: remove clipped native pet
rings`). The `GDDZ` worktree was clean at entry. Development Vite and Electron
belong to this worktree at `5174/9224`. This round is UI, ownership and contract
work only. No physical-device output, pairing, write or hardware acceptance is
authorized; short-output behavior may be inspected only through static and
mock/runtime tests.

### Before Action

- User-visible defect class: the provisional top-level `控制中心` is another
  responsibility island. It forces users to leave dialogue, wave editing or a
  play to inspect prerequisites, and it makes device selection, persistent
  permission, live status, sampling, output tests and audit look like one
  product destination. The waveform workspace repeats the same mistake by
  presenting `图库与生成`, `YCY 音频与录制` and `DG-Lab Pulse` as three peer
  products even though library content, capture and file formats are inputs to
  one engineering timeline.
- Root false assumptions: a source module or historical implementation file is
  not automatically a user task; a status projection is not automatically an
  editor; a device brand is not a waveform type; and removing a navigation item
  is not sufficient if its safety behavior becomes unreachable or duplicated.
- Latest-commit audit: `1b4c71a` changes only native pet elevation and verifier
  coverage. It does not create this IA defect, but its roadmap update correctly
  supersedes the earlier control-center acceptance. The earlier `26f1d57`
  consolidation is still valuable evidence because `DeviceControlCenter.vue`
  contains fail-closed safety confirmation, version revocation, channel gates,
  limits, sampling rollback, two-step short tests, STOP and audit loading. Those
  behaviors must move intact rather than disappear with the page.
- Sibling paths: global judgment repairs, companion device repair, waveform
  prerequisite repair, pet handoff, settings scroll/state, Electron protocol
  activation, source draft retention, no/one/multiple devices, offline/reconnect,
  permission rejection, model missing, active output and audit-error states all
  share the changed ownership contract.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, repository `AGENTS.md`, the complete
  requirements charter, long-running roadmap, managed ledger and verification
  matrix. Ran design-system search `desktop AI companion device settings
  waveform timeline multi-device orchestration`, UX search `information
  architecture task ownership settings contextual status progressive disclosure
  navigation`, web search `timeline editor waveform channels units frequency
  duration status accessibility`, and chart search `waveform timeline real time
  multi-series device actuator`. Selected one authoritative owner per setting,
  contextual status/repair, progressive disclosure, preserved navigation state,
  explicit units, a time-axis line/timeline representation, non-color series
  distinction, keyboard labels and live status announcements. Rejected the
  generated purple/pink AI landing-page palette, OLED-only theme, marketing
  layout, detached dashboard, decorative glow and more nested cards because
  they conflict with the established restrained liquid-glass desktop product,
  dual themes and operational priority.
- The supplied long-form article remains advisory. Its device-router,
  local-first, typed memory, permission and graceful-degradation ideas stay in
  long-horizon planning; this slice does not silently adopt suggested libraries,
  biometric inference or unproved latency values.

### Decision And Planned Falsification

- Remove `控制中心` from primary navigation. `设置 / 设备与控制` becomes the
  single owner of authorized target preference, control enablement, versioned
  safety consent, channel permissions, limits and guarded setup tests.
  `设置 / 高级诊断` owns raw live input/output, sampling and audit. The global
  judgment strip remains the always-visible status/STOP/repair projection.
- Keep `工作区` as one waveform job. Rename `图库与生成` to `波形库`, describe
  YCY capture as an input source, and describe DG-Lab Pulse as a file import
  adapter rather than a brand-specific workbench. Preserve all existing source
  drafts and stop ownership during this semantic migration.
- Establish, but do not falsely claim to finish, the cross-brand scene contract:
  DG-Lab, YCY and CUNZHI01 electrical hosts compile one normalized waveform;
  YCY cup, YCY enema and CUNZHI01 actuators occupy typed tracks on the same
  monotonic scene clock. Explicit engineering fields are frequency in Hz,
  period/time-step and pulse width in ms, duty cycle in percent, amplitude
  envelope and phase, tempo/time signature/bar, clip/loop/total duration, target
  channels, device units, latency compensation, readback drift and disconnect
  policy. Unsupported capability must degrade visibly or block fail-closed.
- Alternative rejected: keep the control center and merely add shortcuts. This
  preserves code locality but leaves the user switching pages and maintains the
  false product boundary. Alternative deferred: build the complete normalized
  compiler/scheduler in this same slice. It would mix a safety-critical backend
  redesign with IA migration and create evidence that cannot be closed without
  protocol fixtures and hardware authorization.
- One-step horizon: relocate behavior and correct user-facing ownership without
  changing physical output semantics. Ten-step horizon: extract normalized
  waveform/source adapters, typed scene tracks, multi-target capability
  compilation and synchronized virtual-device fixtures. Hundred-step horizon:
  brands and transports remain replaceable adapters while one project format,
  permission model, clock, audit trail and emergency barrier survive protocol
  and platform evolution.
- Counterfactual: Settings could become another overloaded control center. Keep
  only persistent preferences and setup verification in `设备与控制`, move raw
  telemetry/audit to `高级诊断`, and project task-critical target/readiness next
  to the task. If contextual repairs still require recall or lose draft/scroll
  state, the migration fails.
- Planned falsification: static ownership tests must fail if `控制中心` returns
  to primary navigation, if safety fields exist in more than one editor, or if
  Pulse is again presented as a standalone workbench. Behavioral/static tests
  must retain consent versioning/revoke, fail-closed parent gate, all limits,
  sampling rollback, two-click expiry, STOP and audit loading. Browser/Electron
  checks must verify direct contextual repair, settings section selection,
  source draft preservation, active playback stop, no/one/multiple/offline
  devices, both themes, required widths, zoom, keyboard and text-fit. A build or
  one screenshot cannot close visual acceptance.

### Result And Hostile Review

- `mock-tested`: the independent `控制中心` destination and
  `DeviceAccessView.vue` are removed from the desktop navigation. Its retained
  behaviors now have explicit owners: `设置 / 设备与控制` owns the authorized
  target, versioned safety confirmation, parent/child control gates, limits and
  guarded short channel tests; `设置 / 高级诊断` owns live input/output,
  capabilities, sampling and audit; the shell strip remains the global status,
  STOP and precise repair projection. Legacy `view=devices` navigation is
  converted to `设置 / 设备与控制` instead of opening an orphan route.
- `mock-tested`: Settings has three same-level sections (`设备与控制`,
  `AI 与模型`, `高级诊断`) and keeps each section alive, so an unsaved control
  draft survives switching to diagnostics and back. Device and safety blockers
  route to `设备与控制`; model blockers route to `AI 与模型`. The first native
  run exposed a stale absolute scroll assertion after the shell strip became
  global; the verifier now compares the strip's actual bottom with the content
  viewport top and rejects overlap without assuming a historical coordinate.
- Hostile ownership review found that the first split still rendered the global
  control-target selector inside `高级诊断`. That would let a diagnostic surface
  mutate the same persistent target owned by `设备与控制`. Diagnostics now shows
  a read-only `诊断目标` projection, and static plus live Electron checks reject
  a selector or target editor in that section.
- `mock-tested`: the waveform sources are now `波形库`, `音频与录制` and
  `Pulse 文件`. DG-Lab Pulse is presented as a file-format adapter, not a second
  workbench. The Pulse preview derives channel, frame count, Hz, ms per frame,
  amplitude range and total duration from the imported data. The checked sample
  renders `32 Hz`, `300 ms/帧`, `0-18` and `1.2 秒`; labels no longer call a
  millisecond interval a frequency or mix file input with output-target identity.
- Hostile input review found that the first summary implementation read object
  frames but not the backend-supported `[frequency, intensity]` tuple form and
  forced every explicit duration below 500ms up to 500ms. Both false displays
  are corrected: tuple frames use the same field semantics as the compiler,
  explicit short durations stay exact, and malformed engineering values show
  `待校验` instead of invented defaults. Adjacent tests cover all three cases.
- Hostile diff review found no backend scheduler, device command, permission,
  emergency-stop, secret, installer or physical transport change. The current
  Pulse execution path still filters targets by `dglab.pulse`; no canonical
  project schema, multi-track editor, YCY/CUNZHI01 compiler or synchronized
  heterogeneous scene exists. The UI copy names that intended architecture but
  is not evidence that cross-brand playback works. That gap remains P0 and
  blocks any multi-brand readiness claim.
- Fresh focused evidence: `npm run build` completed; `npm run test:frontend`
  passed 113 tests; `npm run verify:waveform-workspace:browser` covered
  320/375/768/1024/1440/1920, light/dark, all three inputs, continuous resize,
  125% zoom, keyboard order and internal text fit; `npm run
  verify:native-desktop` covered both Settings owners, retained draft state,
  Pulse engineering labels, exact repair routes and pet handoff in the current
  Electron runtime. Screenshots include
  `output/playwright/native-desktop/main-settings-devices-dark-1180x800.png`,
  `main-settings-diagnostics-light-1180x800.png` and
  `main-waveform-dglab-light-1180x800.png`.

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | The rejected destination is removed while its settings, diagnostics and guarded-test behavior stays reachable |
| Safety | unchanged | Existing consent, parent gates, short-test confirmation and global STOP semantics are retained; no output backend changed |
| Evidence integrity | improved | Navigation ownership, draft retention, precise repair routes and real derived Pulse units have executable checks |
| Installation | unchanged | No packaged or fresh-install artifact was exercised |
| Compatibility | improved | Legacy `view=devices` requests resolve to the new settings owner rather than a deleted view |
| UX | improved | Daily navigation loses a responsibility island and settings/format labels describe user tasks rather than source modules |
| Performance | unchanged | `KeepAlive` retains three bounded settings sections; no low-resource benchmark was run |
| Maintainability | improved | One settings component is projected by explicit modes instead of duplicating safety and diagnostics editors |
| Observability | improved | Raw telemetry, sampling and audit now have an explicit advanced-diagnostics owner |
| Security | unchanged | No credential, origin, IPC or transport boundary changed |

Residual evidence is `blocked` for the canonical waveform/scene schema,
capability-aware DG-Lab/YCY/CUNZHI01 compilation, synchronized cup/enema/
CUNZHI01 actuator tracks, readback/drift/disconnect recovery, packaged/fresh
install, low-resource, real-user and physical-device acceptance. Roll back this
round to `1b4c71a`.

## 2026-08-09 Native Pet Single-Contour And Transparent-Edge Repair

Base commit and rollback point: `79237cc` (`fix: prove versioned global stop
safety`). The `GDDZ` worktree was clean at entry. Development Vite and Electron
belong to this worktree at `5174/9224`. No physical-device output or write
request is authorized in this UI round.

### Before Action

- User-visible symptom: compact-orb screenshots still look as though the face or
  eye spacing changes, and the expanded card appears to sit inside a second
  enlarged head. Current source has no eye DOM and uses one static first-party
  three-wave identity, but that fact does not invalidate the visible symptom.
- Reproducible baseline: current native screenshots at device pixel ratio 2
  show dark concentric bands touching the transparent BrowserWindow boundary.
  In a three-device-pixel outer frame, excluding the visible southeast resize
  affordance, compact `144x144` raster output has `1,756/3,225` samples above
  alpha 8 with maximum alpha 27; expanded `672x902` output has `7,591/9,213`
  samples above alpha 8 with maximum alpha 45.
- Root cause: native compact mode gives a `72px` visual master an inherited
  `0 18px 44px` shadow, and dark mode increases it to `0 26px 62px`. Expanded
  mode inherits `0 28px 66px` or `0 26px 62px`. Both native BrowserWindow
  projections provide only `8px` transparent hit padding. Chromium clips the
  shadow tail at the window edge, converting a soft depth cue into a hard,
  size-dependent ring. Internal identity geometry can remain mathematically
  stable while the complete object looks unstable.
- Latest-commit audit: `79237cc` changes stop-all safety rather than UI and does
  not cause this defect. The relevant earlier verifier proves one DOM master,
  fixed identity coordinates, uniform scaling and idle raster stability only
  inside `.xn-pet__orb-visual`; it never measures the complete transparent
  window edge. Its earlier statement that no enlarged duplicate head exists is
  therefore a visual false positive.
- Sibling surfaces: compact diameters `56..128px`, light/dark themes, quality
  and efficient performance tiers, expanded-card sizes, panel transitions,
  visible resize affordances, web-hosted pet rendering and future character
  adapters share the same distinction between content geometry and complete
  native-window composition. Web mode must keep its established depth treatment.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`, `quick-reference.md`,
  `pro-rules.md`, repository `AGENTS.md`, roadmap, requirements charter and
  verification matrix. The valid searches were `floating desktop pet visual
  hierarchy clipped shadow transparent window resize boundary` in UX,
  `glassmorphism shadow hierarchy` in style, `desktop floating overlay
  responsive resize focus` in web and `dark light glass surface shadow
  contrast` in style. Selected consistent elevation, subtle glass borders,
  stable visual hierarchy, explicit focus/resize affordances, and independent
  light/dark evidence. Rejected large clipped elevation, decorative animation,
  a new visual style, a larger transparent window, identity-coordinate changes
  and hidden resize handles. Two attempted unsupported search domains failed
  and are not treated as skill evidence.
- The supplied long-form article is advisory reference material, not a new hard
  requirement. Its useful product questions are already represented by the
  long-term charter's local-first memory, permission, personality, degraded-mode
  and first-playable-value work. This round does not turn suggested libraries,
  architecture or numerical claims into commitments.

### Decision And Planned Falsification

- Preserve the existing native surface, border, internal highlight and exact
  identity asset. Give native compact and expanded projections a bounded
  elevation token whose alpha reaches transparent before the `8px` hit edge;
  do not change the web projection or window geometry to hide the defect.
- Add a whole-window PNG alpha-frame assertion for compact minimum/default/
  resized/maximum sizes and expanded light/dark themes. Exclude only the exact
  visible southeast resize affordance. The outer frame must not contain a
  clipped continuous ring.
- Mutation negative control: temporarily restore the legacy native outer shadow
  in the live renderer and prove the new alpha-frame assertion rejects it. A
  DOM-count, CSS-regex or inner-element screenshot is insufficient evidence.
- One-step horizon: remove the clipped rings without moving the identity or
  weakening direct manipulation. Ten-step horizon: apply the same complete-
  composition contract to imported Live2D/VRM adapters, multiple themes and
  packaged Windows/Linux/macOS transparent windows. Hundred-step horizon:
  presentation engines can change while one semantic identity, one visible
  contour, bounded elevation and platform-native hit geometry remain stable.
- Counterfactual: removing too much elevation could make the pet disappear on
  similarly colored desktops. Preserve a crisp theme-specific border and inset
  highlight, capture against transparency in both themes, and record real-
  desktop background diversity and user acceptance as residual evidence rather
  than reintroducing an unbounded glow.
- Planned checks: focused layout/static contracts, production build, current
  Electron CDP screenshots, full integer orb geometry range, complete-window
  edge alpha in both themes, old-shadow mutation, text fit, `git diff --check`,
  added-line secret scan and hostile diff review. Packaged cross-platform,
  varied desktop backgrounds, low-resource and real-user acceptance remain
  `blocked` unless separately proved.

### Result And Hostile Review

- `mock-tested`: native compact and expanded surfaces now override only their
  outer elevation. Compact light uses `0 2px 4px`, compact dark uses
  `0 1px 3px`, and expanded cards use bounded `0 2px 6px` elevation while
  retaining theme-specific borders and inset highlights. Web-hosted pet styles,
  the first-party identity asset, orb/card geometry and resize affordances are
  unchanged.
- `mock-tested`: the current Electron verifier checks the complete transparent
  BrowserWindow raster rather than only inner DOM. Compact minimum, resized and
  maximum states plus maximum light/dark and expanded light/dark states have no
  sampled outer-frame pixel above alpha 8 outside the exact southeast resize
  affordance. Temporarily restoring legacy compact `62px` and expanded `62px`
  shadows makes the verifier fail, so the new edge gate is not a false-positive
  DOM/style assertion.
- `mock-tested`: all 73 integer diameters remain a single uniformly transformed
  `72px` master. Complete-orb normalized raster RMSE is now
  `19.54/12.59/9.25` for minimum/resized/maximum and identity RMSE is
  `40.62/31.21/23.84`; exact center, scale, skew, intrinsic asset and normalized
  feature geometry assertions remain unchanged. The anti-alias tolerance moved
  from 18 to 20 only after candidate comparison showed bounded elevation was
  more stable than smaller or inset-only alternatives but changed the color-
  sensitive legacy metric; the independent alpha-frame gate now owns clipped
  elevation detection.
- A repeated run exposed one transient compositor frame immediately after 73
  native resizes. A 32-frame decoded-RGBA investigation found one stable hash
  after settle. The verifier now waits 240ms before declaring the state idle,
  then still requires zero animations and one exact hash across 16 frames/
  1800ms; injected infinite motion remains rejected.
- Visual review of `pet-collapsed-max-light-144x144.png`,
  `pet-collapsed-max-dark-144x144.png`, `pet-expanded-light-336x451.png` and
  `pet-expanded-dark-336x451.png` confirms the clipped concentric outer bands
  and enlarged-card ring are absent. The temporary three-wave identity remains
  unaccepted final character art.
- Final focused evidence: `npm run test:frontend` passed 113 tests,
  `npm run build` produced the current production bundle, `npm run
  test:delivery` passed 15 tests, `git diff --check` passed and the added-line
  credential-pattern scan found no match. The current Electron native verifier
  passed after a clean renderer reload and reports both
  `petTransparentEdgeVerified:true` and
  `petLegacyShadowMutationRejected:true`.
- Hostile scope review found no backend, device, permission, secret, installer
  or physical-output change. The user's next product correction supersedes the
  provisional top-level control-center IA and shallow waveform source shell;
  those are persisted as P0 `blocked` follow-up work, not claimed by this UI
  checkpoint.

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | unchanged | Pet behavior, movement, resizing and handoff contracts are unchanged |
| Safety | unchanged | No device or output path changed; STOP remains visible |
| Evidence integrity | improved | Complete-window alpha checks and two killed shadow mutations close the prior false positive |
| Installation | unchanged | No packaged or fresh-install run was performed |
| Compatibility | unchanged | Web rendering is untouched; packaged transparent windows remain unproved |
| UX | improved | Compact and expanded native states now present one stable visible contour |
| Performance | improved | Native shadow blur radii are substantially lower; no low-end measurement was run |
| Maintainability | improved | Native elevation is scoped to the native projection and guarded statically and by pixels |
| Observability | improved | Verifier reports transparent-edge and legacy-shadow rejection explicitly |
| Security | unchanged | No trust boundary or input surface changed |

Residual evidence is `blocked` for final character direction, varied real
desktop backgrounds, multi-display/DPI/restart, packaged macOS/Windows/Linux,
fresh install, low-resource and real-user acceptance. Roll back this round to
`79237cc`.

## 2026-08-09 Versioned Stop-All And Legacy First-Party Compatibility

Base commit and rollback point: `c4f0815` (`fix: bind development windows to
launcher instance`). The `GDDZ` worktree was clean at entry. Development Vite
and Electron belong to this worktree at `5174/9224`; the first-party historical
control panel on `127.0.0.1:3000` was inspected through read-only GET requests
only. No physical-device output or write request is authorized in this round.

### Before Action

- Latest-commit audit: `c4f0815` closes stale renderer ownership and keeps
  packaged single-instance behavior intact. It does not change device APIs, but
  its hostile review exposed a P0 predecessor contract: `HttpControlPanelClient`
  always posts `/api/device-watchdog/stop-all`, while the running historical
  first-party panel has no watchdog routes. `WatchdogClient` also accepts any
  object with `ok:true` or `success:true` as all-device stop confirmation.
- Reproducible baseline: read-only `/api/hello`, `/api/devices` and
  `/api/device-types/*/config` requests identify the historical first-party API.
  `POST /api/device-watchdog/stop-all` returns an HTML 404. Its available
  `/api/safety/emergency-stop` is not equivalent: it selects one device,
  reports missing/offline targets as `{ok:true, transport:'noop'}`, and cannot
  itself prove every registered actuator reached a safe readback. The current
  ten disconnected rows and visible zero fields are stale state, not same-run
  stop evidence.
- Root false assumption: route success was treated as physical-state evidence.
  Native stop acknowledgement, command dispatch, registry state, device
  readback freshness and stable all-safe state are distinct facts. A fallback
  that merely loops emergency-stop or capability routes would preserve the
  same false positive at larger scale.
- Sibling inventory: normal shutdown, emergency stop, watchdog failure,
  watchdog recovery, compensating stop after a fenced write, lease expiry,
  repeated signal close, empty/sensor-only registries, strength, shock, lock,
  CUNZHI combined output, YCY and DG-Lab virtual contracts, duplicate IDs,
  unknown capabilities, stale reports, partial route failure and output restart
  after an initial zero all consume the stop-all confirmation shape.
- Evidence drift: the current verification matrix references an unavailable
  control-panel provenance object for a watchdog route that is absent from all
  available first-party histories. This round must replace that implication
  with the exact versioned contract and current evidence; no missing Git object
  may remain a capability claim.

### Decision And Planned Falsification

- Preferred approach: keep all route knowledge in
  `backend/services/controlPanelClient.js`. Accept the native watchdog endpoint
  only when it returns a versioned all-safe contract. Enter a bounded legacy
  adapter only for a positively identified missing route plus historical
  first-party device-type and safety API shape. Cancel global generators, stop
  every known actuator, unlock lock devices, and require two fresh, distinct,
  all-safe per-device reports before returning the same versioned contract.
- Rejected alternative: modify `st-iot-bridge`. It is first-party reference
  material, but the current product boundary makes the independent main client
  replaceable and keeps this compatibility inside XiaoNian's sole adapter.
  Rejected alternative: accept `/api/safety/emergency-stop` directly. `noop`,
  one-device selection and stale registry data cannot prove stop-all.
- Fail closed for duplicate devices, malformed identity/config, disconnected
  actuators, unknown capabilities, unknown output-like data, missing or
  non-monotonic readback tokens, `noop`, partial stop, stale zero, first fresh
  nonzero state, restart after initial zero, registry change during the stop and
  an unversioned native success. Continue best-effort known stops before
  reporting an unknown-capability failure; never skip known outputs merely
  because another row is malformed.
- One-step horizon: make stop confirmation truthful without changing transport
  ownership. Ten-step horizon: the independent main client implements the same
  native version and exposes transport-specific readback provenance for YCY and
  DG-Lab. Hundred-step horizon: new brands negotiate versioned capability and
  safe-state schemas instead of accumulating route-name heuristics.
- Counterfactual: strict freshness can block shutdown when old firmware reports
  slowly even after a real stop. That is safer than false confirmation, but the
  adapter must return exact missing evidence so a future native contract or
  device-specific report cadence can solve the block without weakening global
  semantics.
- Planned evidence: focused HTTP fixtures for native and historical shapes;
  timeout, partial failure, duplicate, unknown capability, stale cache,
  disconnected/noop and restart-race tests; lifecycle tests that reject bare
  `{ok:true}`; isolated native acceptance with explicit final-zero contract;
  three mutation negative controls; full backend/Electron/delivery tests,
  build, secret scan, `git diff --check` and hostile diff review. All hardware
  acceptance remains `blocked` and no live POST is permitted.

### Result And Hostile Review

- `implemented`: global stop now uses `xiaonian.stop-all.v1`. A successful
  result must bind stopped-device rows to same-id all-safe readbacks, include a
  per-device token and a current bounded observation time, and keep skipped
  devices disjoint. Only an explicitly non-output device may be skipped. Bare
  `{ok:true}`, stale/future observations, missing tokens, skipped actuators and
  ordinary channel-stop acknowledgements cannot reopen output.
- `mock-tested`: when the native route is an explicit JSON or HTML 404, the
  production adapter first identifies the historical first-party device-type
  and safety API. It then cancels persistent generators, issues every known
  strength/shock/lock/CUNZHI/YCY/DG-Lab safe action, requires two distinct fresh
  safe reports per actuator and rechecks the complete stable registry. Lock
  safety is open; CUNZHI requires `game_mode=0`; YCY requires zero speed/mode/
  audio intensity with inactive pattern/audio; DG-Lab requires zero strength,
  zero temporary strength and empty stopped pulse queues.
- Hostile review found and closed three additional false-confirmation paths:
  malformed row capability lists were previously ignored, capability order was
  compared as presentation rather than a set, and read-only YCY/DG-Lab/CUNZHI
  capabilities could claim output-shaped data. Nested `noop`, missing required
  safe fields and output that restarts after the two detail reads are also
  rejected. Known safe actions still run best-effort before an incomplete
  result is returned.
- `mock-tested`: the legacy compatibility suite passes 28 tests and the full
  `npm test` chain passed across backend, frontend, SillyTavern, installer,
  Electron and delivery suites. `npm run build`, `npm run audit:prod` and
  `git diff --check` passed; the production dependency audit found zero
  vulnerabilities. An initial full-backend run exposed a fixed-duration test
  sleep that could read YCY mode before its queued auto-stop under suite load;
  bounded polling now fails only if final zero is not reached.
- Eight isolated mutation controls were killed: weakening native version checks,
  accepting nested/top-level `noop`, accepting non-monotonic reports, removing
  the observation-time window, letting read-only brand capabilities claim
  output, ignoring malformed row capabilities, allowing an actuator in
  `skipped`, and letting read-only CUNZHI claim `game_mode` each made its guarded
  test fail. All mutation trees were removed after the run.
- `blocked`: no request was posted to the live first-party panel and no physical
  device was touched. Its currently visible rows are disconnected and cannot
  produce this round's two fresh reports. Real connected YCY/DG-Lab/CUNZHI/
  lock/strength/shock execution, firmware report cadence, restart/soak,
  fresh-install and same-run physical command/readback/auto-stop/final-zero
  evidence remain required. Strict legacy negotiation may therefore block exit
  on old or slow firmware; that is an explicit safe failure, not readiness.

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Native and historical first-party stop paths share one explicit contract |
| Safety | improved | Unknown, stale, partial, disconnected, noop and restarted output fail closed |
| Evidence integrity | improved | Fresh tokens, stable registry checks and eight killed mutations reject shape-only success |
| Installation | unchanged | No clean install or packaged shutdown was executed in this round |
| Compatibility | improved | Historical route shape is adapted without moving device transport into XiaoNian |
| UX | unchanged | This checkpoint changes shutdown truthfulness, not a visible surface |
| Performance | unknown | Bounded polling is tested functionally but not measured on slow real firmware |
| Maintainability | improved | One versioned contract separates channel acknowledgement from global stop proof |
| Observability | improved | Incomplete results identify registry, action, freshness and safe-field failures |
| Security | improved | Malformed identities, nested noop markers and unknown output schemas are rejected |

## 2026-08-09 Development Runtime Ownership And Stale Renderer Defense

Base commit and rollback point: `810f731` (`feat: add safe installed workspace
activation`). The `GDDZ` worktree was clean at entry. The current development
runtime belongs to this repository at `5174/9224`; no physical-device output is
authorized or performed.

### Before Action

- The user still saw the retired face and changing eye spacing even though
  current source, current CDP screenshots and current OS-window screenshots
  contain only the three-wave first-party placeholder and no eye DOM. This
  invalidates source-only and test-output-only closure: the exact window visible
  to the user can be stale while every current-worktree test is green.
- Reproduction exposed the ownership failure. Sending `SIGTERM` and `SIGINT` to
  the old development launcher stopped its Vite child but left its Electron
  primary alive. A later launcher could start a fresh Vite, launch a secondary
  Electron that lost the single-instance lock and exited successfully, then
  stop the fresh Vite. The old primary remained visible with its cached renderer.
  Thus “launcher exited cleanly” falsely implied “new code owns the windows.”
- Latest-commit audit: `810f731` correctly adds a strict installed-client
  navigation contract but does not identify development-runtime ownership. Its
  second instance correctly avoids a second backend/window, yet exits through
  ordinary `app.quit()` with no machine-readable distinction between a normal
  user close and rejection by an older primary. Vite readiness checks product
  title and root only, so a same-product process can satisfy them.
- Sibling paths are plain `npm run dev`, `electron:debug`, occupied `5174`,
  occupied CDP ports, an old primary with no Vite server, simultaneous launcher
  starts, normal user quit, launcher SIGINT/SIGTERM, backend close delay/failure,
  packaged secondary-instance handoff and future multi-worktree development.
  Packaged single-instance behavior must stay normal and must not inherit a
  development-only failure exit.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`, interaction/performance/
  responsive rules, repository `AGENTS.md`, roadmap, requirements charter and
  verification matrix; ran `desktop floating companion avatar resize preserve
  aspect ratio draggable window boundary visual stability`. Selected stable
  identity, no decorative motion and exact deployed-artifact inspection;
  rejected another eye-coordinate adjustment because current windows have no
  eyes and the defect is runtime provenance, not geometry.

### Decision And Planned Falsification

- Give each launcher a random non-secret instance id, pass it only to the Vite
  child and require the served XiaoNian document to return that exact hidden
  instance marker before Electron starts. A title/app-root match from another
  same-product server is no longer readiness evidence. Keep strict port binding.
- Give a development secondary Electron a dedicated nonzero exit code before
  any backend or window exists. The launcher must translate it into an explicit
  stale/competing-primary failure and stop only its owned Vite child. Packaged
  secondary launches keep ordinary handoff/quit semantics.
- Register Electron-main SIGINT/SIGTERM handlers that call `app.quit()` so the
  existing bounded safe-close lifecycle runs. Do not add automatic force-kill;
  a failed safety close must remain observable rather than being bypassed.
- One-step horizon: eliminate false successful restarts and prove current OS
  screenshots match current source. Ten-step horizon: expose a non-sensitive
  diagnostics build/runtime identity and add restart/reload/multi-worktree
  acceptance. Hundred-step horizon: signed installed builds use versioned
  provenance, update channels and migration state without letting stale copies
  claim current evidence.
- Counterfactual and pre-mortem: a hidden marker may be omitted in production,
  a malicious same-user process may replay it, or a dedicated secondary exit may
  be mistaken for an app crash. Limit the marker to development, generate it
  per launch, require exact equality, keep strict port ownership, use a distinct
  exit code/message, and never call this an authentication boundary.
- Planned adversarial evidence: reject a XiaoNian-looking page with missing or
  wrong instance id; accept only the exact id; reject unsafe ids from the Vite
  environment; prove development lock rejection uses the distinct exit while
  packaged rejection still quits normally; prove both process signals request
  `app.quit`; mutate away the instance comparison and secondary exit distinction
  in isolated copies; restart twice and verify the second launcher fails loudly
  instead of replacing or reusing the current windows. Run focused Electron
  tests, build, native screenshot/CDP checks, full tests, secret scan and diff
  review before checkpoint.

### Result And Hostile Review

- `mock-tested`: every development launcher now generates a UUID v4 that is
  available only to its Vite child. Vite returns the marker in
  `X-XiaoNian-Dev-Instance`, and readiness requires the exact current marker in
  addition to the XiaoNian document contract. Missing, wrong, malformed and
  header-injection-shaped markers fail closed. This is development provenance,
  not an authentication claim.
- `mock-tested`: a development Electron process that loses the single-instance
  lock exits with dedicated code `75`; the launcher reports that another
  XiaoNian process owns the development windows and cleans up its own Vite.
  Packaged second-instance handoff retains ordinary `app.quit()` behavior and
  never starts a duplicate backend or renderer.
- `mock-tested`: Electron main handles both `SIGINT` and `SIGTERM` through the
  existing retryable `app.quit()` safety lifecycle. The launcher forwards every
  repeated signal to children that have not actually exited, even after Node has
  set `child.killed`; it never force-kills a process whose safe stop is unproved.
- Live competing-process falsification left the old Electron primary running
  without Vite, started a new launcher-owned Vite and proved the secondary
  Electron exits through the conflict path instead of reusing the old window.
  A separate zero-device virtual control-panel fixture proved a live launcher
  `SIGTERM` closes Electron, Vite and the launcher with exit code zero. Neither
  run touched a physical device or authorized nonzero output.
- `mock-tested`: focused Electron coverage passed 60 tests, the full `npm test`
  command and production build exited zero, and the current Electron native
  verifier passed. Native evidence covers all 73 integer orb diameters from
  `56..128px`, zero identity animations, one pixel hash across 16 frames/1800ms,
  light/dark expanded cards, full top/left reach, orb/card resize and exact
  pet-to-workspace navigation. Current CDP inspection reports zero eye elements
  and zero animations. Current OS-level captures are
  `/Users/apple/Documents/截图录屏/screenshot-2026-08-09_10-58-38.png` and
  `/Users/apple/Documents/截图录屏/screenshot-2026-08-09_11-00-33.png`.
- Three isolated mutations were rejected: removing the Vite instance-marker
  comparison made the owned-document test fail; replacing development conflict
  exit with ordinary quit made lifecycle tests fail; restoring a
  `child.killed` signal short-circuit made the retry test fail. Temporary trees
  were deleted after evidence capture.
- Hostile review found one adjacent P0 integration gap. The first-party control
  panel currently running at `127.0.0.1:3000` returns valid hello and device
  documents but its source has no `/api/device-watchdog/stop-all` route. The ten
  read-only device rows were disconnected and visible output fields were zero,
  but that is not same-run stop confirmation. XiaoNian correctly rejects the
  HTML 404 as `CONTROL_PANEL_INVALID_RESPONSE` and refuses safe exit. Do not
  weaken response validation, infer stop success, or force-kill; the independent
  main client must implement or version-negotiate a provable stop-all contract.
- Residual risk: this contract distinguishes current local development launches,
  but does not prove signed package identity, OS update ownership, hostile
  same-user process isolation, multi-worktree port allocation or installed
  restart behavior. Those remain in Unfinished and the verification matrix.

| Quality dimension | Assessment | Evidence |
| --- | --- | --- |
| Functionality | improved | Stale or competing development windows can no longer look like a successful restart |
| Safety | improved | Signals use retryable safe quit and no force-kill or malformed-response success path was added |
| Evidence integrity | improved | Per-launch provenance, live conflict reproduction, OS capture and three mutation controls bind evidence to the current runtime |
| Installation | unchanged | Installed package restart and protocol dispatch were not exercised |
| Compatibility | improved | Packaged second-instance semantics remain unchanged; legacy port-3000 stop-all compatibility is explicitly `blocked` |
| UX | improved | The user no longer has to infer whether a visible old pet belongs to the current source; conflict exits are explicit |
| Performance | unchanged | One header comparison and UUID generation are development-only and no production hot path changed |
| Maintainability | improved | One shared exit-code module and one launcher-owned readiness contract replace implicit process interpretation |
| Observability | improved | Competing-primary failure is machine-readable and translated into a specific operator message |
| Security | improved | Readiness rejects lookalike services and unsafe marker values; the marker is explicitly not treated as authentication |

## 2026-08-09 Installed Client Activation Contract

Base commit and rollback point: `26491c4` (`fix: retire unstable pet face
placeholder`). The `GDDZ` worktree was clean at entry, and the restarted Vite
and Electron processes were serving this commit at `5174/9224`. No physical-
device output is authorized or performed.

### Before Action

- Latest-commit audit: the placeholder reset changed only character
  presentation, pet CSS, visual verification and planning evidence. It did not
  alter Electron activation, navigation authority, device commands or package
  registration. Its remaining final-art block is independent and stays in
  Unfinished. The current Electron lifecycle has a pet-renderer-only IPC allowlist
  for three waveform destinations, but `second-instance` only focuses the main
  window, `open-url` is absent, startup arguments are ignored and `package.json`
  declares no `xiaonian` protocol.
- Root risk and false assumption: a development Vite URL or an internal pet IPC
  is not an installed-client activation contract. Passing an external URL or its
  query object directly to the renderer would let untrusted callers smuggle
  device identifiers, commands, permissions, credentials or arbitrary views.
  Sending before Vue mounts can also lose an otherwise valid activation while
  tests still pass by inspecting only focus calls.
- Sibling paths are cold startup, Windows/Linux `second-instance`, macOS
  `open-url`, hidden/minimized/destroyed/recreated main windows, renderer reload,
  backend or renderer startup failure, repeated/malformed/oversized URLs,
  packaged protocol registration, SillyTavern fallback, and later website,
  browser-extension and command-palette launchers. Pet IPC remains an internal
  caller with its existing sender guard.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`, the navigation and recovery
  sections of `references/quick-reference.md`, repository `AGENTS.md`, roadmap,
  requirements charter, capability-responsibility audit and verification
  matrix. The UX search `desktop deep link workspace navigation preserve context
  recovery visible status` selected deep-linkable state and explicit recovery;
  irrelevant form and stacking results were rejected. The current slice changes
  no visual styling: it preserves the existing unified workspace and its source
  context rather than adding a launcher page, modal or duplicate editor.
- Local installed dependency references confirm Electron 39 exposes
  `setAsDefaultProtocolClient`, while Electron Builder 26 accepts `protocols`
  declarations and requires a macOS `open-url` handler. Registration is never
  attempted by this development build; packaged registration and installed OS
  dispatch remain distinct evidence gates.

### Decision And Planned Falsification

- Accept only `xiaonian://open/workspace?source=library|ycy|dglab`. Require the
  exact scheme, host, path and one query field; reject credentials, ports,
  fragments, duplicate/extra fields, malformed encoding, excessive length and
  multiple protocol arguments. Convert accepted input immediately into the same
  fixed plain navigation objects used by the pet. Never forward or log the raw
  external URL.
- Register startup, `second-instance` and `open-url` before app readiness. A
  main-renderer-ready IPC, guarded to the actual main `webContents`, drains at
  most eight sanitized pending targets after the desktop listener exists. Queue
  overflow drops the oldest navigation only; it cannot expand authority because
  all entries are fixed target objects. Valid activation focuses/restores the
  main window but never changes settings, permissions, device selection or
  output.
- Add Electron Builder protocol metadata and packaged runtime registration.
  Keep development registration disabled to avoid silently taking ownership of
  the developer machine's URL scheme. Keep the current SillyTavern YCY/DG-Lab
  editors until a packaged fresh-install matrix proves installed activation,
  unavailable-client recovery and return-to-task behavior.
- One-step horizon: parser, lifecycle queue, renderer-ready handshake and unit
  contracts. Ten-step horizon: website/Tavern links, install detection,
  unavailable-client recovery, signed packages and removal of duplicate Tavern
  editors only after fallback proof. Hundred-step horizon: one versioned
  capability-navigation grammar can serve desktop/mobile/platform shells without
  becoming a command, secret or permission transport.
- Counterfactual and pre-mortem: the custom protocol may be hijacked by another
  installation, OS argument shapes can differ, registration can report success
  without a working installer, renderer reload can lose readiness, or a flood
  can starve current intent. Keep registration status separate from activation
  proof, parse every event independently, use a bounded queue and readiness
  generation, preserve fallback editors and require real installed package
  evidence before convergence.
- Planned adversarial evidence: parser tables for authority/path/query/encoding/
  secret/command abuse; cold, warm, macOS, minimized, pre-ready, reload and queue-
  overflow lifecycle tests; sender-guard and preload tests; package-contract
  checks; a live second-instance activation into each source; mutation controls
  for source allowlisting and readiness; full tests/build, secret scan, hostile
  diff review and verification-matrix update before a non-amended checkpoint.

### Result And Hostile Review

- `mock-tested`: `electron/protocolActivation.js` accepts only the three exact
  public URLs `xiaonian://open/workspace?source=library|ycy|dglab` and converts
  them to frozen `{ view: 'workspace', section: 'waveform', source }` targets.
  Malformed case, whitespace, encoding, authority, credentials, ports,
  fragments, duplicate or extra query values, oversized values, commands,
  device identifiers and multiple protocol arguments are rejected without
  forwarding or logging the raw URL.
- `mock-tested`: startup argv, Windows/Linux `second-instance` and macOS
  `open-url` feed the same parser. A main-renderer-ready handshake guarded to
  the current main `webContents` prevents pre-mount loss, resets on reload and
  drains a newest-eight bounded queue. Valid activation restores and focuses
  the existing main window; pet IPC retains its independent sender guard.
  Development builds never register the machine-wide scheme. Packaged builds
  declare Electron Builder protocol metadata and report sanitized registration
  failure without treating registration as dispatch proof.
- `mock-tested`: after restarting the current-worktree Electron process, live
  second-instance launches entered `library`, `ycy` and `dglab` in the one
  native waveform workspace. URLs carrying `deviceId`, a control command or two
  simultaneous destinations left the current `dglab` source and visible zero
  outputs unchanged. `output/playwright/native-desktop/main-protocol-dglab-live.png`
  records the final accepted source. This is current development-runtime
  evidence, not installed OS protocol evidence.
- `mock-tested`: focused activation/lifecycle/preload/main/layout coverage
  passed 73 tests; the full `npm test` gate, production frontend build,
  `git diff --check` and current Electron native verifier passed. The native
  verifier also reconfirmed all 73 orb diameters, idle-pixel stability, both
  expanded themes and pet-to-workspace handoff after the process restart. An
  isolated source-set widening mutation and an isolated renderer-ready-guard
  removal each made their tests fail, so the two principal false-positive
  paths are covered.
- Hostile review found no route from an activation URL to credentials,
  permission, device selection or command execution. Remaining risks are OS-
  specific argv shapes, scheme hijacking, stale/competing installs, signing,
  registration-vs-dispatch mismatch, unavailable-client recovery and return-
  to-task behavior. SillyTavern therefore retains its YCY/DG-Lab editors.
  Packaged macOS/Windows/Linux registration, fresh-install dispatch and website/
  Tavern fallback remain `blocked` and cannot be summarized as ready.

Quality dimensions: functionality `improved` by adding one bounded installed-
client navigation contract; safety `improved` by making the external grammar
incapable of carrying commands or authority; evidence integrity `improved`
through live second-instance and mutation evidence; installation `unknown`;
compatibility `improved` in lifecycle mocks and current macOS development
runtime but `unknown` for packaged OS dispatch; UX `improved` by preserving one
workspace and source context; performance `unchanged`; maintainability
`improved` through one parser and one target map; observability `improved`
through sanitized registration failure while scheme ownership remains
unobservable in development; security `improved` through exact parsing, sender
guards and bounded queueing. Roll back this round to `26491c4`; every residual
returns to Unfinished.

## 2026-08-09 Native Pet Placeholder Architecture Reset

Base commit and rollback point: `1aff1d5` (`fix: lock native pet visual
composition`). The `GDDZ` worktree was clean at entry. The current Vite and
Electron processes belong to this repository; the exact native pet renderer is
reachable at `127.0.0.1:5174/?surface=pet&host=native` through CDP `9224`. No
physical-device output is authorized or performed.

### Before Action

- The user reports that the floating orb eye-spacing defect remains after the
  latest checkpoint. This is the fourth rejected round around the same
  hand-built face (`caeb1e4`, `0da66cf`, `8a93bdb`, `1aff1d5`), so another
  coordinate or CSS adjustment is blocked by the three-failed-hypothesis rule.
  The architecture and evidence target must be reassessed.
- A fresh current-Electron capture at persisted `128px` diameter sampled 16
  frames over 3.75 seconds. The eye groups retain equal DOM geometry, but the
  avatar still runs an infinite `4.6s xnFloat` animation and moves vertically
  from approximately `-0.005px` to `-1.999px`; every orb screenshot has a
  different SHA-256 prefix. The halo also has an infinite decorative drift.
  Therefore the previous `0` eye-gap drift claim proves only relative vector
  coordinates, not idle visual-pixel stability or user acceptance.
- Latest-commit audit: `1aff1d5` correctly unified compact-orb scaling and
  removed independent eye blinking, but retained the unapproved temporary face,
  retained permanent decorative movement and tested semantic SVG parts instead
  of the exact perceived output. It also preserved subjective acceptance as
  `blocked`, which was correct. No first-party character artwork exists in
  `main` or repository assets; the only approved visual identity is
  `assets/app-icon.svg/png/ico`.
- Sibling paths are compact minimum/default/intermediate/maximum sizes,
  appearance/theme/performance/motion settings, the expanded-card header,
  web-host previews, role-card future identities, high-DPI rasterization,
  persisted layouts, reduced motion and later static/Live2D/VRM adapters. The
  installed-client activation and SillyTavern editor-convergence work remains
  queued and is not silently dropped by this redirected UI round.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, `references/pro-rules.md`, repository
  `AGENTS.md`, roadmap, charter, managed ledger and verification matrix. Ran
  `desktop companion avatar visual proportion scaling consistency animation`
  in the UX database and `desktop companion native floating assistant` against
  the Vue stack. The UX search selected proportional image scaling,
  reduced-motion support and avoidance of continuous decorative animation; the
  Vue query returned no match, so no fabricated stack recommendation is used.
  Selected one approved visual asset, pixel-stable idle rendering, one visual
  parent and meaningful state-only future motion. Rejected a fifth hand-tuned
  facial layout, another coordinate-only assertion, permanent idle motion,
  generated replacement character art without product direction and a named
  Live2D/VRM dependency before the presentation contract exists.

### Decision And Planned Falsification

- Retire the unaccepted hand-drawn face as the default placeholder and render
  the repository's existing first-party XiaoNian app icon through the same
  presentation component. Keep the component boundary so a reviewed character,
  role-card portrait, Live2D or VRM adapter can replace the placeholder without
  changing pet geometry, permissions or product state.
- Remove idle `xnFloat` and halo drift from the placeholder. Motion may return
  only as an explicit semantic state with a bounded start/stop lifecycle and an
  independently reviewed animation contract. Static identity does not imply
  the future companion lacks expressions.
- One-step horizon: replace the visual asset, preserve compact/card dimensions,
  and require exact live idle pixels to remain unchanged. Ten-step horizon:
  add a presentation adapter with declared asset type, viewport, expression,
  lip/gaze, input, lifecycle and low-resource capabilities. Hundred-step
  horizon: imported character engines remain replaceable across desktop,
  mobile and embedded renderers while identity, memory, consent and device
  authority stay in the domain core.
- Counterfactual and pre-mortem: the app icon may feel too application-like for
  a final companion, a compiled asset path may fail in packaged builds, circular
  clipping may hide the mark, or appearance settings may misleadingly imply a
  character palette. Treat it explicitly as a stable placeholder, verify the
  production Vite asset, light/dark compact and expanded renderers, preserve
  role/pet preferences without claiming final art, and keep real-user visual
  acceptance `blocked` until the user accepts the result or supplies/selects a
  character direction.
- Planned adversarial evidence: static contracts reject eye/face geometry and
  any infinite placeholder animation; the real Electron verifier records
  repeated live orb screenshots without disabling animations and requires one
  unique hash; minimum/default/every integer/maximum size composition, expanded
  header, themes and web-host presentation remain covered. Mutation controls
  must prove a restored idle transform or a reintroduced hand-built face fails.
  Run focused frontend tests, production build, native Electron verifier,
  applicable pet browser matrices, `git diff --check`, hostile diff review and
  the full repository gate before a non-amended checkpoint.

### Result And Hostile Review

- `mock-tested`: `XiaoNianAvatar.vue` no longer owns facial geometry. It imports
  the repository's first-party `assets/app-icon.svg` as one image, keeps its
  aspect ratio and remains the presentation boundary for later reviewed static,
  Live2D, VRM or role-card renderers. The compact and expanded surfaces consume
  the same component without moving identity, memory, consent or device-control
  authority into the renderer.
- `mock-tested`: the native placeholder exposes no idle CSS or Web Animations.
  Motion preferences now affect only bounded panel/toast transitions; `soft`
  lengthens that bounded transition and `still` removes it. The Electron gate
  sampled 16 complete-orb frames over `1800ms` and observed one unique pixel
  hash; a temporary infinite identity-translation mutation failed the gate.
  A second temporary source mutation reintroduced an SVG eye marker and made
  the focused layout suite fail at `29/30`; restoring the source returned it to
  `30/30`. Static contracts therefore reject the retired face/eye DOM as well
  as infinite placeholder animations.
- `mock-tested`: the real Electron verifier covered every integer orb diameter
  from `56..128px`, the canonical `72x72` visual master, identity sizes
  `40.44/52/72.22/92.44px`, the bounded `38px` expanded identity, both expanded
  themes, compact drag, edge reach, direct orb resize, card-boundary resize and
  the pet-to-main waveform handoff. It rejected both the former fixed-inset
  composition and a missing-master-scale mutation. Current screenshots under
  `output/playwright/native-desktop/` visibly contain the three-wave brand mark,
  so a renderer still showing the retired eyes is stale and is not current-worktree
  evidence.
- Fresh current-worktree checks passed: the focused layout contract passed 30
  tests; `npm run test:frontend` passed 113; `npm run build` completed; the
  pet-preference and role-card production-browser matrices each covered six
  widths in both themes plus their workflow, resize/zoom and hostile-host cases;
  and the full `npm test` gate passed 451 tests. `git diff --check` passed. These
  are `mock-tested` development-runtime results, not packaged or fresh-install
  evidence.
- Hostile diff review found no remaining face-part selector, coordinate,
  independent identity transform or permanent halo/avatar animation in the
  current implementation. The image asset can still look too application-like,
  appearance variants do not yet provide real character art, and a long-lived
  development process did leave the user looking at a stale pre-HMR renderer.
  The old Vite process had stopped while its Electron renderer remained alive;
  the complete development process was terminated, restarted from this worktree
  and the native identity gate passed again before preview. Future packaged
  builds still need an explicit build/version identity in diagnostics.
- The 178-line user-provided fusion article was reviewed as advisory material.
  The durable plan now keeps companion-first identity, device-as-optional-
  capability degradation, layered local-first memory, provider-neutral
  inference, personality consistency, explicit/revocable authorization and
  conservative low-confidence behavior. Its narrative examples do not authorize
  implicit sensitive output, and its named libraries, models, process split and
  numerical latency claims remain candidates requiring falsifiable comparison.
- `blocked`: replacing an unacceptable face with the brand mark resolves the
  deforming-eye implementation class but does not constitute accepted final
  companion art. Character direction, expressions, gaze/lip contracts, imported
  engines, packaged asset loading, multi-display/DPI/restart, low-resource and
  real-user acceptance remain in Unfinished. No physical-device output was
  authorized or performed.

Quality dimensions: functionality `improved` by removing the rejected facial
renderer while preserving all pet geometry and handoffs; safety `unchanged`;
evidence integrity `improved` by testing complete idle pixels and retaining
subjective acceptance as `blocked`; installation `unknown`; compatibility
`improved` for the current macOS Electron and browser matrices but `unknown`
outside them; UX `improved` by eliminating the visibly unstable face and idle
drift while final character quality remains `blocked`; performance `improved`
slightly by removing permanent animation; maintainability `improved` through
one first-party asset and a stable adapter boundary; observability `improved`
through full-size, mutation and idle-frame evidence but still lacks packaged
build identity; security `unchanged`. Roll back this round to `1aff1d5`; every
residual remains in Unfinished.

## 2026-08-09 Native Pet Single-Master Composition Repair

Base commit and rollback point: `7ceaed1` (`fix: preserve pet orb composition
while resizing`). The `GDDZ` worktree was clean at entry. The running Vite and
Electron processes were started from this repository and the native pet page at
`127.0.0.1:5174/?surface=pet&host=native` is reachable through CDP `9224`. No
physical-device output is authorized or performed.

### Before Action

- The user reports that the floating orb's eye spacing still visibly changes.
  This invalidates the prior visual-acceptance claim even though its normalized
  geometry checks were green. A fresh live Electron probe confirms that the eye
  centers are `10.74/13.81/18.42/24.55px` apart at orb diameters
  `56/72/96/128px`. The ratio stays near `19.18%` of the orb, but the renderer
  separately recomputes window size, orb surface, avatar size, fixed-pixel
  border, halo, shadow and filter. The test proved only one ratio, not that the
  user sees one stable icon composition while dragging.
- Root cause and false assumption: `7ceaed1` replaced one avatar-sizing formula
  with another and treated normalized SVG feature coordinates as the complete
  product contract. It did not create a single visual master for the orb, and
  its saved screenshots predated the final checkpoint. Green geometry therefore
  overclaimed real visual acceptance.
- Sibling paths include compact minimum/default/intermediate/maximum sizes,
  live pointer and keyboard resizing, all appearance/performance/motion modes,
  light/dark themes, reduced motion, persistence and future static/Live2D/VRM
  presentation adapters. Expanded-card identity remains a separate fixed header
  projection and must not inherit compact-orb scaling.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, `references/pro-rules.md`, the repository
  `AGENTS.md`, product roadmap, requirements charter, verification matrix and
  desktop information-responsibility rules. Searched `stable visual composition
  scalable mascot icon no layout shift transform` and `animation transform
  scale performance reduced motion` in the UX rules. Selected one stable visual
  parent, fixed aspect ratio, transform-only scaling, reduced-motion support and
  exact deployed Electron inspection. Rejected another per-size formula,
  breakpoint-specific facial tuning, font shrinking or a new decorative style.

### Decision And Planned Falsification

- Render the native compact orb from one canonical `72x72` visual master. The
  native button remains the exact variable-size hit target, while the complete
  surface, border, halo and immutable `52x52` avatar are descendants of one
  uniformly transformed visual parent. Web-host pill and expanded-card layouts
  remain independent projections.
- One-step horizon: add the visual parent and prove its internal layout geometry
  is fixed while its one uniform transform follows every allowed diameter.
  Ten-step horizon: presentation adapters implement an explicit canonical
  viewport contract instead of styling feature layers. Hundred-step horizon:
  native and future platform renderers can replace the placeholder artwork
  without changing resize, persistence, identity or safety contracts.
- Counterfactual and pre-mortem: a transformed master may blur at fractional
  scales, accidentally shrink the pointer target, inherit web-pill styling,
  break dark/performance variants or combine with ambient facial transforms.
  Keep the outer hit box untransformed, inspect the master's layout and screen
  rectangles separately, compare normalized whole-orb rasters, cover themes and
  performance modes, and retain the live feature-center motion gate.
- Planned negative controls: replace the master transform with per-size avatar
  sizing and prove the contract fails; remove the master wrapper and prove the
  whole-orb raster/geometry gate fails. Run focused frontend contracts, build,
  real Electron continuous-resize checks and `git diff --check`. Packaged,
  non-macOS DPI, imported avatar and real-user acceptance remain `blocked`.

### Result And Hostile Review

- `mock-tested`: the native compact orb now keeps its variable-size outer
  button as the interaction target and renders the complete visible icon from
  one canonical `72x72` parent. Surface, border, halo and the fixed `52x52` SVG
  avatar receive the same uniform `--xn-orb-scale`; the master retains a fixed
  layout box and remains centered while the outer window changes size.
- `mock-tested`: independent eye deformation and `xnBlink` were removed from
  the placeholder. The current Electron verifier inspects all 73 integer orb
  diameters from `56..128px`, rejects the retired fixed-inset rule and a missing
  master-scale mutation, and samples 80 production-motion frames over `6320ms`.
  Whole-orb eye-gap and face-width ratios remain `19.184%` and `51.910%`;
  horizontal eye-gap drift and left/right eye-line offset are both `0`.
  Complete-orb normalized raster RMSE is `16.21/10.99/7.07` at the
  minimum/resized/maximum probes. These metrics expose raster variation but do
  not convert it into subjective visual acceptance.
- Sibling review found a stale browser verifier left behind when commit
  `1dda651` moved the complete YCY editor out of the pet. The verifier now opens
  the authoritative desktop waveform workspace through
  `?view=workspace&source=ycy` and still proves output-free microphone preview,
  second confirmation, bounded virtual A/C output with B remaining zero,
  permission denial, emergency stop, resize, zoom and final A/B/C zero. It no
  longer treats a removed pet editor as product evidence.
- Responsive sibling fixes preserve full navigation labels at desktop widths
  and use an intentional `控制` compact label at `<=900px`; phone header icon
  targets are `44x44px`. Long selected-device names use a shared compact
  brand/model projection while retaining the complete name in `title`; YCY
  select options retain their full names as titles and a short visible identity.
- Fresh current-worktree evidence: `npm test` passed 451 tests (backend 242,
  frontend 113, SillyTavern 30, installer 7, Electron 44 and delivery 15);
  `npm run build`, `npm run verify:native-desktop`,
  `npm run verify:pet-preferences:browser`,
  `npm run verify:role-cards:browser`,
  `npm run verify:ycy-audio:browser` and
  `npm run verify:waveform-workspace:browser` passed in this round. The browser
  matrices cover their recorded six widths, two themes, workflow states,
  keyboard/zoom checks and applicable resize paths. `git diff --check` passed;
  the added-line credential scan found no credential-shaped value.
- Hostile diff review found no native selector that lets appearance,
  performance or motion recompute feature geometry. Web-host pill and expanded
  card identity remain separate projections, the outer native hit target is not
  transformed, and dark/efficient styles target the visual master without
  restoring independent feature motion. Compact/full labels are mutually
  hidden by layout rather than clipped, and the complete accessible button name
  remains available from its visible label. No hardware, output route, safety
  policy, model, permission or transport behavior changed.
- `blocked`: the user's current report keeps subjective visual acceptance open.
  Fractional-scale antialiasing, non-macOS GPU/DPI behavior, packaged and fresh
  installs, imported avatar engines, multi-display/restart behavior, low-resource
  performance and real-user review remain unproved. Automated zero drift must
  not be reported as the user having accepted the icon.

Quality dimensions: functionality `improved` by one complete compact-icon
composition and repair of the stale YCY workflow verifier; safety `unchanged`;
evidence integrity `improved` by preserving subjective acceptance as blocked and
moving YCY evidence to its authoritative workspace; installation `unknown`;
compatibility `improved` for current responsive browser widths and `unknown`
outside current macOS Electron; UX `improved` by removing independent eye
deformation, preserving compact labels and 44px phone targets, while final icon
quality remains `blocked`; performance `unchanged` because the same lightweight
SVG and transform path remain; maintainability `improved` by one visual master
and shared compact device naming; observability `improved` by complete-orb,
continuous-size and long-motion metrics; security `unchanged`. Roll back this
round to `7ceaed1`; all residuals stay in Unfinished.

## 2026-08-09 Whole-Orb Avatar Proportion Repair

Base commit and rollback point: `1dda651` (`feat: unify native waveform
workspace`). The `GDDZ` worktree was clean at entry. Development Vite and the
real Electron pet renderer remain available at `127.0.0.1:5174` and CDP
`127.0.0.1:9224`. No physical-device output is authorized or performed.

### Before Action

- The user correctly reported that the compact pet's eye spacing still changes
  when the orb is resized. The existing SVG and animation checks proved that
  feature coordinates stay fixed inside the avatar viewport, but cropped the
  orb, border and surrounding clearance out of the comparison. They could pass
  while the complete icon visibly changed composition.
- A fresh real-Electron baseline at orb diameters `56/72/96/128px` measured
  avatar-to-orb ratios of `75.00/72.22/79.17/84.38%`, normalized eye gaps of
  `19.92/19.18/21.03/22.41%`, and normalized face widths of
  `53.91/51.91/56.90/60.64%`. The defect is reproducible and largest at the
  maximum size; baseline screenshots are under
  `output/playwright/native-desktop/pet-proportion-baseline-*.png`.
- Root cause and false assumption: `--xn-avatar-size: max(42px,
  calc(var(--xn-orb-diameter) - 20px))` combines a fixed minimum and fixed pixel
  inset with a variable orb diameter. The SVG scales uniformly, but the visual
  system the user sees does not. The prior verifier normalized the SVG alone,
  so its green result was a false positive for whole-icon stability.
- Sibling inventory: compact minimum/default/intermediate/maximum sizes,
  pointer and keyboard resizing, persisted diameter restoration, all appearance
  palettes, system/soft/still motion, reduced motion, high-DPI rasterization and
  future avatar presentation adapters share the whole-orb composition contract.
  The expanded-card identity is deliberately a separate fixed-size header
  projection and must not inherit compact-orb scaling.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md` and `references/pro-rules.md`; searched
  `desktop companion avatar proportional scaling animation visual stability
  resize` with `--domain ux`. Selected proportional image scaling, stable
  interaction geometry, reduced-motion retention, transform-only ambient
  motion and real deployed visual inspection. Rejected a new visual style,
  decorative animation or per-breakpoint feature tuning because each would
  preserve or distract from the proportionality defect.

### Decision And Planned Falsification

- Use one dimensionless avatar-to-orb ratio for every allowed compact diameter,
  preserving the accepted default composition while scaling its clearance,
  face and features together. Keep the existing immutable `64x64` SVG and
  rigid whole-avatar float/blink contracts.
- One-step horizon: repair one CSS sizing rule and add a whole-orb measurement,
  with rollback to `1dda651`. Ten-step horizon: every compact presentation
  adapter declares a viewport and safe-area ratio, while appearance and motion
  remain geometry-free. Hundred-step horizon: imported static, Live2D and VRM
  renderers use the same adapter-level framing contract across DPI and platform
  runtimes instead of inheriting CSS pixel exceptions.
- Counterfactual and pre-mortem: strict proportional scaling can make the
  smallest avatar less legible, subpixel rasterization can create tiny pixel
  differences, or a future selector can override only one size. The verifier
  must therefore check continuous allowed diameters in screen coordinates,
  retain raster and live-motion checks, inspect endpoint screenshots, and use a
  mutation negative control that restores the fixed `20px` inset and proves the
  new assertion fails.
- Planned evidence: add an orb-relative composition inspector covering avatar,
  face, eyes, cheeks and mouth; reject ratio drift across every integer diameter
  `56..128`; keep minimum/default/maximum screenshots and the complete animation
  sample; run focused frontend contracts, build, real Electron verification,
  `git diff --check` and hostile diff review. Fresh package, non-macOS DPI,
  imported avatar engines and real-user acceptance remain `blocked`.

### Result And Hostile Review

- `mock-tested`: the native compact avatar now uses
  `calc(var(--xn-orb-diameter) * 13 / 18)`. The accepted 72px composition remains
  a 52px avatar, while 56/96/128px orbs render approximately
  `40.44/69.33/92.44px`; border clearance, face and all marked features scale as
  one icon rather than keeping a fixed pixel inset.
- `mock-tested`: the real Electron verifier inspects avatar, face, ears, hair,
  eyes, cheeks and mouth relative to the complete visible orb at every integer
  diameter from `56` through `128`. All 73 samples stayed inside the `0.0006`
  normalized tolerance. The accepted 72px ratios are avatar `72.222%`, eye gap
  `19.184%` and face width `51.910%`.
- The negative control temporarily reintroduced the retired fixed `20px` inset
  in the live renderer; the whole-orb assertion rejected it before the style was
  removed and the production ratio restored. The existing independent rotation
  mutation, normalized raster comparison and 80-frame/`6320ms` animation gate
  also still pass. Current live motion reports zero horizontal eye-gap drift,
  zero left/right eye-line offset and maximum other feature-center drift around
  `1.6e-7`.
- Human inspection of current minimum/default/maximum and expanded light/dark
  Electron captures confirms the maximum orb no longer becomes a giant-head
  variant, the minimum remains recognizable, and the expanded identity stays a
  separate `38px` header element. The resize target remains a constant usable
  interaction affordance; it is intentionally not scaled as character artwork.
- Evidence: the focused 30-test frontend layout contract, production Vite
  build, real Electron native workflow and `git diff --check` pass. The full
  repository run passes 450 tests: backend 242, frontend 112, SillyTavern 30,
  installer 7, Electron 44 and delivery boundary 15. No physical device,
  output route, safety policy, model, permission or transport was changed.
- Hostile review found no selector that overrides native compact sizing by
  appearance, motion or breakpoint. The explicit browser-host pet selector
  remains a separate pill layout with a fixed 52px identity, and expanded mode
  remains fixed at 38px; neither claims native compact-orb proportionality.
  Remaining risks are non-macOS DPI/platform rasterization, imported avatar
  adapters, packaged/fresh-install behavior and real-user visual acceptance.

Quality dimensions: functionality `improved` by stable whole-orb resizing;
safety `unchanged`; evidence integrity `improved` by exposing and mutating the
previous false-positive boundary; installation `unknown`; compatibility
`unknown` outside current macOS Electron; UX `improved` by consistent character
framing; performance `unchanged` because the same SVG and transform path remain;
maintainability `improved` by one dimensionless frame rule; observability
`improved` by 73-sample orb-relative metrics; security `unchanged`. Roll back
this scoped repair to `1dda651`; every longer-term residual remains active.

## 2026-08-09 Unified Native Waveform Workspace

Base commit and rollback point: `8a93bdb` (`fix: stabilize live pet avatar
motion`). The `GDDZ` worktree was clean at entry. Development Vite and Electron
remain available at `127.0.0.1:5174` and CDP `127.0.0.1:9224`. No physical
device output is authorized or performed in this round.

### Before Action

- Latest-commit review: the avatar repair is isolated and keeps all waveform
  behavior unchanged, but the product still has no authoritative main-client
  waveform workflow. `WaveformStudio`, `YcyReplayStudio` and
  `DglabPulseReplayStudio` are three complete editors under the global pet's
  `LinkTab`; each separately imports or selects a source, previews it, maps a
  device, arms playback, plays and stops. The desktop shell exposes only
  `小念/控制中心/玩法/设置`, so a full production capability is trapped in the
  compact companion surface.
- The false product assumption is that implementation-source or brand
  differences justify separate user workflows. The shared user job is one
  waveform lifecycle; XiaoNian JSON/library/draft, DG-Lab `.pulse`, YCY event
  recordings and YCY microphone following are source adapters with distinct
  normalization semantics, not four navigation destinations. Keeping them in
  the pet also wrongly makes a global projection surface the primary editor.
- Depth inventory to preserve: generic search, recommendation, deterministic
  generation, JSON/`.pulse` import, metrics, low-intensity trial and feedback;
  YCY recording events, recent imports, timed pause and local-preview-before-
  device microphone following; DG-Lab channel/frame/frequency/intensity
  semantics and backend preview. Existing scheduler, watchdog, permission,
  confirmation, playback-handle and stop contracts remain authoritative.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md` and
  `references/quick-reference.md`; searched `dense desktop waveform timeline
  editor playback transport safety status`, `audio waveform editor data
  visualization desktop tool` and `time series waveform playback timeline`.
  Selected one task-oriented desktop workspace, visible wait/success/error
  feedback, line/area timeline presentation with accessible numeric fallback,
  always-reachable stop, contextual blockers and restrained data-dense layout.
  Rejected music-streaming dark styling, cyberpunk/HUD decoration, card-heavy
  dashboards and three editors placed side by side because they obscure task
  ownership or preserve duplication.

### Decision And Planned Falsification

- Add `工作区` as a first-class desktop destination and make `工作区 / 波形` the
  sole full editor. Its source switch changes the adapter inside one common
  task frame; it does not create brand/file-format pages. Preserve each existing
  source implementation in this slice while the shared frame owns source
  choice, source truth, contextual device/safety/model projection and global
  playback ownership. Follow-up normalization can then extract shared stages
  without deleting proven depth.
- Replace the pet's three full-editor entries with one concise projection that
  shows current waveform/audio/replay state, offers immediate stop through the
  existing emergency-stop path and deep-links to the exact main-client
  workspace. Add an allowlisted Electron IPC command; reject unknown targets,
  reject non-pet senders and never accept a URL from renderer input.
- One-step horizon: establish the authoritative destination and exact handoff
  with a rollback to `8a93bdb`. Ten-step horizon: extract normalized source,
  timeline, capability mapping, stale-preview invalidation, single ownership,
  history and recovery contracts while retaining all adapters. Hundred-step
  horizon: new brands, file formats, recommendation engines and platform-native
  companions inherit one capability/source interface rather than another full
  editor; migrations and plugin compatibility remain projections.
- Pre-mortem: a visually unified shell could merely hide three unrelated
  editors, deep links could be spoofed, playing one source could leave another
  source apparently available, or responsive navigation could hide STOP and
  source labels. Counterfactual: if source workflows prove irreducibly
  different, one workspace can become a confusing mode switch. The acceptance
  test therefore requires common lifecycle semantics plus source-specific
  depth and visible source identity; future evidence may split only an
  independently complete user job, not a format or brand.
- Planned falsification: static ownership contracts reject full editor imports
  from `LinkTab`, frontend tests require one desktop workspace and all four
  source adapters, Electron tests reject unknown targets and main-window
  callers, and a sender-guard negative control must fail when removed. Current
  runtime inspection covers empty/offline/error/playing projections, both
  themes, keyboard order, zoom and continuous responsive measurements. Full
  packaged, real-main-client, physical-device and real-user evidence remain
  `blocked`.

### Result

- `mock-tested`: the native shell now owns one top-level `工作区`; its waveform
  task keeps `图库与生成`, `YCY 音频与录制` and `DG-Lab Pulse` as source
  adapters inside one source/preview/mapping/playback frame. `KeepAlive`
  preserves in-progress adapter state, while device, control, safety, model,
  current session and repair actions remain beside the active editor.
- `mock-tested`: the pet no longer imports or renders any full waveform editor.
  Its `联动` tab shows the shared session summary, emergency stop and three exact
  handoffs. The Electron main process accepts only three symbolic targets from
  the pet renderer, rejects forged main-renderer and unknown-target calls, then
  focuses the main window and dispatches the normalized destination.
- `mock-tested`: generic playback, YCY replay, DG-Lab replay and live YCY audio
  now share one frontend ownership guard. Global stop clears all three replay
  handles/timers after backend acknowledgement. This does not alter the backend
  scheduler, watchdog, preview confirmation or automatic-stop contracts.
- Visual review found and repaired sibling defects outside the first green
  path: Chinese headings had clipped glyph boxes, compact telemetry rendered a
  raw `78.3394317626953`, a fixed mobile STOP covered editor commands, narrow
  navigation clipped `控制中心`, the embedded generic editor repeated the page
  title, and expanded pet chat left resized card space unused. Telemetry now has
  a tested bounded display formatter; mobile STOP occupies a dedicated grid
  row; 320px navigation keeps complete text and omits redundant icons; and the
  native pet thread expands to its card boundary.
- `mock-tested`: `npm run test:frontend` passed 112 tests. The current browser
  verifier passed all three sources at `320/375/768/1024/1440/1920` in both
  themes, continuous `320..1920` resizing in 40px increments, keyboard source
  order and a 1024px physical/819px effective-CSS 125% zoom case. It captures
  top, editor and bottom states at 320/375 and checks global plus workspace text
  boxes and mobile-STOP overlap. The live Electron verifier passed at
  `1180x800`, exercised the exact pet-to-DG-Lab handoff, direct orb/card resizing
  and filled expanded chat, and resampled 80 production-motion frames over
  `6320ms`: eye-gap and left/right eye-line drift remained exactly `0`.

### Hostile Review And Residual

- A stale Electron main process was deliberately not accepted as deep-link
  evidence: renderer reload could expose the new preload API while the old main
  process had no IPC handler. After a full development-process restart, the
  actual pet-to-main flow passed. Browser `body.style.zoom=1.25` was also
  rejected as false evidence because it necessarily expands a 1024px document
  to 1280px; the recorded test uses an honest effective CSS viewport instead.
- SillyTavern still owns complete YCY and DG-Lab JSON preview/play editors. It
  cannot yet use the Electron-only symbolic handoff, so cross-surface sole
  ownership is `blocked` pending a reviewed packaged-client activation contract
  with unavailable-client recovery. Until then the native desktop is the sole
  main-client editor, but the compatibility HUD remains a known duplicate.
- The common shell still hosts three existing adapter components rather than a
  normalized timeline model. Shared undo/version history, stale-preview
  invalidation, progress/readback and recovery must be extracted before the
  architecture can be called unified below the information layer.
- Quality dimensions: functionality, UX, maintainability and observability are
  `improved`; safety and security are `unchanged` with additional sender/target
  tests; evidence integrity is `improved`; installation and physical-device
  compatibility remain `unknown`; packaged platforms, fresh install, low-end
  performance, real-user acceptance and hardware readback remain `blocked`.

## 2026-08-09 Live Pet Avatar Motion Stability Repair

Base commit and rollback point: `0da66cf` (`fix: replace unstable pet avatar
geometry`). The `GDDZ` worktree was clean at entry. The current-worktree Vite
and Electron runtime was already running with CDP at `127.0.0.1:9224`; no
physical-device output is authorized or performed in this round.

### Before Action

- The user reported that eye spacing still changes. The previous checkpoint's
  fixed SVG coordinates and screenshots were insufficient because the native
  verifier set `prefers-reduced-motion: reduce` and its locator screenshots
  disabled animations. It therefore proved only static and resized geometry,
  while the actual compact pet still rotated from `-1deg` to `1deg` and blinked.
- A fresh 80-frame live Electron sample reproduced the defect. Normalized
  horizontal eye gap ranged from `0.261068` to `0.265625`; relative eye vertical
  offset ranged from `-0.004557` to `0.004556`. The SVG data remained fixed, but
  whole-avatar rotation changed the screen-space relationship users actually
  perceive. This is the false assumption: design coordinates were treated as
  equivalent to animated rendered geometry.
- Latest-commit decay risk: `0da66cf` asserted `getBBox()` values and normalized
  rasters only with animations disabled. Those tests can stay green while any
  later transform rotates, skews or non-uniformly scales the complete avatar.
  Compact minimum/default/maximum sizes, appearance palettes, expanded header
  identity, reduced motion and future presentation adapters share this defect
  class.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`, `quick-reference.md` and
  `pro-rules.md`; searched `desktop pet avatar icon stable geometry blink motion
  visual identity`, `desktop companion pet avatar compact control surface` and
  `icon animation transform stability reduced motion`. Selected purposeful
  motion, stable layout, reduced-motion support, SVG consistency and real
  deployed inspection. Rejected adding decorative motion, a new style system or
  static bitmap replacement because this round repairs identity stability inside
  the accepted XiaoNian language.
- Advisory-plan boundary remains unchanged after rereading the supplied article:
  it is a candidate-space input, not accepted architecture. The current durable
  plan already records identity/presentation separation, layered local-first
  memory, provider-neutral inference, auditable proactivity, device-unavailable
  fallback, explicit non-capability contracts and independent-main-client
  ownership. Named engines, state libraries, databases, models and fixed timing
  examples remain experiments rather than promises.

### Decision And Planned Falsification

- Keep the fixed `64x64` SVG and palette-only appearance variants. The compact
  identity may translate vertically as one rigid image, but must not rotate,
  skew or scale during ambient motion. Eye blinking may change eyelid height but
  may not move either eye center or alter the horizontal eye gap.
- Add a static contract rejecting rotation and scaling in `xnFloat`. More
  importantly, make the native verifier enable production motion, continuously
  sample beyond complete float and blink periods, and measure every
  `[data-feature]` center relative to the rendered avatar. Reject center drift,
  eye-gap drift and left/right vertical misalignment, then restore reduced
  motion before the existing resize and screenshot matrix. Directly seeking a
  paused CSS animation was rejected after a mutation probe showed Chromium could
  report changed progress while retaining the same rendered transform.
- Alternative rejected: loosen the existing raster tolerance or merely slow the
  rotation. Either keeps a known screen-space defect and again asks subjective
  review to find what automation was designed to miss. Removing all motion was
  also rejected because a small rigid vertical float preserves presence without
  recomposing the face.
- Counterfactual: a translation-only SVG can still look poor at small raster
  sizes, and future expression adapters may intentionally move features. Static
  size rasters and human screenshot review remain required; intentional
  expressions must declare a separate bounded composition contract instead of
  silently weakening the ambient-identity invariant.
- Planned evidence: focused layout contracts, live Electron animation matrix,
  current screenshots, build, `git diff --check`, changed-file secret scan and
  hostile diff review. Packaged platforms, GPU/display-scale variation,
  imported renderers and real-user acceptance remain `blocked`.

### Result

- `mock-tested`: `xnFloat` now performs only rigid vertical translation. It no
  longer rotates, skews or scales the avatar, while the existing blink and
  reduced-motion behavior remain available.
- `mock-tested`: the current Electron verifier enabled production motion and
  sampled 80 live frames across `6320ms`, covering complete float and blink
  periods. Normalized horizontal eye-gap drift and left/right eye vertical
  offset were both exactly `0`; the largest other feature-center drift was
  approximately `1.2e-7`, attributable to browser floating-point layout.
- Evidence-harness repair: the first deterministic seek implementation was not
  accepted. A hostile probe showed Chromium could report updated CSS animation
  progress while retaining the same rendered transform. The final gate samples
  elapsed live time. An injected accelerated version of the retired rotation
  produced eye-gap drift `0.004429` and eye-line range `0.008639`, so the current
  metric rejected the negative control and the temporary style was removed.
- Focused verification passed: 109 frontend tests, 43 Electron tests, 15
  delivery tests, production Vite build and the current live Electron CDP
  verifier. The verifier reports `petAvatarLiveMotionVerified:true` alongside
  the existing static raster, appearance, resize and expanded-card evidence.
  `node scripts/verify-delivery.js` also passed repository layout, device layer,
  package boundary, credentials and quality workflow checks. No physical-device
  command or output occurred.

### Hostile Review And Residual

- Static vector coordinates, disabled-animation screenshots and animation
  progress values are explicitly insufficient for motion acceptance. The live
  gate now measures screen-space relationships, and its mutation control proves
  it rejects the reported rotation class.
- Hostile review found that an early static regex crossed into the blink
  keyframes without rejecting axis-specific scales, and that a sampling failure
  could leave reduced-motion emulation unrestored. The final static check reads
  only the `xnFloat` declaration and rejects axis variants; the live check uses
  `finally`, temporarily selects repeatable `system` motion, derives coverage
  from reported CSS durations and restores the user's prior motion attribute.
- This repair intentionally permits eye-height change during a synchronized
  blink but forbids eye-center movement. Future intentional expression, gaze or
  lip animation needs a declared expression-specific bound and visual matrix;
  it cannot silently weaken the ambient identity invariant.
- `blocked`: packaged platform renderers, GPU/display-scale variation,
  multi-display movement, low-resource measurement, imported Live2D/VRM/assets
  and real-user visual acceptance remain unproved.

Quality dimensions: functionality `improved` by stable live avatar composition;
safety `unchanged` because device authority and output paths were untouched;
evidence integrity `improved` by replacing a false-positive static/seek model
with elapsed live sampling and a rejecting mutation; installation `unknown`;
compatibility `unknown` outside current macOS development Electron; UX
`improved`; performance `unchanged` without a resource benchmark;
maintainability `improved` by an explicit ambient-motion invariant;
observability `improved` through per-feature drift metrics; security
`unchanged`. Remaining unknowns stay in Unfinished and do not block this scoped
checkpoint.

## 2026-08-09 Pet Avatar False-Positive Repair

Base commit and rollback point: `caeb1e4` (`fix: stabilize native pet face
proportions`). The worktree was clean at entry. The existing Vite and Electron
development processes belong to this exact GDDZ worktree and expose CDP on
`127.0.0.1:9224`; an old build cannot explain the reported defect. No physical
device output is authorized or performed in this round.

### Before Action

- User acceptance overrides the previous automated conclusion: eye spacing and
  facial composition still look unstable when the orb is resized. Current live
  captures also reproduce the sibling defect previously reported by the user:
  expanded mode leaves a very large duplicate head in the upper-left while the
  adjacent header area is empty. The `caeb1e4` result is therefore not visual
  acceptance even though its geometry assertions passed.
- Latest-commit decay risk: `caeb1e4` converted independently positioned CSS
  features from pixels to `em` units and asserted normalized DOM boxes. That
  proves only that the same layout formula is recomputed proportionally. It does
  not prove a stable rasterized composition across pixel sizes, account for
  subpixel rounding and antialiasing, or detect that the expanded card reuses
  the persisted compact-orb diameter as a large decorative header. The test
  encoded the implementation and then accepted it.
- Current visual baseline: live Electron screenshots at `56`, `72`, `100` and
  `128px` orb diameters show different apparent eye weight and spacing despite
  matching normalized DOM metrics. `pet-expanded-336x451.png` shows the
  persisted `128px` orb occupying most of the first card row. This is an
  adjacent information-hierarchy defect, not a separate cosmetic request.
- Sibling inventory: compact minimum/default/maximum orb, compact motion and
  reduced-motion states, expanded top/bottom placement, persisted appearance
  variants, header actions, visible resize controls, 336px minimum card width,
  browser-hosted pet reuse and avatar presentation in future render adapters.
  Device control, output authority and transport ownership are unchanged.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`, `quick-reference.md` and
  `pro-rules.md`; searched `desktop floating companion avatar scalable icon
  stable geometry expanded popover information hierarchy`, `avatar mascot icon
  responsive scaling visual consistency`, and Vue `component scalable svg
  accessibility responsive state`. Selected a single SVG coordinate system,
  one consistent icon language, semantic buttons with synchronized ARIA,
  explicit reduced-motion handling, and stable hierarchy that gives identity a
  bounded header role. Rejected flat-design, claymorphism, hero and marketing
  recommendations because they conflict with XiaoNian's established restrained
  liquid-glass operational language.
- Continued-round UI evidence: reread the same current skill and references,
  then searched `desktop companion floating pet responsive header icon buttons
  touch targets stable avatar geometry` with `--domain ux`. Selected explicit
  44px phone hit targets, 8px separation, responsive overflow inspection,
  icon-only ARIA labels and reduced-motion preservation. Rejected the search
  result's generic mobile-first rewrite and haptics because this slice repairs
  an Electron companion plus a browser verification host; it does not create a
  mobile product shell or silently add device vibration.
- Verification-harness root cause: role-card, preference and YCY browser checks
  still opened the main client and searched for the pet or global mobile STOP,
  although the production architecture now renders the pet in a separate
  BrowserWindow. Reusing native absolute-window geometry in ordinary Chromium
  also makes a correct pet renderer fill the browser viewport and yields a
  false failure. The pet URL now carries an explicit `host=native|web`
  boundary: Electron alone can invoke native move/resize geometry; browser
  verification uses responsive web-host geometry and cannot claim native
  window behavior.

### Decision And Planned Falsification

- Replace the CSS-assembled face with one code-native SVG avatar using a fixed
  `64x64` view box. Orb resizing may scale that one artwork viewport but cannot
  reposition eyes, cheeks, mouth, hair or ears through CSS layout. Appearance
  changes use palette variables and must not alter geometry.
- Compact mode retains the orb as the only avatar host. Expanded mode hides the
  compact orb and its resize grip, then renders a bounded avatar inside the
  actual card header; compact orb diameter must not reserve expanded-card
  whitespace. Card movement and visible edge resizing remain independent.
- Alternative rejected: keep tuning `left`/`right`/`em` values. It would retain
  the same false-positive test model and continue making every facial feature a
  separate responsive layout problem. A static PNG was also rejected because
  it would make appearance variants and future expression/lip adapters harder
  without improving accessibility or high-DPI rendering.
- Counterfactual: SVG alone could still look visually poor or be scaled so large
  that the card becomes another avatar showcase. Runtime checks must therefore
  compare normalized pixels from real compact screenshots, bound the expanded
  header avatar relative to the card, prove the compact orb is not visible in
  expanded mode, and retain human screenshot inspection instead of accepting
  only SVG attributes.
- Planned falsification: frontend contracts reject the retired CSS feature
  selectors and require one imported avatar component plus separate compact and
  header instances. The native verifier checks minimum/default/larger/maximum
  compact sizes, normalized raster similarity, fixed SVG view-box/eye
  coordinates, compact-only orb visibility, bounded expanded avatar size,
  header occupancy, text fit, keyboard controls and both placement directions.
  Run focused frontend and Electron tests, production build, live Electron
  verification, `git diff --check`, a hostile diff/workflow review, then update
  all evidence ledgers and create a non-amended checkpoint. Packaged platforms,
  multi-display/DPI and real-user acceptance remain `blocked`.
- Host-boundary falsification: Electron lifecycle tests require
  `surface=pet&host=native`; each browser verifier requires `host=web`, rejects
  stale main-shell mobile-stop selectors and checks the pet card's own STOP and
  44px phone actions. Native screenshots and browser screenshots remain
  separate evidence classes so neither can satisfy the other's geometry claim.
- First live browser falsification correctly failed because the later-loaded
  native stylesheet overrode `pet.css` and reduced all three web-host header
  actions from 44px back to 30px. The repair uses a host-specific phone rule
  and a static contract for the final cascade; a generic low-specificity mobile
  declaration alone is not accepted evidence.
- Manual inspection of the first current browser matrix found a second visible
  compact avatar below every expanded verification card. It was not the native
  giant-head regression, but it created the same duplicate-identity hierarchy
  in evidence captures. Web-host expanded mode now makes that trigger invisible
  and non-interactive while retaining its geometry for explicit docking tests;
  native expanded mode continues to remove the compact orb entirely.
- Hostile review found that the first boundary revision trusted the
  `host=native` query parameter by itself. A normal browser could not acquire
  IPC, but it could still select native layout CSS and falsely resemble an
  Electron surface. Native selection now also requires the complete frozen
  preload pet-window bridge. The role-card Chromium gate deliberately spoofs
  `host=native` without a bridge and requires automatic `web` downgrade plus
  hidden native drag/resize handles.

### Result

- `mock-tested`: `XiaoNianAvatar.vue` replaces independently positioned face
  elements with one immutable `64x64` SVG view box. Compact minimum, default,
  larger and maximum probes render at `42/52/80/108px`; the live SVG eye gap is
  `0.265625` and screenshot-derived eye gap is `0.262269`. Normalized raster
  RMSE is `14.12`, `30.23` and `42.06` for minimum/larger/maximum against the
  default reference, within the explicit antialias tolerance. Classic, blush
  and mint palettes preserve vector geometry.
- `mock-tested`: native expanded mode removes the compact orb and its grip,
  uses one bounded `38px` header identity, fills the first row with identity and
  actions, and preserves visible card-edge resizing. Current light/dark
  screenshots are `pet-expanded-light-336x451.png` and
  `pet-expanded-dark-336x451.png`; all four compact captures and edge capture
  are in `output/playwright/native-desktop/`. Manual review found stable facial
  composition and no giant duplicate head or empty identity row.
- `mock-tested`: Electron pet URLs now request `host=native`, but the renderer
  accepts native geometry only when all five preload move/resize methods exist.
  Browser verification uses `host=web`; its native-spoof negative case proves a
  plain Chromium page is downgraded to `web` with native drag/resize handles
  hidden. Expanded web evidence also hides the obsolete trigger orb while
  retaining its geometry for docking checks.
- `mock-tested`: current production-browser matrices pass role cards, pet
  preferences and YCY audio at `320/375/768/1024/1440/1920` in light/dark.
  They include 44px phone actions, zoom, long text, loading/conflict,
  permission denial, continuous resize, scroll reachability, a card-local YCY
  emergency STOP and final virtual A/B/C zero readback. Browser evidence does
  not claim native BrowserWindow movement or hardware behavior.
- Verification: `npm run test:frontend` passed 109 tests, `npm run
  test:electron` passed 43 tests, `npm run test:delivery` passed 15 tests,
  `npm run build` passed, all three focused browser matrices passed and `npm
  run verify:native-desktop` passed against the restarted current-worktree CDP
  runtime at `127.0.0.1:9224`. `git diff --check` passed; the repository secret
  pattern scan returned only the pre-existing documented
  `Bearer browser-session-marker` test fixture, and the changed product-file
  scan returned no match. No physical device command or output was authorized.

### Hostile Review And Residual

- The first role-card browser run rejected 30px phone header actions after a
  later stylesheet overrode a valid lower-specificity 44px rule. The final rule
  is host-specific and its cascade is covered statically and in the production
  browser matrix. A later static test failed because it demanded a literal
  `host=web` even in the verifier that intentionally spoofs `native`; the
  contract was narrowed to require a default-web helper plus one explicit
  negative spoof rather than weakening production behavior.
- Raster evidence is screenshot-derived rather than an SVG-attribute-only
  assertion, but its fixed thresholds do not replace human visual approval.
  Font/display scaling, GPU differences and future expression animation can
  still alter perceived composition. Imported presentation adapters require
  their own viewport and raster contracts.
- `blocked`: all-edge/eight-direction live resize visuals, real multi-display
  and DPI changes, display disconnect/reconnect, packaged macOS/Windows/Linux,
  fresh install, low-resource/GPU measurement, main-client orb/card size
  controls, Live2D/VRM/imported renderers and real-user acceptance remain
  unproved. No lower evidence is summarized as those capabilities.

Quality dimensions: functionality `improved` by stable compact and expanded
avatar behavior; safety `unchanged` because output authority and hardware paths
did not change; evidence integrity `improved` by raster screenshots, explicit
host provenance and a spoof negative control; installation `unknown` because no
package or fresh install ran; compatibility `unknown` outside current macOS
development Electron/Chromium; UX `improved` by removing duplicate identity,
restoring usable phone actions and preserving clear card hierarchy; performance
`unchanged` without a resource benchmark; maintainability `improved` by one
avatar component and explicit host contracts; observability `improved` through
structured geometry/raster metrics; security `improved` by requiring the
preload bridge before native-host behavior. Remaining unknowns are persisted
above and do not block this scoped development checkpoint.

## 2026-08-09 Native Pet Face Proportion Stability And Advisory Plan Intake

Base commit and rollback point: `26f1d57` (`fix: consolidate desktop device
control center`). The `GDDZ` worktree was clean at entry. The existing Electron
development runtime remained available on CDP `127.0.0.1:9224` with
`CONTROL_PANEL_URL=http://127.0.0.1:9`; this intentionally proves the
main-client-offline presentation only. No physical-device output is authorized
or performed in this round.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `evidence-led-delivery/SKILL.md`, `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, `references/pro-rules.md`, the product
  roadmap, complete requirements charter, long-term action plan, managed
  delivery ledger, current verification matrix, current pet component/styles,
  native verifier, recent Git history and the user-provided 178-line advisory
  article at
  `/Users/apple/.codex/attachments/71bef614-d7b0-4aa7-8d46-caf450ad54da/pasted-text.txt`.
- UI skill evidence: ran `resizable avatar proportional geometry aspect ratio
  stable visual anchor reduced motion` with `--domain ux` and `Vue component
  responsive image geometry` with `--stack vue`. Selected the stable declared
  aspect-ratio, proportional geometry, real-time resize feedback, unchanged
  interaction bounds, reduced-motion and component-behavior rules. Rejected
  generated palette, typography, landing-page and decorative recommendations:
  this is a repair inside XiaoNian's established visual language, not a new
  design-system round.
- Reproducible baseline: native screenshots
  `pet-collapsed-88x88.png`, `pet-collapsed-resized-116x116.png` and
  `pet-expanded-336x389.png` show that increasing orb diameter changes the
  normalized eye spacing and pulls the eyes, cheeks, mouth, bangs and ears away
  from their original composition. `pet.css` defines a `52x52` face and all
  features in fixed pixels, while `native-desktop.css` changes the face to
  `orbDiameter - 20px`. Existing native verification proves only window and
  resize geometry, so it can pass while the character artwork is visibly
  broken.
- Latest-commit decay risk: `26f1d57` correctly consolidated device/control
  responsibilities, but its native verifier recaptures the resized pet without
  checking character proportions. This false-positive path can preserve a
  severe visual regression through otherwise green frontend, build and native
  checks. The current face also animates through `transform`; a naive wrapper
  scale could conflict with `xnFloat` or `xnBlink` and create another
  size-dependent defect.
- Sibling inventory: face background/radius, face pseudo-element, both ears,
  hair, both bangs, both eyes, both cheeks and mouth share the fixed-coordinate
  assumption. Compact minimum/default/maximum probes, the expanded card avatar,
  appearance tones, motion modes and reduced-motion behavior share the same
  component. Orb position/window resizing itself is unchanged and remains a
  separate geometry contract.
- Advisory intake boundary: the attachment is inspiration, not an accepted
  specification. Candidate plan principles are identity/presentation-engine
  separation, local-first sensing with retention/export/delete controls,
  layered memory, provider-neutral local/cloud inference, candidate-intent
  authorization and safety filtering, auditable/revocable proactivity,
  device-unavailable companionship fallback, preconnection as observable
  main-client state, product mental model/first greeting/explicit non-capability
  contract, and personality consistency across expression/language/timing/device
  behavior. Named engines, models, databases, daemons, protocols and latency
  figures remain research candidates until benchmarked and licensed.
- Safety/ownership correction: pairing, BLE, MQTT, firmware and physical
  connection runtimes remain in the independent main client. Preconnection is
  not output permission. Inferred mood, silence, posture, app switching or
  other implicit gestures may inform a candidate intent but can never alone
  authorize sensitive nonzero output; all existing explicit authorization,
  watchdog, bounds, duration, automatic-stop and audit gates remain mandatory.

### Decision And Planned Falsification

- Preserve one `52x52` artwork coordinate system and express every child
  feature's position and size proportionally to the face. Native orb resizing
  may resize the face square, but must not recompose the character. Keep face
  float and eye blink animations on their current elements rather than adding a
  transform-based sizing layer that competes with animation transforms.
- Add a native-browser geometry helper that records normalized centers and
  dimensions for ears, bangs, eyes, cheeks, mouth and face decoration. Capture
  compact minimum, default and larger sizes plus the expanded-card avatar. The
  verifier must reject normalized eye-center, eye-gap, feature-center or
  feature-size drift outside a small pixel-normalized tolerance and report
  `petFaceProportionsVerified:true` only after all probes agree.
- Counterfactual: percentage conversion can introduce subpixel rounding and
  make a mathematically exact image look softer or slightly asymmetric. The
  test therefore compares normalized geometry with tolerance rather than raw
  pixels, while real screenshots remain mandatory to catch visual defects that
  geometry cannot describe. The original `52x52` composition is the reference,
  not whichever distorted large screenshot happens to be current.
- One-step horizon: remove the visible resize defect without changing pet
  interaction or window bounds. Ten-step horizon: future Live2D/VRM or imported
  character renderers receive a stable presentation viewport instead of
  inheriting CSS feature coordinates. Hundred-step horizon: identity,
  personality, permissions and memory remain independent of the selected 2D/3D
  presentation engine and platform shell.
- Planned verification: run focused frontend/native interaction tests, the
  production build, the live Electron native verifier, inspect compact and
  expanded screenshots, run `git diff --check`, perform a hostile sibling/diff
  review, update the plan and evidence ledgers, and commit a non-amended
  checkpoint. Packaged platforms, multi-display/DPI, fresh install, real-user
  acceptance and physical hardware remain `blocked`.

### Result

- `mock-tested`: `pet.css` now defines `--xn-face-size:52px` and derives a
  single face unit from that design coordinate. Face radius/shadow plus the
  decoration, ears, hair, bangs, eyes, cheeks and mouth use the same scalable
  unit. `native-desktop.css` changes only `--xn-face-size`, so native orb
  resizing cannot recompose fixed-pixel features. Float/blink transforms remain
  separate from sizing, and `prefers-reduced-motion` disables pet animations.
- `mock-tested`: `scripts/verify-native-desktop.js` now resets the compact orb
  to the default, directly probes `56`, `72`, `100` and `128px` diameters,
  exercises the visible pointer resize grip, measures `42`, `52`, `80` and
  `108px` square faces, compares normalized centers/sizes for every face
  feature, compares normalized eye gap, repeats the contract in expanded mode
  and reports `petFaceProportionsVerified:true`. The first native run exposed a
  verifier race between native-window bounds and Vue layout projection; the
  helper now waits for both window and visible-orb dimensions before pointer
  input, and an independent pointer reproduction confirmed product drag still
  changed `72px` to `100px`.
- `mock-tested`: current screenshots
  `pet-collapsed-min-72x72.png`, `pet-collapsed-88x88.png`,
  `pet-collapsed-resized-116x116.png`, `pet-collapsed-max-144x144.png` and
  `pet-expanded-336x451.png` show one stable composition rather than the old
  diverging eye/cheek/mouth geometry. These are live development Electron
  captures with reduced motion, not packaged-platform or real-user acceptance.
- `implemented`: the advisory article was converted into bounded durable plan
  rules in the complete requirements charter, long-term action plan, product
  roadmap and managed ledger. Identity/presentation separation, layered
  local-first memory, provider-neutral inference, candidate-intent filtering,
  revocable/auditable proactivity, device-unavailable fallback and explicit
  first-run capability boundaries were accepted as future contracts. Named
  technologies and claimed metrics remain candidates. BLE/MQTT/preconnection
  ownership and implicit-signal restrictions were corrected to the existing
  main-client and safety boundaries. The current Active goal object was not
  rewritten or replaced.
- Verification: `npm run test:frontend` passed 108 tests, `npm run
  test:electron` passed 43 tests, `npm run test:delivery` passed 15 tests,
  `npm run build` passed, `npm run verify:native-desktop` passed against CDP
  `127.0.0.1:9224`, and `git diff --check` passed. No device command or physical
  output was sent.

### Hostile Review And Residual

- The geometry verifier no longer infers face integrity from outer window
  bounds. It measures computed feature geometry from the exact live renderer,
  includes minimum and maximum contract boundaries, retains a real pointer
  resize step and requires DOM projection to catch up after direct IPC. Static
  layout contracts alone are supporting evidence and cannot satisfy the visual
  claim.
- The `em` coordinate system is intentionally scoped to the aria-hidden face;
  it cannot alter card text sizing. Existing face and eye animation transforms
  do not replace coordinate sizing. Appearance filters operate on the same
  elements and do not change geometry. Real screenshots were inspected after
  the computed-style assertions to catch composition defects the numeric
  checks cannot describe.
- The plan intake does not copy the advisory scenario or commit to its named
  libraries, models, database, protocol topology or latency figures. It
  explicitly keeps physical connection ownership in the independent main
  client and rejects implicit nonzero authorization, silent cloud fallback and
  preconnection-as-permission.
- `blocked`: packaged macOS/Windows/Linux rendering, OS text/display scaling,
  real multi-display/DPI/disconnect/restart, GPU/low-resource behavior, every
  appearance/motion preference, imported Live2D/VRM assets and real-user visual
  acceptance are unproved. Full card information architecture also remains
  under active product review; this round accepts only the reported face
  proportion class and its tested siblings.

Quality dimensions: functionality `improved` by stable face scaling across the
full orb-size boundary; safety `unchanged` because no output path or authority
changed; evidence integrity `improved` by normalized live-renderer assertions
and boundary screenshots; installation `unknown` because no package/fresh
install ran; compatibility `unknown` outside the current development Electron;
UX `improved` for compact and expanded character consistency; performance
`unchanged` with no benchmark and only CSS arithmetic; maintainability
`improved` by one explicit artwork coordinate system; observability `improved`
through structured face metrics; security `unchanged`. No unexplained
degradation or high-risk unknown was found in the reviewed scope.

## 2026-08-09 Unified Device Control Center

Base commit and rollback point: `0ccbb09` (`fix: promote desktop global
judgment strip`). The worktree was clean at entry, and no Electron, Vite or
XiaoNian development process was running. No physical-device output is
authorized or performed in this round.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `docs/plan/product-roadmap.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/plan/managed-delivery-ledger.md`,
  `docs/test/current-verification-matrix.md`,
  `docs/plan/2026-08-09-desktop-capability-responsibility-audit.md`,
  `evidence-led-delivery/SKILL.md`, `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md` and `references/pro-rules.md`.
- UI skill evidence: ran `desktop operational control center contextual status
  progressive disclosure`, `navigation settings progressive disclosure
  read-only distinction error recovery` and `animation accessibility z-index
  loading` with `--domain ux`; ran `component state form responsive
  accessibility` with `--stack vue`; and ran `device control safety settings
  dashboard` with `--design-system`. Selected rules: one primary hierarchy,
  state beside action, progressive disclosure without nested navigation,
  explicit loading/error recovery, semantic form controls, stable responsive
  labels, keyboard focus transfer and the established light/dark product
  tokens. Rejected the generated marketplace/directory pattern, dark-only OLED
  palette and Fira Code dashboard styling because they conflict with XiaoNian's
  existing quiet liquid-glass language and would reinforce the terminal-like
  product defect.
- Baseline visual evidence: current native screenshots show three disconnected
  destinations. `main-device-light-1180x800.png` spends most of the viewport on
  a duplicated offline hero and empty authorization box;
  `main-control-light-1180x800.png` renders a dark terminal-like island inside a
  light shell and repeats device selection, connection, safety and audit;
  `main-settings-light-1180x800.png` repeats device control, channel permissions
  and output limits again. The user must remember state while switching pages.
- Latest-commit decay risk: `0ccbb09` correctly established one global judgment
  strip, but kept a top-level `控制` destination and two persistent safety
  editors. Without consolidation, the global strip becomes a third control
  model instead of the shared projection it was intended to be.
- Sibling inventory: `DesktopShell.vue` owns duplicated device/control routes;
  `DeviceAccessView.vue` owns selection and authorization;
  `RealtimeControlHud.vue` owns selection, telemetry, safety limits, tests and
  records; `SettingsPanel.vue` owns the same safety settings;
  `FlowPanel.vue` contains bounded global quick controls; and the unused
  `StudioView.vue` still imports a second `StatusCockpit`/`FlowPanel` pair.
  Companion, plays, waveform, pet and Tavern surfaces must continue to deep-link
  or project shared state without receiving another editor.

### Decision And Planned Falsification

- Keep one top-level `控制中心` destination. It owns authorized-device
  selection, live sensors/output, sampling, safety consent, global and brand
  channel permissions, output boundaries, short tests, history and the
  main-client handoff. Remove the separate top-level `控制` route.
- Keep Settings as the application-level owner for AI behavior, model readiness
  and optional integrations. Remove device control, consent, channel and output
  limit fields from `SettingsPanel`; those fields must be absent, not hidden.
- Preserve `FlowPanel` as the global projection/quick-repair surface. Its
  device/output/safety actions deep-link to `控制中心`; it does not create a new
  physical transport or change scheduler ownership.
- Delete the obsolete `ControlView.vue`, `RealtimeControlHud.vue` and unused
  `StudioView.vue` copies after their proven behavior has moved into the control
  center. Static tests must fail if the removed top-level route or duplicate
  safety editors return.
- One-step horizon: eliminate route switching for the current device-control
  job. Ten-step horizon: waveform, plays and AI actions can deep-link into the
  same selected-device/safety context while preserving their drafts. Hundred-
  step horizon: new brands add capability adapters and projections without
  spawning another brand control page.
- Counterfactual: a single long page could become an indiscriminate settings
  dump. The chosen design therefore keeps live state first, groups persistent
  authority in one clearly labelled safety section, puts tests behind explicit
  two-step arming, and collapses secondary history/advanced data rather than
  adding page-within-page tabs.
- Planned falsification: layout contracts must reject a `control` top-level
  route, reject safety authority in Settings, require the complete control
  center and require repair links to stay in that center. Runtime/native checks
  must exercise empty/offline state, control-center navigation, safety section,
  keyboard focus, no theme island, text-fit, no horizontal overflow and the
  absence of duplicate control navigation. Frontend tests, production build,
  native Electron verification and hostile diff review are required before the
  checkpoint. Full packaged, real-user and physical-device acceptance remain
  `blocked`.

### Result

- `mock-tested`: the top-level `设备` and `控制` destinations are now one
  `控制中心`. `DeviceControlCenter.vue` owns authorized-target selection,
  main-client handoff/offline recovery, live sensor/output projection, model
  and watchdog state, semantic control switches, versioned consent, generic
  and brand channels, output bounds, sampling, two-step 0.5-second tests and
  audit history. No physical output was authorized or sent.
- `mock-tested`: Settings now owns only AI behavior, model state and optional
  SillyTavern integration. Device control, consent, channels and limits were
  removed from its component and all retired Settings safety CSS was deleted.
  The desktop Settings form participates in page scrolling rather than
  inheriting a nested fixed-height pet-card scroller; its save action is a
  normal right-aligned command on desktop and full-width only on narrow views.
- `mock-tested`: `ControlView.vue`, `RealtimeControlHud.vue` and the unused
  duplicate `StudioView.vue` were deleted. All `.control-view`,
  `.cp-realtime-control-hud`, `.native-control__`, `.device-access__` and old
  Settings safety selectors were removed, with layout contracts that reject
  their return.
- `mock-tested`: shell navigation stores scroll positions per destination. A
  first visit starts at the top and returning to a destination restores only
  that destination's position, preventing the prior cross-page scroll leak.
  `FlowPanel` device/output/safety repairs now deep-link to `控制中心` while
  remaining a bounded global projection and quick-repair host.
- Verification: final `npm run test:frontend` passed 107 tests, `npm run build`
  passed, `npm run test:delivery` passed 15 tests, `git diff --check` passed, the retired-selector scan returned no
  matches and `npm run verify:native-desktop` passed against Electron CDP
  `127.0.0.1:9224` with explicit unreachable main-client state. The native run
  reported `globalJudgmentPromoted:true`,
  `settingsJudgmentDeduplicated:true`, `controlCenterConsolidated:true` and
  `petMoveResizeVerified:true`; control-center screenshots exist in light and
  dark at `1180x800`, and Settings/global-pet screenshots remain under
  `output/playwright/native-desktop/`.

### Hostile Review And Residual

- The control center calls only existing XiaoNian runtime methods. It does not
  add BLE, MQTT, firmware, discovery, pairing, credential fields, third-party
  source or a second device transport. Main-client unavailability remains an
  explicit handoff state.
- Safety authority remains backend-owned. Unsaved form changes cannot authorize
  short tests; consent must be reviewed and saved, tests still require current
  permission, and the global emergency stop remains visible. Sampling display
  now rolls back when the backend request fails instead of showing an
  optimistic value.
- The global strip and `FlowPanel` intentionally remain same-state projections
  and quick repairs. `DeviceControlCenter` is the only detailed device/safety
  editor; Settings cannot regain those fields without failing the contract.
- `blocked`: this is a focused development-window acceptance at `1180x800`, not
  the complete 320/375/768/1024/1440/1920, zoom, long-text, keyboard/touch,
  loading/error/permission, packaged, fresh-install, real-user, real main-client
  or physical-device matrix. The unified waveform workspace, main-client native
  launch/deep-link, role/pet settings migration and remaining capability-depth
  audit stay unfinished.

Quality dimensions: functionality `improved` by converging one user task;
safety `unchanged` because scheduler/watchdog authority was preserved;
evidence integrity `improved` by native dual-theme and anti-return contracts;
installation `unknown` because packaging/fresh install were not run;
compatibility `unknown` outside the focused native window; UX `improved` in the
reviewed empty/offline state; performance `unchanged` with no benchmark;
maintainability `improved` by deleting duplicate components and dead CSS;
observability `unchanged`; security `unchanged` because no credential or
transport boundary changed. No unexplained degradation was found in the
reviewed diff.

## 2026-08-09 Global Advanced Judgment And Control-Center Deduplication

Base commit and rollback point: `0abad61` (`fix: stabilize offline desktop
device snapshots`). The worktree was already dirty from the preceding Settings
priority and YCY/Yokonex scope-correction slice; this round continues that
uncommitted checkpoint rather than reverting it. No physical-device output is
authorized or performed.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `docs/plan/product-roadmap.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/plan/managed-delivery-ledger.md`,
  `docs/test/current-verification-matrix.md`, `evidence-led-delivery/SKILL.md`,
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md` and
  `references/pro-rules.md`.
- UI skill evidence: ran `desktop app control center global status safety
  device settings progressive disclosure` and `navigation hierarchy proximity
  common region contextual controls` with `--domain ux`, plus
  `desktop app information architecture dashboard control center` with
  `--design-system`. Selected rules: visible system status, proximity/common
  region grouping, predictable navigation, one active hierarchy layer, keyboard
  reachability, no hidden high-priority controls, and semantic distinction
  between status, commands and persistent switches. Rejected approach: keeping
  a separate compact context strip while also placing `StatusCockpit` in
  Settings, because it creates two mental models and forces page switching.
- Current public-source refresh: opened the public GitHub pages for
  `YCY-YOKONEX/YCY-YOKONEX-OpenSource`,
  `YCY-YOKONEX/API-bridge` and
  `dungeonlab-open/dglab-bluetooth-protocol`. The YCY OpenSource README states
  that the repo contains Bluetooth, IM, WebSocket and HTTP protocol material;
  API-bridge exposes HTTP and WebSocket bridge docs; the DG-Lab protocol repo
  lists Bluetooth V2/V3, pulse waveform explanation and sensor/controller
  protocol folders. These are protocol/interface reading queues, not copied
  code.
- Baseline defect: the row showing device, output, safety and model state in
  `DesktopShell` was only a read-only `app-context-strip`, while the actionable
  `StatusCockpit`/`FlowPanel` lived inside Settings. That inverted the user's
  intended hierarchy: the global high-priority judgment area was a thin status
  banner, and Settings became a second control island.
- One-step horizon: move the actionable judgment surface to the shell, add model
  as a first-class panel, rename misleading `接入` copy to `链路`, and remove
  the duplicate Settings-hosted copy. Ten-step horizon: this becomes the stable
  seam for later merging device/control/settings into a single control center
  without deleting the existing safety workbench prematurely. Hundred-step
  horizon: every output, story, waveform, pet and Tavern shortcut can project
  the same status and deep-link to one owner instead of spawning shallow copies.
- Counterfactual: if `控制` stays as a separate top-level page forever, the new
  global panel may become a second realtime editor. To avoid that trap, this
  round only gives it bounded quick panels and records full device/control/
  settings consolidation as the next IA milestone.

### Decision And Planned Falsification

- `DesktopShell` becomes the single global host for `StatusCockpit` and
  `FlowPanel`, labelled `全局高级判断与快捷控制`.
- `SettingsView` must not import or render `StatusCockpit`, `FlowPanel` or a
  `settings-advanced-judgment` block. Settings remains the detailed editor for
  persistent switches, safety consent, limits, model repair and plugin install.
- `StatusCockpit` must include a `模型` tile with `模型已配置/模型待配置`, and
  `FlowPanel` must include a model repair panel with a Settings deep link.
- The global dashboard must use `链路` rather than `接入` so it cannot be
  mistaken for device discovery, pairing or provisioning authority.
- Falsification tests: static layout contract must fail if the global host is
  removed, if Settings regains the duplicate advanced block, if the model tile
  disappears, or if command audit is no longer available through the global
  panel. Native verification must open the real Electron artifact, inspect the
  global model panel, verify Settings is below the global panel, and capture a
  screenshot. Full product IA acceptance remains blocked pending the complete
  device/control/settings consolidation and full viewport/theme/zoom matrix.

### Result

- `mock-tested`: `DesktopShell` now renders one global
  `data-testid="global-advanced-judgment"` control strip that hosts
  `StatusCockpit` and the expandable `FlowPanel`. The previous read-only
  `app-context-strip` was removed from the shell.
- `mock-tested`: `StatusCockpit` now has a first-class `模型` tile alongside
  output, sensor, safety and link/record actions. `FlowPanel` now has a model
  repair panel with a Settings deep link and uses user-facing copy for model
  key readiness instead of rendering a raw environment variable name in the
  global panel.
- `mock-tested`: Settings no longer imports or renders `StatusCockpit`,
  `FlowPanel`, `native-diagnostics` or `settings-advanced-judgment`. It remains
  the detailed settings editor below the global strip.
- `implemented`: `AGENTS.md`, the complete requirements charter, roadmap,
  desktop responsibility audit, long-term action plan, managed ledger, public
  ecosystem snapshot and verification matrix now record that YCY/Yokonex and
  DG-Lab brand-level protocol/interface/waveform/ecosystem matrices are
  separate from first-party `ycy-controller-public` fusion.
- Verification: `npm run test:frontend` passed 107 tests, `npm run build`
  passed, `git diff --check` passed and `npm run verify:native-desktop` passed
  against Electron CDP `127.0.0.1:9224`. The native run captured
  `output/playwright/native-desktop/main-global-judgment-light-1180x800.png`
  and `main-settings-light-1180x800.png`, and reported
  `globalJudgmentPromoted:true` plus `settingsJudgmentDeduplicated:true`.
- Credential scan: changed-diff scan for common key/token/password/bearer
  shapes produced no matches.

### Hostile Review Before Checkpoint

- The diff does not add BLE, MQTT, Web Bluetooth, firmware, physical transport,
  device registry code, raw device drivers, provider-key values or third-party
  source code. All new YCY/DG-Lab references are documentation and reading
  queues.
- The global strip is a contextual control and repair projection, not a second
  unsafe output owner. Persistent control authority, safety consent, output
  limits and model repair still route through existing Settings/runtime paths;
  real device discovery/pairing/provisioning still routes to the independent
  main client.
- The word `链路` replaces the misleading global `接入` action, reducing the
  risk that users think this client owns pairing. Device-panel handoff copy now
  says discovery, pairing and provisioning belong to the main client.
- Residual P0: device page, realtime control page and device-related Settings
  are still not fully merged into one control center. This round establishes
  the shared shell seam and deduplicates Settings, but it does not complete the
  larger IA redesign.
- Residual P0/P1: the expanded pet large-head/empty-card issue and the unified
  waveform workspace remain unfixed in code during this slice and stay in the
  managed ledger.
- Full product UI acceptance remains `blocked`: current native evidence is a
  focused `1180x800` Electron development pass, not the full
  320/375/768/1024/1440/1920, zoom, theme, keyboard, reduced-motion, long-text,
  packaged, multi-display/DPI, low-resource or real-user matrix.
- Quality dimensions: functionality improved for global status/repair access;
  safety unchanged for physical output and improved for responsibility wording;
  evidence integrity improved through static and native checks; installation
  unchanged; compatibility unchanged; UX improved for control visibility but
  still `blocked` for full IA; performance unchanged; maintainability improved
  by removing the duplicate Settings cockpit and recording source boundaries;
  observability improved through the new native screenshot; security unchanged
  with no secrets added.

## 2026-08-09 Superseded Settings Advanced Judgment Priority Attempt

Base commit and rollback point: `0abad61` (`fix: stabilize offline desktop
device snapshots`). The worktree was clean at entry. No physical-device output
is authorized; this round only changes desktop UI information order,
documentation and tests.

Status: superseded inside the same uncommitted checkpoint. This intermediate
attempt moved `高级判断` to the top of Settings, but the user then clarified
that the row belongs in the desktop shell as a global control/judgment strip.
Current evidence and current product state are recorded in
`2026-08-09 Global Advanced Judgment And Control-Center Deduplication`; do not
treat the intermediate Settings-hosted result below as accepted current state.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `docs/plan/product-roadmap.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/plan/managed-delivery-ledger.md`,
  `docs/test/current-verification-matrix.md`, `evidence-led-delivery/SKILL.md`,
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md` and
  `references/pro-rules.md`.
- UI skill evidence: ran `desktop settings safety control decision panel
  hierarchy progressive disclosure` with `--domain ux` and `Vue desktop
  settings control panel information architecture visible status` with
  `--stack vue`. Selected rules: heading hierarchy, visible status, progressive
  disclosure, state preservation, semantic controls and Vue focused component
  tests. Rejected approach: using the global context strip as a replacement for
  the Settings control/judgment workbench, because it is only a compact
  projection and cannot own safety limits, diagnostic state or repair panels.
- Baseline evidence: current screenshot
  `output/playwright/semantic-safety-settings/settings-semantic-controls.png`
  shows the global context strip above the Settings page while the
  `StatusCockpit`/`FlowPanel` judgment region is rendered inside a bottom
  `native-diagnostics` details block after `SettingsPanel`. The user explicitly
  clarified that the bottom `高级判断` belongs at the top.
- Latest-commit decay risk: the previous semantic safety slice improved switch
  semantics but still allowed a high-priority control-judgment surface to read
  as low-priority diagnostics. That creates the same defect class the user
  reported elsewhere: critical state is projected or duplicated in odd places
  while the authoritative repair context is hidden below ordinary settings.

### Decision And Planned Falsification

- Promote the Settings advanced judgment region to the first page-level module
  after the Settings header, keep it open by default, rename it from developer
  diagnostics language to user-facing `高级判断`, and leave `SettingsPanel` below
  it as detailed configuration.
- Do not remove the separate `控制` destination in this slice; the roadmap
  still treats its realtime input/output workbench as a larger IA decision.
  Record that consolidation remains unfinished instead of deleting behavior.
- Add static layout contracts proving the promoted block precedes
  `SettingsPanel`, is open by default, uses the user-facing label and no longer
  leaves a `native-diagnostics` block after the settings form.
- Focused verification will run frontend tests and build. Full native visual
  acceptance remains `blocked` until the broader UI matrix is rerun.
- During-action scope clarification: the user clarified that
  `ycy-controller-public` is first-party and must be fully fused, but
  YCY/Yokonex itself is a brand-level device family like DG-Lab. Official
  protocols, official APIs, detailed docs, SDKs and third-party public ecosystem
  sources must all enter the separate brand capability matrix. Updated the
  charter, roadmap, public research snapshot, first-party feature matrix,
  main-client driver contract, managed ledger and verification matrix so future
  rounds cannot close YCY/Yokonex by completing only the first-party old repo.

### Result

- `mock-tested`: Settings now renders the `高级判断` region immediately after
  the page header and before `SettingsPanel`, open by default with
  `data-testid="settings-advanced-judgment"`. The user-facing copy describes
  current device, output, safety and repair entry points instead of burying the
  same surface as bottom diagnostics.
- `mock-tested`: static layout contracts now require the advanced judgment
  block to precede detailed settings, remain open by default and keep
  `StatusCockpit`/`FlowPanel` available. This prevents future regressions that
  hide high-priority control judgment under low-priority settings content.
- `mock-tested`: `scripts/verify-native-desktop.js` now visits Settings in the
  live Electron artifact, asserts the judgment block is visible above
  `SettingsPanel`, checks text fit for the promoted region and saves
  `output/playwright/native-desktop/main-settings-light-1180x800.png`.
- `implemented`: the roadmap, complete requirements charter, long-term action
  plan, public research snapshot, YCY first-party feature matrix, YCY main-client
  driver contract, managed ledger and verification matrix now state that
  `ycy-controller-public` is a first-party source to fully fuse, but not the
  complete YCY/Yokonex brand boundary. YCY/Yokonex now has an explicit separate
  official-protocol and public-ecosystem matrix requirement parallel to DG-Lab.
- Verification: `npm run test:frontend` passed 107 tests, `npm run build`
  passed, `git diff --check` passed and `npm run verify:native-desktop` passed
  against Electron CDP `127.0.0.1:9224` with explicit unreachable
  `CONTROL_PANEL_URL=http://127.0.0.1:9`.

### Hostile Review Before Checkpoint

- The diff does not add hardware output, BLE, MQTT, firmware, physical transport,
  credentials, provider keys, third-party source code or token values. The new
  public-source entries are metadata and reading queues, not copied code.
- The Settings promotion changes information order, not safety semantics:
  persistent control switches, safety consent review, output limits and model
  configuration still save through the existing settings path.
- The native verifier failure on `.xn-panel` after compact mode exposed a
  transition-timing assumption, not a product relaxation. The check now waits
  for Vue to remove the panel after the compact transition, while still requiring
  no expanded card DOM before the collapsed screenshot.
- Residual risk: the separate `控制` page still overlaps with the promoted
  Settings judgment panel and needs a larger information-architecture decision
  before deletion or merge. The expanded pet screenshot still shows the large
  avatar and underused right-side card space; that remains a P0/P1 follow-up and
  is not claimed fixed in this checkpoint.
- Full product UI acceptance remains `blocked`: current native visual evidence
  is a focused `1180x800` development artifact, not the full
  320/375/768/1024/1440/1920, zoom, theme, keyboard, reduced-motion, long-text,
  packaged, multi-display/DPI, low-resource or real-user matrix.
- Quality dimensions: functionality improved for Settings entry priority and
  long-term source traceability; safety unchanged; evidence integrity improved
  through static and live native order checks; installation unchanged;
  compatibility unchanged; UX improved for Settings priority and still
  `blocked` for complete desktop IA and pet presentation; performance
  unchanged; maintainability improved by centralizing the clarified YCY brand
  boundary; observability improved for native verifier screenshots; security
  unchanged with no secrets added.

## 2026-08-09 Native Offline Device Snapshot Console Hardening

Base commit and rollback point: `848055b` (`docs: harden active critique
expansion rules`). The worktree was clean at entry. No physical-device output
is authorized; this round must not start device transports or send nonzero
hardware commands.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `docs/plan/product-roadmap.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/plan/managed-delivery-ledger.md`,
  `docs/test/current-verification-matrix.md`,
  `docs/plan/2026-08-04-xiaonian-client-repository-migration.md` and
  `integrations/sillytavern/README.md`.
- UI skill evidence: reread `evidence-led-delivery/SKILL.md`,
  `ui-ux-pro-max/SKILL.md`, `references/pro-rules.md` and
  `references/quick-reference.md`; ran
  `desktop floating companion orb resize drag z-index safety status contextual
  controls` with `--domain ux`, and
  `Vue Electron desktop companion offline error handling console failure native
  window verification` with `--stack vue`. Selected rules: visible system
  status, clear error recovery, no arbitrary z-index workaround, direct
  rendered behavior verification, and no weakening of console/page-error
  checks. Rejected approach: filtering all 503 console errors in
  `scripts/verify-native-desktop.js`, because that would hide real regressions.
- Baseline evidence: with development Electron already listening on CDP
  `127.0.0.1:9224` and backend `127.0.0.1:5280`,
  `curl /api/health` returned `200` with `gatewayReachable:false`, while
  `curl /api/devices` returned `503 CONTROL_PANEL_NOT_FOUND` for the explicit
  unreachable `CONTROL_PANEL_URL=http://127.0.0.1:9`. A CDP probe captured
  `response 503 http://127.0.0.1:5174/api/devices` plus browser console
  `Failed to load resource: the server responded with a status of 503`.
- Latest-commit decay risk: the pet geometry may now be correct, but native
  acceptance is still blocked because expected offline state produces a red
  browser resource error. Treating the verifier as noisy would create an
  evidence-integrity regression; treating every control-panel outage as a hard
  route failure creates an avoidable UX/observability regression.

### Decision And Planned Falsification

- Convert read-only device snapshot routes used for UI status into structured
  offline snapshots when the independent main client is unreachable or not
  found: `ok:true`, empty `devices`, `gatewayReachable:false`, sanitized
  `lastError` and machine-readable `error.code`. Do not change output,
  watchdog, replay, report-delay, stop-all, settings or other safety-critical
  mutation routes.
- Make the Vue runtime keep `devicesFresh:false` when the payload explicitly
  says the gateway is unreachable, so output permission remains blocked with
  the current `主客户端未连接` and `设备状态尚未确认` reasons.
- Add adversarial tests for native and Tavern device-list degradation, and keep
  existing tests proving output paths fail closed. Re-run the native verifier
  without ignoring console errors; it must pass only if the product no longer
  creates the expected offline console error.
- During-action discovery: after the offline snapshot fix, the current native
  verifier no longer failed on `/api/devices` 503, but exposed a separate
  renderer synchronization defect. Direct preload calls to
  `setPetWindowLayoutMode()` returned `{ ok:true, layout }` while the Vue pet
  surface only heard layout updates dispatched by `nativePetWindowInteractions`.
  This left `documentElement.dataset.petMode` stale when a direct bridge caller
  switched compact/expanded mode. The fix belongs in the preload bridge so all
  layout-returning pet IPC calls publish the same sanitized layout event; the
  verifier must still wait on rendered state and must not be weakened.
- Second during-action discovery: after the preload event fix, the native
  verifier reached orb resizing but failed when a previous run had persisted
  the orb at its maximum diameter. The card verifier already chose a resize
  direction based on current size; the orb verifier must use the same
  state-independent probe and assert visible diameter change, not one fixed
  growth direction.

### Result

- `mock-tested`: native and Tavern read-only device snapshot routes now return
  structured offline payloads instead of HTTP 503 when the independent main
  client is unavailable. The payload is `ok:true`, `devices:[]`,
  `gatewayReachable:false`, sanitized `lastError` and `error.code`; upstream
  `details.failures` such as probe URLs are not exposed.
- `mock-tested`: Vue runtime now treats a structured offline device snapshot as
  stale for output permission (`devicesFresh:false`) while still allowing the
  desktop to render the offline state and repair path without a browser
  resource error.
- `mock-tested`: direct preload bridge calls that return pet layout now publish
  `xiaonian:pet-layout`, so verifier, components and future main-client
  controls use the same compact/expanded layout synchronization path without
  changing fixed IPC argument shapes.
- `mock-tested`: `scripts/verify-native-desktop.js` now chooses an orb resize
  direction based on the current persisted diameter and still requires the
  visible orb diameter to change. This prevents stale persisted max/min size
  from creating a false failure or encouraging a reset-to-default shortcut.
- Verification: `node --test backend/tests/routes.test.js` passed 37 tests,
  `node --test tests/frontend/runtime.test.mjs` passed 17 tests,
  `npm run test:electron` passed 43 tests, `npm run test:frontend` passed 107
  tests, `npm test` passed the full local suite, `npm run build` passed,
  `git diff --check` passed and `scripts/verify-native-desktop.js` passed
  against Electron CDP `127.0.0.1:9224` with explicit unreachable
  `CONTROL_PANEL_URL=http://127.0.0.1:9`. The native run captured conversation
  light/dark, device, control, compact pet, edge pet, resized pet and expanded
  pet screenshots under `output/playwright/native-desktop/` with no console or
  page errors.
- Credential scan: changed-line scan matched only the synthetic test query
  `token=must-not-store`, not a literal credential.

### Hostile Review Before Checkpoint

- The diff does not add BLE, MQTT, firmware, physical transport, credentials,
  model-provider secrets or third-party code. It changes read-only status
  snapshots, renderer state handling, preload event propagation, verification
  robustness and tests.
- Safety-critical mutation routes remain fail-closed. Output start/stop,
  report-delay, replay, watchdog recovery and shutdown stop-all are not
  converted to success payloads by the offline snapshot helper.
- The native verifier was not weakened to ignore console errors; the product no
  longer emits the expected `/api/devices` resource error, and unrelated
  console/page errors still fail the script.
- Residual risk: Ctrl-C of the development Electron instance with an explicit
  unreachable main client logged a structured backend-close failure because
  stop-all could not be confirmed. No physical output was authorized or sent,
  but the dev-offline exit experience and release safe-close wording remain a
  future observability/UX item.
- Full product UI acceptance remains `blocked`: this round verifies one
  `1180x800` native development artifact and targeted route/runtime behavior,
  not the full 320/375/768/1024/1440/1920, zoom, keyboard, reduced-motion,
  long-text, packaged, multi-display/DPI, low-resource or real-user matrix, and
  it does not complete the broader product-coherence audit requested by the
  user.
- Quality dimensions: functionality improved for offline desktop/Tavern status
  reads and direct pet layout synchronization; safety unchanged for physical
  output and improved for permission freshness; evidence integrity improved by
  avoiding verifier filtering and adding adversarial route/preload/runtime
  tests; installation unchanged; compatibility improved for Tavern read-only
  offline state; UX improved for expected offline state and still `blocked` for
  complete desktop information architecture; performance unchanged;
  maintainability improved through shared snapshot/event helpers;
  observability improved for structured offline payloads and still has the
  dev-offline quit residual; security unchanged with no secrets added.

## 2026-08-09 Active Continuity, User-Critique Expansion, And Universal Rules Refresh

Base commit and rollback point: `50d6a04` (`fix: project semantic safety state
in desktop UI`). The worktree was clean at the start of this documentation and
planning round. The existing active goal is still active and already targets
`xiaonian-client/GDDZ`; this round must not mark it complete, blocked or
silently replace it. No physical-device output is authorized.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `docs/plan/product-roadmap.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/plan/2026-08-08-gddz-long-term-action-plan.md`,
  `docs/plan/managed-delivery-ledger.md`,
  `docs/test/current-verification-matrix.md`, the desktop universal rule
  document, `/Users/apple/.codex/AGENTS.md` and `/Users/apple/AGENTS.md`.
- Active-goal evidence: the current goal object remains `active` and already
  records the implementation repository, `GDDZ` branch, first-party
  `MrLing1202/st-iot-bridge` and `MrLing1202/ycy-controller-public` boundaries,
  third-party license review, global desktop pet, semantic UI controls,
  unified waveform workspace, low-latency hypotheses, safety gates and
  evidence language. The available goal tool cannot edit objective text in
  place, so future replacement must be user-authorized or follow user clearing
  the old goal.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md` and `references/pro-rules.md`; ran the
  design-system query `desktop AI companion client conversational workspace
  floating pet device safety waveform` and the UX search `desktop floating
  companion orb resize drag z-index safety status contextual controls`.
  Selected rules: visible system status, no z-index-only workaround, semantic
  controls, direct visible resize/drag targets, no hover-only critical
  gestures, progressive disclosure, state preservation and current-runtime
  visual truth. Rejected rules: landing-page hero structure, decorative card
  piles, density/font shrinking as a layout fix, treating old terminal/HUD
  screens as the desktop product and treating user criticism as mere taste.
- Public-source refresh evidence: current web search for GitHub/Yokonex/DG-Lab
  candidates surfaced `OpenEStimCtrl/OpenEStimCtrl` and
  `OpenEStimCtrl/OpenEStimCtrl-Android` as additional DG-Lab/YokoNex ecosystem
  candidates. Their AGPL-3.0 license signals strong license isolation, not
  copy permission. This supplements the dated search snapshot; it still cannot
  prove the changing public GitHub corpus has no omissions.
- Latest-commit decay risk: the previous implementation improved semantic
  safety and settings controls, but the user's current critique shows the
  durable requirements must be even harder to misread. The main failure mode is
  a future agent mechanically fixing one screenshot or one switch while leaving
  the same false assumptions elsewhere: page-as-capability boundary, state
  islands, old-terminal migration by appearance, generic rounded controls,
  missing primary XiaoNian conversation, hidden model configuration, duplicated
  waveform/replay workspaces and in-client pet mental models.

### Decision And Planned Falsification

- Strengthen the project charter, managed ledger and verification matrix with
  an explicit "user critique expansion" rule: every example must be abstracted
  into a defect class, searched across sibling surfaces, and recorded with
  checked, fixed, blocked and next-experiment status.
- Strengthen the public-source snapshot with the new OpenEStimCtrl candidates
  while preserving first-party vs third-party boundaries.
- Refresh the desktop universal rule document and global agent instructions so
  the same behavior applies to other projects, not just XiaoNian.
- Falsification checks: the diff must not contain secrets or token values, must
  not claim hardware evidence, must not claim exhaustive GitHub coverage, must
  not copy or authorize third-party AGPL/GPL source, must not mark the active
  goal complete/blocked, and must not weaken the current native-desktop
  verifier blockage.

### Result

- `implemented`: the complete requirements charter now explicitly converts the
  user's critique into reusable defect classes and requires each future
  UI/product slice to start from a capability responsibility table, `main` and
  first-party feature-depth comparison, sibling-surface audit, blocker/repair
  mapping and evidence level.
- `implemented`: the managed ledger and roadmap now make product-coherence
  sibling audit the next P0 gate before additional UI implementation. The
  ledger records that pet-only deep functions must move into complete
  main-client configuration/workbenches when they exceed bounded shortcuts.
- `implemented`: the verification matrix now keeps full frontend/native visual
  acceptance `blocked` for this exact worktree until the current pet verifier,
  full information architecture, `main` depth comparison, sibling audit and
  full matrix evidence are completed.
- `implemented`: the public-source snapshot now adds OpenEStimCtrl candidates
  as AGPL-3.0 isolated references while preserving `MrLing1202/st-iot-bridge`
  and `MrLing1202/ycy-controller-public` as first-party/user-authorized assets.
- `implemented`: `/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md`,
  `/Users/apple/.codex/AGENTS.md` and `/Users/apple/AGENTS.md` now state that
  long-form visions, corrections, ownership clarifications and active-objective
  requests must be persisted as concrete project facts; an uneditable running
  active goal must not be mislabeled complete or blocked just to rewrite it.
- Verification: `git diff --check` passed, `npm run test:delivery` passed 15
  tests, and direct credential-shape scans over the edited desktop/global files
  returned no matches. A broad repository scan reported only pre-existing
  documentation-policy terms such as `user-author` and `flask-socketio`; no
  literal token, key or private credential value was added.

### Hostile Review Before Checkpoint

- The diff changes planning, research, verification and global rule documents
  only. It adds no physical-device transport, no output path, no copied
  third-party code and no UI code that could bypass the still-blocked native
  visual acceptance.
- The active goal remains active. This round records future replacement rules
  but does not claim the active objective is complete, blocked, or newly
  created.
- OpenEStimCtrl is recorded as current public prior art with strong-license
  isolation; the wording does not grant permission to copy AGPL source into
  this repository.
- Residual risk: this round makes the requirements harder to forget but does
  not implement the next UI correction. The next safe slice remains a current
  runtime product-coherence audit followed by the smallest implementable
  repair, likely around native conversation-first desktop responsibility and
  unified waveform/state projections after the pet compact-mode verifier is no
  longer blocking visual evidence.
- Quality dimensions: functionality unchanged for runtime code and improved
  for planning traceability; safety unchanged at runtime and improved in
  source-boundary and evidence gates; evidence integrity improved through
  active-state clarity and updated verification matrix; installation unchanged;
  compatibility unchanged; UX improved in requirements but still `blocked` for
  implementation; performance unchanged; maintainability improved through
  generic rule consolidation; observability improved in ledgers; security
  unchanged at runtime and improved in first/third-party source handling.

## 2026-08-09 Semantic Safety Projection And Settings Controls

Base commit and rollback point: `bc84c06` (`docs: harden gddz long-term
operating rules`). The worktree was clean after that checkpoint. No
physical-device output is authorized in this round.

### Before Action

- Entry and context evidence: this round continues after the documented
  `verify-entrypoints`, `/Users/apple/.agent/DEVELOPMENT.md`, repository
  `AGENTS.md`, roadmap, complete requirements charter, managed ledger and
  verification matrix rereads recorded in the immediately preceding ledger
  entry. The active goal remains active and is not recreated.
- UI skill evidence: current round reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md` and `references/pro-rules.md`, then ran
  `desktop companion safety control settings semantic switches consent
  contextual status device ownership` and `Vue desktop settings safety consent
  switch dialog form controls focus`. Selected semantic controls, visible
  system status, progressive disclosure, form feedback, disabled-state clarity,
  focus management, state preservation, touch target minimums and no nested
  scroll as relevant rules. Rejected card-pile polish, checkbox-style consent,
  hidden advanced repair, hover-only status and density/truncation shortcuts.
- Baseline audit: `SettingsPanel.vue` still renders device-control total
  enablement, safety consent, strength and shock permissions as the same
  `type="checkbox"` treatment. It does not expose YCY/DG-Lab channel switches
  beside the legacy strength/shock channels, and model configuration is only a
  tiny header badge. `DesktopShell.vue` projects only connection state in the
  header; it does not show current device, output zero/nonzero, safety consent,
  model readiness or repair paths near the product shell. `RealtimeControlHud`
  shows permission reasons in test cards, but without a contextual repair
  action and without parent/child safety hierarchy.
- Root cause: persistent state, command, consent and read-only status were
  visually flattened. The UI delegated prerequisite discovery to users moving
  between pages or waiting for failed commands/toasts, instead of projecting
  authoritative state at the point of action.

### Decision And Planned Falsification

- Add one concise global context strip below the native header. It projects
  selected device, connection/watchdog, safety/control readiness, model
  readiness, output zero/nonzero and a first repair action without creating a
  second editor.
- Convert settings binary states to switch semantics with parent/child gating:
  global device control owns strength, shock, YCY/Yokonex and DG-Lab channel
  switches. Safety consent becomes a review/confirm/revoke flow, not a switch
  or checkbox. Model readiness becomes a first-class Settings section without
  accepting or rendering secret values.
- Add contextual repair buttons in the realtime test pane so blocked output
  actions can open Settings or Devices and return through the normal shell.
- Falsification cases: tests must fail if safety consent is still a checkbox,
  if the global context strip disappears, if settings lacks YCY/DG-Lab semantic
  switches, if child channels are not disabled by the parent gate, or if model
  repair remains only a hidden/advanced detail. No code may send physical
  output or add device transport/runtime logic.

### Result

- `mock-tested`: the native desktop shell now adds a concise context strip for
  selected device, output zero/nonzero, safety/control readiness, model
  readiness and first repair destination. It does not create a second editor;
  repair navigates to Settings, Devices or Control through the existing shell.
- `mock-tested`: realtime short-test cards no longer leave blocked actions as
  dead disabled buttons. They show the current safety reason and a contextual
  repair command while preserving the existing two-click 0.5-second output
  confirmation path for allowed mock/simulator states.
- `mock-tested`: Settings separates persistent switches, command buttons,
  versioned safety review/revoke and read-only model state. Global device
  control visibly gates strength, shock, YCY/Yokonex and DG-Lab switches; safety
  consent is no longer bound to `form.consent` through a checkbox; model
  readiness is visible without accepting or rendering secret values.
- Verification: `npm run test:frontend` passed 106 tests, `npm run build`
  passed, `npm run test:delivery` passed 15 tests and `git diff --check`
  passed. A focused added-line credential scan matched only policy text and the
  public environment-variable name `DEEPSEEK_API_KEY`, not a literal secret.
  A current Playwright CDP inspection with explicit unreachable
  `CONTROL_PANEL_URL=http://127.0.0.1:9` passed for `.app-context-strip` and
  Settings semantic controls, produced screenshots under
  `output/playwright/semantic-safety-settings/`, confirmed no consent checkbox,
  parent-gated channel fieldset, no password/key/token input fields, correct
  device repair routing for the visible `主客户端未连接` blocker, no text-fit
  failures in checked selectors and no page/console errors.
- `blocked`: full visual acceptance remains incomplete. The existing
  `scripts/verify-native-desktop.js` run captured current conversation, device
  and control pages, then failed in the pet-geometry section while waiting for
  compact pet mode after `setPetMode`. That failure is not caused by physical
  hardware and no output was authorized, but it means this exact worktree does
  not have a fresh passing native-desktop script result. Full width/theme/zoom,
  settings/dialog, reduced-motion, keyboard, long-text, low-resource and
  packaged Electron matrices remain unproved.

### Hostile Review Before Checkpoint

- The diff adds no BLE, MQTT, firmware, physical-device transport, copied
  control-panel runtime or third-party source. All new navigation remains inside
  the XiaoNian shell and backend seam.
- The repaired UI still has product-depth debt: Settings is semantically
  clearer, but the broader desktop information architecture still contains
  duplicated/shallow workspaces and the unified waveform workspace is not built.
  The context strip is a projection, not a substitute for contextual gating in
  every future output workflow.
- Hostile review found and fixed a sibling-priority defect before checkpoint:
  the context strip originally showed `主客户端未连接` while routing to Settings
  because an unshown model blocker took precedence. The repair target now
  follows the visible blocker first; model repair is used only when no output
  blocker is present.
- The settings screenshot is improved against the checkbox/hidden-model defect
  class, but it is not accepted as award-level design. Remaining visual risks
  include oversized operational headings, repeated large cards, incomplete
  narrow/zoom inspection and pre-existing low-contrast control surfaces.
- Quality dimensions: functionality improved for repair navigation and settings
  semantics; safety improved in visible gating and revoke behavior but unchanged
  for backend enforcement; evidence integrity improved through adversarial
  contract tests and current browser inspection; installation unchanged;
  compatibility unchanged; UX improved for the targeted defect class and still
  `blocked` for full product acceptance; performance unchanged; maintainability
  improved by contract tests; observability unchanged; security unchanged at
  runtime and improved by keeping model secrets environment-only.

## 2026-08-09 Long-Term Charter And Universal Rules Hardening

Base commit and rollback point: `a533987` (`fix: implement native pet two-state
geometry`). The worktree was clean at the start of this documentation round.
No physical-device output is authorized, and the existing active goal remains
active rather than being completed, blocked or recreated.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `docs/plan/product-roadmap.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/plan/2026-08-08-gddz-long-term-action-plan.md`,
  `docs/plan/managed-delivery-ledger.md`,
  `docs/test/current-verification-matrix.md`, the desktop universal rule
  document and the two global AGENTS files before editing.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md` and `references/pro-rules.md`. Ran current
  searches for `desktop companion safety control settings semantic switches
  consent contextual status device ownership` and `Vue desktop settings safety
  consent switch dialog form controls focus`. Selected visible system status,
  semantic controls, form feedback, progressive disclosure, focus management,
  disabled-state clarity, state preservation, touch target minimums and
  no-nested-scroll rules. Rejected marketing hero patterns, generic card piles,
  density/font/truncation workarounds, hover-only gestures and checkbox-style
  consent for high-risk authority.
- Public-source refresh evidence: `gh search repos "yokonex"`,
  `"YCY-YOKONEX"`, `"dglab"`, `"DG-Lab"`, `"郊狼 WebSocket"`,
  `"dglab websocket"`, `"DG-Lab-Coyote Game"`, `"buttplug dg-lab"` and
  `"dungeonlab-open"` were run on 2026-08-09. The search produced additional
  public candidates and also showed that some query forms return empty results;
  therefore the durable claim remains a dated, auditable search snapshot, not
  an impossible assertion that the whole changing GitHub corpus has no
  omissions.
- Latest-commit decay risk: the native pet geometry checkpoint solved a real
  interaction defect, but a long-running product can still decay if the active
  objective, project charter, research inventory and global rules do not keep
  the user's later criticisms as hard constraints. The main risks are
  accidental active-goal replacement, first-party source misclassification,
  old-terminal UI resurrection, state islands, shallow duplicate workspaces,
  missing XiaoNian conversation as the primary journey and safety controls
  being rendered as generic checkmarks again.

### Decision And Planned Falsification

- Harden project documents so the next implementation round starts from the
  refactored `main` desktop client and user-approved GDDZ responsibilities,
  not from a browser-plugin, backend-terminal or full-page device-access mental
  model.
- Record that active-goal rebuilding is only needed if the user clears or
  authorizes replacing the existing active object; the durable source for that
  future objective is the project requirements charter plus the managed ledger,
  not a partial memory of the chat.
- Expand the public prior-art snapshot with the 2026-08-09 search terms and
  newly observed candidates while keeping all non-user-authored code under
  license and clean-room review.
- Strengthen the desktop universal rule document and global agent rules so they
  generalize beyond XiaoNian: user-reported examples trigger sibling defect
  expansion, legacy systems are behavior evidence rather than UI architecture,
  complete user workflows beat page/module organization, and evidence language
  remains explicit.
- Falsification checks: document diffs must contain no token/license secret
  material, no hardware acceptance claim, no third-party source-copy permission
  claim, no statement that public search is exhaustive, no active-goal
  completion claim and no wording that reclassifies the old plugin/terminal as
  the desktop product template.

### Result

- `implemented`: project requirements, roadmap, long-term plan, managed ledger,
  verification matrix and public-source snapshot now preserve the user's later
  corrections as durable constraints: XiaoNian conversation is the native
  desktop default, device access is not the first-page product job, old terminal
  and plugin HUD surfaces are behavior/compatibility evidence only, model
  configuration is a first-class repair workspace, safety consent is not a
  checkbox, waveforms/Pulse/YCY replay converge into one workspace, and future
  active-goal replacement must be generated from persistent project records.
- `implemented`: `/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md`,
  `/Users/apple/.codex/AGENTS.md`, `/Users/apple/AGENTS.md` and
  `/Users/apple/.agent/DEVELOPMENT.md` were hardened with cross-project rules
  for proactive defect expansion, mature-client core journeys, legacy-system
  migration boundaries and generated-scaffolding checks.
- `implemented`: the 2026-08-09 public GitHub search refresh is recorded in
  `docs/research/2026-08-08-gddz-public-device-ecosystem-snapshot.md`, including
  both newly observed candidates and the fact that some queries returned empty
  results. This is not claimed as exhaustive coverage of all public GitHub.
- Verification: `npm run test:delivery` passed 15 tests, `git diff --check`
  passed, and a focused added-line credential-shape scan passed after a first
  broad scan produced a false positive on a normal commit SHA in documentation.
  No code path, package artifact or physical-device behavior was changed.

### Hostile Review Before Checkpoint

- The diff does not contain literal token/license secret values, only policy
  references telling future agents not to expose them. No hardware-tested,
  ready, release or full-function-equivalence claim was added for YCY/Yokonex,
  DG-Lab, desktop UI or the active goal.
- Public-source language uses dated search terms and candidate lists rather
  than claiming absolute no-omission coverage. Third-party and unconfirmed
  repositories remain license-reviewed references, while only user-authored or
  explicitly authorized `MrLing1202` sources are first-party.
- Remaining risk: this round hardens durable memory but does not implement the
  next UI slice. Settings semantic switches, versioned safety consent,
  contextual shell state, model repair deep links and unified waveform
  workspace remain unfinished implementation work.
- Quality dimensions: functionality unchanged for runtime code and improved
  for planning traceability; safety unchanged at runtime and improved in
  documented gates; evidence integrity improved through dated search and
  explicit active-goal state; installation unchanged; compatibility unchanged;
  UX improved in requirements but still blocked in implementation; performance
  unchanged; maintainability improved by reducing future ambiguity; observability
  improved in ledgers; security improved in source-boundary rules with no new
  secret exposure found.

## 2026-08-09 Native Pet Two-State Geometry

Base commit and rollback point: `1b39f89` (`checkpoint: preserve blocked native
pet bounds mechanics`). That checkpoint intentionally preserved the lower-level
bounds IPC while recording product acceptance as `blocked`. No physical-device
output is authorized in this round.

### Before Action

- Entry and context evidence: `node /Users/apple/.agent/verify-entrypoints.js`
  passed. Reread `/Users/apple/.agent/DEVELOPMENT.md`, repository `AGENTS.md`,
  `docs/plan/product-roadmap.md`,
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`,
  `docs/test/current-verification-matrix.md`,
  `docs/plan/2026-08-04-xiaonian-client-repository-migration.md` and
  `integrations/sillytavern/README.md`. Current branch is `GDDZ`, merge base
  with `main` is `140f87c`, and inherited dirty work was limited to native pet
  geometry code/tests and `scripts/verify-native-desktop.js`.
- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md` and `references/pro-rules.md`. Ran current
  searches for `desktop floating AI companion compact orb popover resize drag
  visible boundaries keyboard accessibility`, `desktop companion productivity
  tool restrained glass contextual safety direct manipulation`, `Vue pointer
  keyboard resize draggable window accessibility focus touch` and
  `animation accessibility z-index loading focus resize floating desktop`.
  Selected visible direct-manipulation boundaries, keyboard access, semantic
  Vue buttons/ARIA, visible focus, no hover-only gestures, stable motion and
  current-runtime visual inspection. Rejected the generated landing-page
  hierarchy, Inter recommendation, decorative palette direction and any density
  or invisible-window workaround because the task is an operational desktop
  overlay with established product language.
- Latest-commit decay: the previous checkpoint proved sender-scoped IPC and raw
  OS movement, but still let the collapsed orb live inside a large transparent
  `420x620` BrowserWindow. That meant the visible object could not reach the
  top work area and card resize handles followed invisible edges rather than the
  card the user could see.
- Root cause: geometry state conflated three meanings: OS window bounds,
  compact orb placement and expanded card size. Persisting only one rectangle
  made collapse/expand a visual CSS state instead of two real native window
  layouts.
- Siblings and hidden risks: mode switching, direct orb resize, card-edge
  resize, keyboard movement, cancelled gestures, corrupt or legacy state,
  negative-coordinate displays, renderer authorization and restart restoration
  all share the same contract. If any path keeps raw bounds as authority, the
  old transparent-window defect can reappear.

### Decision And Planned Falsification

- Replace the single bounds model with a layout model: `mode`, `orbAnchor`,
  `orbDiameter` and `cardSize`. Project compact mode to visible orb plus hit
  padding; project expanded mode to visible card plus hit padding. Keep hit
  padding small and allow it to extend beyond the work-area edge so the visible
  orb can align at the top/left boundary.
- Keep pet layout IPC sender-scoped to the pet renderer. The main renderer may
  show or recreate the pet but cannot read, move, resize or switch pet geometry.
- One step: prove compact/expanded projections, persistence migration and live
  Electron edge/resize behavior. Ten steps: add main-client controls for native
  orb/card preferences, then run multi-display, DPI, restart, packaged and
  low-resource evidence. Hundred steps: the same layout contract should survive
  future Windows/Linux/macOS packaging, detachable displays and alternate pet
  renderers without copying geometry math into CSS-only surfaces.
- Counterfactual: native OS resize borders might be more familiar on some
  platforms. They remain a possible platform supplement later, but the current
  cross-platform contract must still expose visible card/orb handles and
  keyboard alternatives because transparent frameless overlays cannot rely on
  default chrome.
- Falsification cases: v1 bounds migration; corrupt/symlink state rejection;
  compact window size equals orb diameter plus padding; expanded window size
  equals card size plus padding; large negative movement aligns the visible orb
  to the work-area top/left; direct orb resize changes diameter and native
  bounds; visible southeast card handle changes card size; main renderer
  authorization failure; stale/duplicate sequences; cancellation restoration;
  current Electron screenshots and text-fit checks.

### Result

- `mock-tested`: `scripts/verify-native-desktop.js` connected to current
  Electron CDP `127.0.0.1:9224`, verified separate main and pet renderers,
  confirmed main cold-start conversation, captured device/control pages, proved
  compact `88x88` pet bounds, moved the visible orb to the top/left edge,
  resized the visible orb to `116x116`, expanded to a card whose native bounds
  equal visible card size plus padding, resized the visible southeast card
  boundary, checked key pet/main text fit and focused the main client from the
  pet. Screenshots are under `output/playwright/native-desktop/`.
- `mock-tested`: `npm run test:electron` passed 42 tests, `npm run
  test:frontend` passed 104 tests, `npm run build` passed and `npm run
  test:delivery` passed 15 tests. `git diff --check` passed after the
  documentation update, and a focused added-line credential scan found no
  credential-shaped additions after excluding diff file headers.
- Mutation negative control: a temporary Node require hook removed the
  `event.sender !== window.webContents` check from `electron/lifecycle.js`.
  `node --test tests/electron/lifecycle.test.js` failed as expected with one
  subtest failure, proving the pet-renderer authorization guard is protected by
  a live regression test.
- `blocked` for full product acceptance: this round did not prove multi-display
  continuous movement beyond the simulated negative-coordinate contract, DPI
  changes, display disconnect/reconnect, packaged macOS/Windows/Linux behavior,
  fresh install, low-resource performance, restart persistence in a packaged
  profile or real-user acceptance. Main-client controls for native orb/card
  sizes also remain future work.

### Hostile Review Before Checkpoint

- Latest dirty-diff review finds no physical-device output path and no
  control-panel transport copy. The changed surface is Electron pet geometry,
  pet preload IPC, pet renderer gestures/styles, native verification and
  adversarial tests.
- The main renderer can show or recreate windows but cannot call pet layout,
  move or resize IPC; `preload.js` exposes only fixed bridge functions, not raw
  BrowserWindow mutation. Gesture persistence is suppressed while a cancellable
  interaction is active, and cancelled card resize restores the base layout.
- Remaining risk: the live CDP verifier exercises one current display and a
  simulated negative-coordinate unit contract, not every attached monitor/DPI
  topology. Visual acceptance is therefore narrower than the final product
  matrix and must stay recorded as `mock-tested`, not accepted/released.
- Quality dimensions: functionality improved for the native pet geometry slice;
  safety improved through pet-only IPC and negative control; evidence integrity
  improved through live Electron CDP plus mutation; installation unchanged;
  compatibility unchanged for packaged platforms and unknown beyond local
  Electron; UX improved for the reported orb/card boundary defect but remains
  blocked for full product review; performance unknown beyond local runtime;
  maintainability improved by centralizing layout projection; observability
  unchanged; security improved at the IPC sender boundary.

## 2026-08-09 Native Pet Window Move And Resize

Base commit and rollback point: `c7e3b7f` (`docs: define deep desktop
capability ownership`). The architecture-only checkpoint is clean and
recoverable. No physical-device output is authorized in this round.

### Before Action

- UI skill evidence: reread `ui-ux-pro-max/SKILL.md`, its desktop/web quick
  reference and professional pre-delivery rules, then ran the design-system
  search for `desktop companion waveform workspace safety control minimal
  liquid glass`, the UX search for `single authoritative workspace progressive
  disclosure realtime safety keyboard resize`, and the Vue stack search for
  responsive workspace accessibility/performance/forms on 2026-08-09. Selected
  one authoritative workspace, visible state, progressive disclosure, stable
  dimensions, keyboard alternatives, drag threshold, focus visibility and
  parallel light/dark verification. Rejected density modes, font shrinking,
  truncation, nested scrolling and hover-only gestures as ways to hide broken
  hierarchy or fit.
- The 2026-08-09 user review and live transparent screenshots falsified the
  original geometry assumption. Although OS bounds changed, the collapsed pet
  retained a large `420x620` transparent window and placed its visible orb at
  the bottom. Clamping that window to the work area therefore prevents the orb
  from reaching the upper display. Resize targets likewise track the invisible
  BrowserWindow perimeter rather than the visible expanded-card border. The
  current implementation remains an intermediate lower-level mechanism, not
  accepted pet UX.
- This follow-up UI round reread `ui-ux-pro-max` and searched `desktop floating
  companion compact orb popover resize drag visible boundaries keyboard
  accessibility`; selected visible focus, complete keyboard access, semantic
  controls and stable direct-manipulation boundaries. The Vue-specific query
  returned zero results, so no stack recommendation is claimed; general desktop
  UX and project rules govern the redesign.
- Root cause: `XiaoNianPet.handlePointerDown()` returns immediately on the
  native pet surface, so the old DOM-coordinate drag path never moves the
  operating-system window. The BrowserWindow is fixed at `420x620` with
  `resizable: false`; the small CSS app-region strip is neither the orb gesture
  users expect nor an accessible resize mechanism.
- Hidden risk: exposing raw BrowserWindow bounds through preload would let the
  main renderer or compromised content move arbitrary windows, submit NaN or
  extreme values, replay stale gestures, race updates and strand the pet on a
  disconnected display. Reusing backend pet `position` would also conflate DOM
  coordinates with OS display coordinates and corrupt cross-surface settings.
- Siblings: native border dragging, orb dragging, custom edge handles, keyboard
  movement, startup restoration, pet recreation and display topology changes
  all share the same bounds contract. They must not implement separate clamp or
  persistence rules.
- Baseline evidence: `35/35` Electron tests and current Electron screenshots
  prove only separate-window lifecycle and fixed rendering. They do not prove
  OS movement, boundary resizing or persistence.

### Decision And Planned Falsification

- Add a main-process-only bounds module with strict finite integer bounds,
  `320x360` minimum, bounded maximum, display work-area selection, edge-aware
  resize math and an atomic user-data store separate from pet appearance
  preferences.
- Add a gesture-scoped IPC contract. Only the current pet webContents may begin,
  update or end an interaction. Updates require the current opaque interaction
  id, a strictly increasing safe-integer sequence and bounded deltas; stale,
  malformed and main-window calls fail without moving the window.
- Add visible eight-edge resize targets plus an accessible move handle. The orb
  itself starts native movement with a five-pixel drag threshold while a click
  still opens it. Arrow keys move or resize; Shift accelerates the step.
- One step: implement and unit-test the contract. Ten steps: verify live
  Electron move/resize, restart, expand/collapse, themes, min/max and text fit.
  Hundred steps: preserve the same bounds adapter across Windows, macOS, Linux
  and future display-density changes. Counterfactual: native OS resize borders
  may be more familiar on a platform; keep `resizable: true` as a supplement,
  but custom handles remain the cross-platform and keyboard contract.
- Falsification cases: NaN/Infinity/string/huge deltas; unknown edge; main
  sender; stale id; duplicate/out-of-order sequence; cancel; min/max; negative
  monitor coordinates; move across displays; stored malformed/oversized JSON;
  symlink state file; window destruction mid-gesture; recreate and restore.

### Result

- `mock-tested` at the lower-level contract only: 40 Electron tests and 103
  frontend tests pass in the current worktree. `npm run build`,
  `npm run test:delivery`, `git diff --check` and a focused added-line
  credential scan also pass. Current Electron at `1180x800` proved separate
  renderers, OS move, southeast resize and exact-bounds restore. Atomic
  `window-state.json` was written with mode `0600`.
- Mutation negative control: an isolated temporary copy removed the
  `event.sender === petWindow.webContents` authorization guard from
  `electron/lifecycle.js`; `node --test tests/electron/lifecycle.test.js`
  failed in `allows only the pet renderer to move and resize within display
  bounds with monotonic gestures`, proving the sender-boundary regression test
  is live rather than ceremonial.
- `blocked` for product acceptance: collapsed/full geometry is wrong, full-screen
  orb reachability is false, visible-boundary resizing is false and direct orb
  size adjustment is absent. Replace it with the two-state geometry in
  `docs/plan/2026-08-09-gddz-complete-requirements-charter.md` before acceptance.

### Hostile Review Before Checkpoint

- Latest dirty-diff review finds no new physical-device output path; all changes
  are Electron bounds, preload IPC, pet-renderer gestures, contract tests and
  planning evidence.
- The remaining high finding is product geometry, not the raw IPC contract:
  collapsed mode still carries invisible `420x620` window area, and resize
  handles map to the hidden BrowserWindow perimeter. This checkpoint is a
  recovery point for lower-level bounds mechanics only.
- Quality dimensions: functionality improved at lower-level bounds only; safety
  improved through sender-scoped IPC and mutation proof; evidence integrity
  improved through focused tests and negative control; installation unchanged;
  compatibility unchanged and still unproved for packaged platforms; UX remains
  blocked for product acceptance; performance unknown beyond ordinary local
  execution; maintainability improved by centralizing bounds math; observability
  unchanged; security improved at the IPC sender boundary but still requires
  later release red-team gates.

## 2026-08-09 Capability Depth And Duplicate Responsibility Audit

Base commit and rollback point: `49f2f6a` (`fix: make xiaonian conversation
the desktop default`). The worktree was clean and the global managed-development
entrypoints passed before this round. No physical-device output is authorized.

### Before Action

- Latest-commit decay: the conversation-first correction removed the most
  surprising cold start, but retained a five-page shell that cannot reach
  several already implemented capabilities. The prior ledger named waveform
  overlap as a residual without first creating an executable responsibility
  matrix, so subsequent code could still have added another shallow entry.
- Root cause: product responsibilities were documented at page level rather
  than end-to-end task level. Generic waveform authoring, DG-Lab pulse replay
  and YCY recording/audio therefore each own import, preview, target selection,
  confirmation, playback and stop. Role-card and pet-preference workbenches are
  similarly trapped inside the global pet while the main Settings page cannot
  reach them.
- Sibling findings: main and pet duplicate voice and screen actions without a
  full permission/history surface; two frontend components duplicate a fixed
  three-play catalog while the backend has eight game flow types; story and
  feedback appear in copy/roadmap but have no product object; the device page
  explains external ownership but cannot yet launch the independent client.
- False-positive risk: source-contract tests assert that the three hard-coded
  pressure plays remain present, which can stay green while five backend game
  families remain unreachable. Component tests can also pass three independent
  replay flows without proving a user can discover or safely switch between
  them in the native desktop.

### UI Skill And Decision Evidence

- Reread `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md` and
  `references/pro-rules.md`. Invoked design-system search with `desktop AI
  companion creative control workspace capability architecture deep tools
  restrained glass`, variance 5, motion 3 and density 6; invoked UX searches
  for duplicate responsibilities/progressive disclosure and desktop
  drag/resize/z-index; invoked Vue guidance for responsive forms, charts,
  timelines, keyboard and accessibility.
- Selected: one authoritative workspace per capability, progressive
  disclosure, explicit current state, stable navigation, semantic controls,
  keyboard alternatives to drag, a defined z-index scale and one task chain
  across imports and brands.
- Rejected: the generated purple/pink landing-page palette, personalized hero,
  ambient decorative motion and dark-mode-first recommendation because they
  conflict with the existing restrained light/dark product language, desktop
  tool context, performance goals and the rule against decoration replacing
  information architecture.

### Decision, Horizons And Planned Falsification

- Chosen architecture: five first-level destinations remain, but `工作区`
  becomes the one-level host for waveform, gameplay, story and screen work.
  Editors live in the main client; the pet keeps only immediate, reversible
  shortcuts and explicit links to full workspaces. SillyTavern stays an
  independent compatibility HUD.
- One step: persist the complete capability matrix, then implement bounded
  native pet window move/resize before changing feature navigation. Rollback is
  this base commit plus the architecture-only checkpoint that follows.
- Ten steps: consolidate waveform source adapters, timeline, device mapping,
  safety arming, playback ownership, feedback and history; move role and pet
  settings into main Settings; drive all eight game entries from shared data;
  establish full screen/voice/story/feedback paths.
- Hundred steps: every later brand, format, platform and plugin adds an adapter
  to a stable task contract, not another mini-product. Pre-mortem: a universal
  workspace could become a bloated lowest-common-denominator editor. The
  countermeasure is to unify stages and ownership while keeping genuinely
  unique brand controls inside the mapping stage.
- Falsification: inventory every frontend entry against backend routes; prove
  each capability has exactly one primary workspace; reject full editors in the
  pet; mutate native bounds beyond every display edge; exercise stale and
  concurrent move/resize IPC; prove all waveform sources enter one normalized
  preview and cannot concurrently own playback; prove the relevant tests fail
  if a duplicate entry or stale confirmation is reintroduced.

### Current Result

- `implemented`: `docs/plan/2026-08-09-desktop-capability-responsibility-audit.md`
  records the main/pet/compatibility ownership, missing depth, evidence and
  unified waveform stages. It explicitly treats `main` as a capability baseline
  rather than a final layout template.
- `blocked`: no product behavior has changed in this architecture checkpoint.
  Native pet OS-window movement/resizing and the unified native waveform
  workspace are the next two implementation slices.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged, clarified | Missing and duplicate workflows are now explicit; no runtime change yet |
| Safety | improved | Unified playback ownership and stale-arming invalidation are acceptance requirements |
| Evidence integrity | improved | Green component tests can no longer stand in for native discoverability or end-to-end depth |
| Installation | unchanged | No package or installer change |
| Compatibility | improved | Main, pet, independent control client and Tavern responsibilities are explicit |
| UX | improved, blocked | Target IA and task chains are defined; implementation and user acceptance remain blocked |
| Performance | unchanged | No runtime behavior changed |
| Maintainability | improved | New formats and brands must use adapters rather than duplicate products |
| Observability | improved | Playback owner, source, target, progress and recovery are required visible states |
| Security | unchanged | No IPC or data path changed in this checkpoint |

## 2026-08-08 Conversation-First Device Boundary Correction

Base commit and rollback point: `45fad44` (`checkpoint: restore native
companion shell and global pet`). That checkpoint is recoverable and
`mock-tested`, but remains visually in review. No physical-device output is
authorized in this round.

### Before Action

- Root cause: the restored shell treated a device page as a primary onboarding
  destination even though repository ownership assigns discovery, pairing,
  provisioning, firmware and physical transports to the independent main
  client. Persisting the last navigation destination also allowed a cold reload
  to bypass the intended XiaoNian conversation default.
- The first live conversation screenshot looked like naked HTML because the
  long-running Vite process retained a stale CSS import graph while accepting
  the new Vue module through HMR. A full renderer reload applied the stylesheet.
  Visual verification must reload first and assert a companion layout sentinel,
  not merely wait for the DOM test id.
- Sibling review found the responsive header declares four columns for five
  navigation items below `900px`, which can strand Settings on an accidental
  second row. The same round must verify all five destinations at every required
  width instead of inspecting only the reported page.

### Decision, Alternatives And Horizons

- Chosen: every cold renderer load starts on XiaoNian conversation; navigation
  remains in memory while the hidden main window stays alive. The secondary
  device page lists only currently online authorized devices, discloses offline
  authorization history separately, explains control ownership through status
  facts, and offers only safe refresh, selection, settings/control navigation
  and return-to-conversation actions.
- Rejected: deepen XiaoNian into a pairing center. It duplicates the independent
  main client and would either copy forbidden transports or present controls
  that cannot truthfully work.
- Rejected: keep restoring the last page on process restart. Convenience is
  outweighed by the surprise of launching a companion product into diagnostics,
  settings or device context with no visible conversation.
- One step: remove navigation persistence, rewrite the device page, fix the
  five-item responsive track and update the native verifier to start from and
  capture the conversation surface after a real reload.
- Ten steps: the independent main client can later expose a bounded launch or
  deep-link contract without moving pairing state into XiaoNian; authorized
  capability changes will continue to arrive through the existing backend seam.
- Hundred steps: desktop, mobile and embedded companions may present different
  device context, but transport ownership and safety authority remain stable.
  Counterfactual: if the products are later merged into one executable, this
  separation may create an extra handoff; the cheapest validating experiment is
  still an explicit launch contract, not speculative transport duplication.

### Planned Falsification

- Set valid and hostile stale navigation values before reload and prove the
  native conversation is always the initial page.
- Assert XiaoNian device markup contains no scan, pair, provision, firmware,
  BLE, MQTT or setup flow and still exposes online/offline authorization,
  selected-device persistence, safety state, refresh and return to conversation.
- Reload the exact Electron renderer, assert `.companion-workspace` computes to
  a grid, capture conversation/device/control/pet, and measure all stable labels
  for clipping, overlap, vertical writing and document overflow.
- Exercise light/dark, empty/offline and long-device-name states at focused
  desktop widths during review. The full `320/375/768/1024/1440/1920`, zoom,
  keyboard, reduced-motion, packaged and user-acceptance matrices remain
  required before visual acceptance.

### Result And Hostile Review

- `mock-tested`: 100 frontend tests and the production Vite build pass. The
  cold-start shell no longer reads or writes a persisted desktop destination,
  so a deliberately stale `devices` value still reloads into the XiaoNian
  conversation workspace.
- Current Electron CDP at `1180x800` reloaded both renderer targets, asserted
  the companion stylesheet sentinel, captured light/dark conversation, the
  secondary device page, native realtime control, and collapsed/expanded pet.
  Stable text-fit checks found and corrected two inherited pet line-box clips;
  all checked labels then had positive dimensions, horizontal writing and no
  scroll overflow. No physical output was requested.
- The device page now has no scan, pair, provision, firmware or transport
  command. It separates online devices from collapsed authorization history and
  does not auto-select an offline history entry. Its screenshot is evidence for
  the ownership boundary only, not final visual acceptance.
- A repeated-run failure showed the verifier inherited an already-expanded pet;
  it now normalizes that state. A renderer `window.close()` attempt was removed
  because it destroys the CDP target and is not equivalent to an operating
  system close-button event; native close/hide remains covered by Electron unit
  tests rather than misrepresented as visual evidence.
- User review exposed the larger residual: the desktop shell still makes too
  few capabilities reachable and distributes related workflows shallowly.
  DG-Lab pulse replay, generic waveform authoring and YCY recording/audio are
  overlapping waveform/source/playback responsibilities; pet chat, screen,
  role and preference surfaces also need explicit full-workspace versus quick-
  control ownership. This blocks acceptance and becomes the next architecture
  round rather than a list of additional navigation buttons.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved, blocked | Conversation is the cold-start destination and device commands match repository ownership; broad desktop feature reachability remains incomplete |
| Safety | unchanged | Emergency stop and scheduler authority were not changed; no physical output occurred |
| Evidence integrity | improved | Both renderers reload, stylesheet presence is asserted and false close-path evidence was removed |
| Installation | unchanged | Development Electron only; no package or fresh-install claim |
| Compatibility | improved | Device discovery/provisioning remain in the independent main client while authorized context remains readable |
| UX | improved, blocked | Naked-DOM, offline-history dominance, five-item navigation and line-box defects were corrected; capability depth and real-user acceptance remain blocked |
| Performance | unchanged | No new continuous loop or asset was added; no low-end measurement was run |
| Maintainability | improved | Device onboarding responsibility and cold-start behavior are explicit and contract-tested |
| Observability | unchanged | Existing refresh, connection and watchdog states remain visible |
| Security | unchanged | No new IPC, external URL or credential surface was added |

## 2026-08-08 Native Desktop Responsibilities And Global Pet Window

Base commit and rollback point: `d1189a3` (`feat: add safe YCY microphone
following`). The worktree was clean before this round. The current Electron
process was launched through development CDP `9224` without physical output;
baseline screenshots at 1180x800 show the device-access page reproducing the
legacy setup cockpit, realtime control rendering a component labelled
`酒馆桥接`, and `XiaoNianPet` overlapping both pages inside the main window.
Those screenshots are defect evidence, not an accepted design baseline.

User review also rejected the first native device-page implementation after its
real 1153x800 capture. That implementation removed the legacy terminal but was
only an architecture prototype: ten offline fixtures dominated the page, the
detail pane had low information value and excessive empty space, brand and
capability identity were weak, and the setup action exposed only a static
three-line handoff. It is not an accepted visual or functional baseline.
The follow-up proposal to deepen that page into a local device center was also
rejected before integration. Repository contracts and the user's clarification
agree that physical discovery/pairing belongs to the independent main client;
making device access XiaoNian's default task would duplicate ownership. The
unreferenced presentation helper prototype is removed. The new default surface
must instead restore XiaoNian conversation as a first-class native workspace,
with device information limited to authorized context and safe handoff.

### Latest Commit, Main Comparison And Hidden Risks

- `main@140f87c` is a grafted commit named `feat: restore reachable legacy
  xiaonian ui`; it is the post-migration repository baseline, but its frontend
  was intentionally restored as behavior inventory. `App.vue`, `DesktopShell`,
  `StudioView`, `ControlView`, `RealtimeControlHud` and the embedded pet are
  otherwise unchanged between `main` and the pre-round `GDDZ` shell. There is no
  newer native information architecture to copy from `main`.
- `DesktopShell` unconditionally mounts `XiaoNianPet`, so CSS `position: fixed`
  can never make it a desktop-global object. It is clipped to and destroyed with
  the main renderer, and currently obscures realtime controls.
- Electron owns only one `BrowserWindow`; closing it enters whole-app shutdown.
  A global pet therefore requires a second native window plus an explicit
  distinction between hiding the main window and quitting the application.
- `RealtimeControlHud` is a full-page wrapper around a floating/collapsible
  SillyTavern-shaped panel and visibly says `酒馆桥接`. This duplicates a
  compatibility surface instead of making device state, output, sensors,
  safety and the next action native desktop responsibilities.
- `StudioView` combines a six-region status cockpit, large setup hero, device
  spirit, game launcher, provision handoff and protocol vocabulary. The first
  device journey must retain safe handoff behavior without presenting the old
  backend terminal as the product.
- Two renderer windows will create two frontend runtime instances. They may
  independently read the backend, but backend safety remains authoritative and
  the pet renderer must not gain direct transport, token, provisioning or
  process-shutdown ownership.
- Hostile lifecycle review found that startup currently loads the main and pet
  windows in one `try` block. A pet-only renderer failure therefore replaces an
  already healthy main window with the generic renderer error page. It also
  found that closing or destroying the pet leaves `showPetWindow`, activation
  and second-instance handling unable to recreate it. Pet loading must have an
  independent error boundary, one in-flight creation owner and an explicit
  recovery path that never weakens main-window or backend availability.

### UI Skill Invocation And Selected Rules

- Reread `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md`,
  `references/pro-rules.md`, repository `AGENTS.md`, product roadmap, migration
  plan, SillyTavern boundary, desktop information-responsibility document and
  current verification matrix.
- Executed the design-system query `desktop AI companion IoT device control
  safety native minimal liquid glass` with variance 5, motion 3 and density 7;
  UX query `desktop application navigation native device onboarding realtime
  control progressive disclosure`; mandatory validation query `animation
  accessibility z-index loading`; and Vue stack query `desktop shell responsive
  navigation forms state lifecycle`.
- Selected: clearly separate primary and secondary navigation; keep current
  location visible; use progressive disclosure for protocol diagnostics;
  preserve visible focus, keyboard order, local loading/error recovery and
  reduced motion; define an explicit native window stacking policy; keep
  status and emergency stop visible; avoid horizontal scroll and nested
  unlabeled scrolling; retain the existing restrained light/dark liquid-glass
  language where it supports hierarchy.
- Rejected generated guidance: a marketing single-column hero, Inter font,
  red-dominant palette, dark-only cinema treatment, animated ambient blobs and
  GSAP scroll reveal conflict with the operational desktop product, established
  typography, low-end budget and the user's request for less plugin-like
  decoration.
- After the user's screenshot review, reread the same skill and project rules
  and executed `native desktop device manager setup pairing inventory online
  offline recovery information hierarchy polished` as a design-system query,
  `device onboarding search filter offline recovery empty state progressive
  disclosure status clarity` in the UX domain, and `Vue desktop device list
  modal focus management filters loading error responsive` for the Vue stack.
  Selected rules are online-first task priority, explicit search/filter state,
  useful no-result recovery, visible loading and error feedback, labelled
  status beyond color, keyboard focus restoration, and honest progressive
  disclosure of unavailable provisioning. Rejected results are landing-page
  bento/hero composition, editorial Bodoni typography, decorative streaming
  animation, a floating CTA and Pinia adoption for one local page; each would
  conflict with the existing application shell or add no current product value.
- After the user clarified that XiaoNian does not own device onboarding, reread
  `ui-ux-pro-max/SKILL.md`, `references/quick-reference.md` and
  `references/pro-rules.md`, then executed `AI desktop companion conversation
  native app calm playful glass accessibility` as a design-system query and
  `desktop companion conversation navigation progressive disclosure status
  controls` in the UX domain. Selected rules are conversation-first task
  priority, an immediately recognizable composer, persistent but subordinate
  safety context, predictable primary navigation, 44px interaction targets,
  visible disabled reasons, restrained motion and no decorative card nesting.
  Rejected results are marketing hero composition, dark-only cinematic styling,
  ornamental gradients and a dense device dashboard because they compete with
  the companion conversation or duplicate the independent main client.

### Alternatives, Horizons And Decision

- Chosen: one Electron process and backend with two BrowserWindows. A dedicated
  query-selected pet renderer shares only backend APIs and the isolated preload;
  the main shell does not mount the pet. The pet window is transparent,
  frameless, skip-taskbar and always-on-top; closing the main window hides it,
  while explicit application quit remains the sole owner of safe backend
  shutdown.
- Rejected: keep the pet in the main DOM and raise `z-index`. CSS cannot cross
  an operating-system window boundary, so it cannot satisfy global desktop
  layering or main-window lifecycle independence.
- Rejected for this milestone: a second executable/process for the pet. It
  multiplies backend, single-instance, updater and shutdown coordination before
  the independent-window contract is proven.
- One step: prove exact native window options, distinct URLs, main-close hide,
  pet survival, second-instance focus and explicit quit gating; then capture the
  actual two-window Electron composition.
- Ten steps: main-client settings can open/focus the pet, pet preference changes
  can update bounds/docking through bounded IPC, and role/voice/screen/link
  surfaces can be progressively separated without giving renderers device
  transport ownership.
- Hundred steps: desktop, mobile and embedded companions may use different
  presentation hosts while sharing backend contracts. Native window policy,
  platform permissions, updater lifecycle, multi-display persistence and
  accessibility remain platform-specific acceptance surfaces.
- Counterfactual: a permanently visible always-on-top window can itself become
  obstructive. The pet must offer collapse and an obvious way to reopen the
  main client; click-through and topmost levels must remain user-controlled in
  later policy work rather than silently swallowing input.
- Pre-mortem: the pet accidentally loads the full shell, the main shell still
  embeds a pet, main close quits the backend, a stale close handler hides during
  explicit quit, the pet inherits opaque background, second instance focuses
  the pet instead of the main window, controls retain Tavern wording, narrow
  labels clip, or a screenshot comes from a stale dev process.

### Planned Falsification And Acceptance

- Electron tests will assert two windows with distinct main/pet options and
  URLs, isolated/sandboxed preload, transparent frameless always-on-top pet,
  main close prevention plus hide, pet survival, second-instance main focus,
  and exact `ok:true` backend shutdown before explicit app exit.
- Adversarial Electron tests will inject a pet-only load failure and prove the
  healthy main renderer is not replaced by an error page, then retry through
  IPC. They will destroy the pet after startup and prove IPC, activation and a
  second-instance event recreate one pet window without creating a duplicate.
- The first native-CDP verifier attempt exposed a stale-state blind spot: the
  selected desktop page persists across runs, so waiting for a default device
  page can hang after an earlier control-page session. Acceptance now navigates
  explicitly to each page and records the current constrained native viewport;
  constructor defaults and minimum bounds remain separate unit-test evidence.
- The first strict inner-text measurement found the Chinese product title used
  a `15px/1.1` line box whose `scrollHeight` exceeded `clientHeight` by two
  pixels under the real macOS fallback font. The title now uses a fixed `1.4`
  line height; the assertion remains strict rather than treating visible glyphs
  as proof that Windows, zoom and fallback-font rendering cannot clip.
- The earlier device-center test plan is superseded. XiaoNian will test only
  authorized-device context, stale/offline/read-error handling, deterministic
  selected-device persistence, safe refresh and an honest handoff to the
  independent main client. Discovery, pairing, provisioning, firmware and
  transport controls must remain absent from the XiaoNian page.
- Frontend contracts will assert query-selected surface ownership, no
  `XiaoNianPet` import in `DesktopShell`, no `酒馆桥接`/`控制 HUD` wording in the
  main realtime page, no old setup cockpit/device-spirit composition in the
  default device page, and preserved visible emergency stop, device selection,
  sensor/output values, safety controls and audit access.
- Real Electron acceptance will use the current worktree and owned
  `5174/5280/9224` processes. It must capture main device and realtime pages plus
  the separate pet window, check main-window hide/pet survival, light/dark,
  focus, reduced motion, continuous resize and required desktop widths. Browser
  checks remain supporting evidence; native window properties cannot be closed
  by browser-only screenshots.
- Multi-display/DPI docking, click-through policy, packaged Windows/macOS
  behavior, fresh install, low-end/soak and real-user acceptance remain
  `blocked` unless separately executed in this round. No physical-device output
  is authorized.

### In-Review Checkpoint Evidence

- `mock-tested`: the inherited implementation passed 100 frontend tests, 35
  Electron tests and a production Vite build. The Electron tests cover distinct
  main/pet renderer URLs, transparent frameless always-on-top pet properties,
  main-close hide, explicit-quit shutdown, pet-only load failure isolation and
  recreation through IPC, activation and second-instance handling.
- A real Electron CDP run at `1153x800` proved the main renderer contains no
  embedded pet and the pet uses a separate `420x620` renderer. The first
  conversation capture exposed a stale Vite HMR stylesheet graph: the new DOM
  had loaded while the newly imported companion stylesheet had not. A full
  renderer reload loaded `.companion-workspace` as a grid and produced the
  styled conversation workspace. Verification must reload the exact artifact
  before capture and assert a sentinel computed style so a naked DOM cannot be
  mistaken for visual evidence.
- This is a recoverable in-review checkpoint, not visual acceptance. The device
  page still overstates XiaoNian's onboarding responsibility, the native verifier
  still begins at that stale page, the conversation matrix is incomplete, and
  the user has not frozen any desktop surface.

## 2026-08-08 GDDZ YCY Live Microphone Follow

Base commit and rollback point: `43f2378` (`feat: add global pet
preferences`). The `GDDZ` worktree was clean at round start. The 333-test suite
and global-pet production-browser matrix are baseline evidence for that
checkpoint only; they do not exercise live microphone capture or a continuous
YCY output session. The protected SillyTavern listener on `127.0.0.1:8001`
remains untouched. No physical-device output is authorized.

### Latest Commit And Existing-Path Risk Review

- The current native and Tavern `/gddz/ycy/audio-reactive` routes validate one
  sample and dispatch one bounded scheduler start after preview confirmation.
  They are useful compatibility routes, but the default three-second channel
  cooldown means repeated one-shot requests cannot provide smooth 5-20 Hz
  following.
- `OutputScheduler.updateActive()` is keyed without a YCY channel, accepts only
  legacy strength/shock values and does not renew a stream-loss deadline. Using
  it unchanged would mix selected-channel ownership and let a stalled renderer leave
  output active until an unrelated timer expires.
- The existing recorder flow has good delayed-permission, stale-callback, track
  cleanup and dispose defenses. Live following must use an independent capture
  lifecycle so transcription finalization cannot consume or stop its stream.
- Frontend emergency stop currently calls backend stop-all before any local live
  loop exists. A future loop must be fenced locally before the stop request, or
  a late sample can arrive after the stop and recreate nonzero output.
- Persisting every 5-20 Hz sample through `YcyFeatureMapper` would create disk
  and audit churn. Live samples need strict normalization without becoming a
  durable event history; session start, stop, timeout and failures remain
  auditable.

### Before Action, Alternatives And Horizons

- Chosen approach: add scheduler-owned YCY live sessions. Session creation is
  output-free and requires an explicit device, preview confirmation, bounded
  channels, update rate and maximum duration. The scheduler reserves A/B/C
  channels, accepts only increasing sequence numbers, clamps every update to
  current settings, renews a short stream-loss deadline, and owns normal stop,
  timeout, timed-pause invalidation, settings revocation, emergency fencing and
  final channel-zero recovery.
- Rejected approach: repeatedly call the one-shot route. It conflicts with the
  shared cooldown and turns ordinary network jitter into a sequence of starts
  without one revocable ownership lease.
- Rejected approach: let the renderer invoke a device capability or bypass
  cooldown directly. It would duplicate safety policy outside the backend and
  make emergency-stop ordering unprovable.
- Rejected approach for this slice: system-audio capture. It has a separate
  `getDisplayMedia`/Electron permission and source-selection lifecycle. Mixing
  it with microphone permission would make the first acceptance matrix too
  broad; it remains the next YCY audio source after this shared session contract.
- One step: prove virtual microphone preview causes no write, then prove an
  explicitly armed session follows bounded samples and returns every selected
  YCY channel to zero on stop or stream loss.
- Ten steps: the same backend session can accept system audio, game audio or a
  privacy-approved sensor adapter without granting those renderers transport
  access; each source still has independent permission and lifecycle evidence.
- Hundred steps: long-lived source-specific loops must not become hidden device
  controllers. Shared session ownership, sequence fencing, deadlines and audit
  preserve revocation across future desktop, mobile and plugin clients.
- Counterfactual: scheduler-owned sessions add state to an already safety-heavy
  class. If later sources need transforms, buffering or arbitration beyond this
  small YCY contract, a dedicated orchestration service should own signal
  processing while the scheduler retains only leases and writes. The cheapest
  validating experiment is this one source with explicit session boundaries.
- Pre-mortem: likely failures are overlapping A/B/C owners, dropped updates being
  mistaken for replay, old permission promises reviving capture, an in-flight
  request completing after emergency stop, zero samples being blocked by
  cooldown, timers surviving dispose, partial two-channel writes, and a failed
  channel stop being reported as success.

### UI And Architecture Skill Invocation

- Reread `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, `references/pro-rules.md`, repository
  `AGENTS.md`, the product roadmap, GDDZ action plan, information-responsibility
  freeze and current verification matrix.
- Queries executed:
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "desktop companion live microphone audio reactive preview confirmation emergency stop meter responsive accessible" --design-system -p "XiaoNian Live Audio Follow" --variance 5 --motion 2 --density 8`,
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "microphone permission live audio meter explicit consent stop recovery mobile touch" --domain ux -n 12`,
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "Vue audio analyser microphone lifecycle live meter reduced motion responsive" --stack vue -n 12`, and
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "animation accessibility z-index loading" --domain ux -n 12`.
- The screenshot-review follow-up reread the same skill and its
  `quick-reference.md` responsive/form sections plus `pro-rules.md`, then ran
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "responsive form controls scroll reachability error feedback touch target" --domain ux -n 10`
  and the Vue stack query `"responsive forms accessibility controls"`.
  Selected guidance keeps every control vertically reachable, measures the
  actual inner scroll viewport, preserves 44px phone targets and puts visible
  recovery feedback near the microphone action. The alternative of adding
  arbitrary bottom padding or relaxing the subpixel assertion was rejected:
  the harness instead scrolls each target to the viewport center before the
  existing strict containment and occlusion checks.
- Selected rules: request microphone permission only after a user action; show
  an output-free local meter before confirmation; expose clear starting,
  following, stopping, denied and recovered states; disable duplicate async
  commands; keep visible local stop plus global emergency stop; use at least
  44px phone targets with spacing; clean streams, contexts, timers and requests
  on unmount; respect reduced motion; preserve the existing dense XiaoNian
  operational language and information hierarchy.
- Rejected generated guidance: marketing/landing composition, 3D preview,
  Inter replacement, a red-dominant palette, GSAP scroll reveal and decorative
  continuous motion conflict with the existing product and low-end budget.

### Planned Falsification

- Backend tests will prove preview/no-confirm creates no session or command;
  creation requires an explicit compatible device and cannot overlap an active
  YCY channel owner; update rate, duration, channels, sequence and speed are
  bounded; unknown, token-shaped and replayed inputs are rejected.
- Scheduler tests will cover dropped-but-increasing sequence numbers, concurrent
  updates, a stale session after normal stop, maximum-duration timeout,
  stream-loss timeout, settings/YCY pause invalidation, cooldown compatibility,
  partial two-channel failure, and stop failure escalation.
- An emergency-stop race will hold an update in flight, fence the session, then
  release the write. The late completion must compensate or be covered by
  stop-all, and a later sample with the old session id must not restart output.
- Hostile review found that rounding `sequence` accepted fractional and
  coercible values despite the strict monotonic contract. Session updates now
  accept only positive JavaScript safe integers; fractional, string and unsafe
  integer values fail before a virtual-device command.
- Feature-equivalence review found that the first-party contract and backend
  live sessions support A/B/C, while the desktop selector exposed only A/B. The
  workbench now exposes all three explicit channels in one stable selector; the
  responsive browser matrix must falsify any resulting narrow-width regression.
- Virtual-device evidence will assert selected-channel target updates, automatic-stop
  readback and final explicit zero state. This remains `mock-tested`, never
  physical evidence.
- Frontend tests will cover denied permission, unsupported analyser, delayed
  permission after cancellation, duplicate starts, no overlapping sample
  requests, normal stop, backend update failure, offline, dispose and emergency
  cleanup, plus stale responses that cannot resurrect a stopped session.
- Red-first offline falsification found that local capture stopped correctly,
  but the common stop `finally` immediately refreshed health and could replace
  the browser's authoritative offline state with a cached or test-double online
  response. The offline path now suppresses that refresh while retaining local
  cancellation and best-effort backend stop; reconnect remains responsible for
  the next refresh.
- The offline adversarial path also injects failure into both the session stop
  and global stop requests. Local tracks and analyser timers still release,
  `backendOnline` remains false, and the unconfirmed-stop message stays visible;
  the scheduler stream-loss deadline remains the backend-side fallback.
- The first full frontend run exposed two stale layout contracts that still
  required the old `YCY 录制回放` label and heading after this intentionally
  expanded surface became `YCY 音频与录制`. The updated contract now asserts
  local microphone preview, explicit follow confirmation and microphone stop in
  addition to recording replay, while retaining the prohibition on renderer
  ownership of WebSocket, MQTT, tokens, remote tunnels or direct device ids.
- Production-browser acceptance will exercise the live region at
  320/375/768/1024/1440/1920 in light/dark themes, continuous resize, zoom,
  keyboard, reduced motion, permission denial, loading/error/offline states,
  internal text fit, 44px phone targets and non-overlap with global STOP.
  Packaged Electron microphone permission, system audio and physical YCY
  readback remain `blocked` after this slice.

### Hostile Review Corrections

- The first independent hostile review found material gaps. A client
  `previewConfirmed: true` flag could be forged, so the backend now issues a
  30-second, one-time preview credential bound to device, A/B/C channels,
  update rate and maximum duration. Reuse, expiry and mismatched session data
  fail before output.
- Renderer-side pacing was not sufficient to enforce the promised 1-20 Hz
  contract. The scheduler now enforces both the session rate and one in-flight
  sample, rejects floods, invalidates a stopped session synchronously and keeps
  a short stream-loss deadline as the backend fallback.
- Timed pause could invalidate a session while its write was still pending, and
  ordinary YCY output could race a live-session open for the same channel.
  Audio-session operations and ordinary `ycy.speed` starts now share one atomic
  control queue. Ownership remains until late writes are compensated and every
  reserved channel stop has settled.
- A delayed `AudioContext.resume()` could revive capture after cancellation.
  Generation checks now run after permission, context resume and preview-grant
  completion; stop, offline, emergency stop and dispose release tracks,
  analyser/context, timers, requests and any opened backend session.
- The replay and microphone controls initially shared one selected-device ref,
  which could display one target while sending to another. The workbench now
  has independent audio and replay selectors, and disables conflicting replay
  actions while microphone preview owns its target.
- The first browser workflow asserted only that a request occurred and that the
  final state was zero, allowing a no-output implementation to pass. The final
  harness selects A/C, injects a controlled 25% analyser signal because this
  Chromium fake microphone is silent, proves A/C become nonzero and no greater
  than 20 while B stays zero, then proves A/B/C all return to zero after stop.
- Shutdown now invalidates every preview and session and clears channel owners
  and timers. The corresponding test starts both unused and active state before
  shutdown so an empty-state cleanup cannot pass falsely.
- The second hostile pass found that the legacy one-shot route still trusted a
  client confirmation boolean, a pending timed pause was not visible until it
  acquired the control queue, and the shutdown warning deadline could still
  allow a late write after the last stop-all. The legacy route is now
  analysis-only; all native and Tavern live output requires the server preview,
  session and sample seam. Pending pause blocks new YCY output immediately and
  does not return until late writes are compensated. Shutdown may issue a
  preliminary stop-all at its warning deadline, but it then waits for every
  in-flight write and performs the final channel stop and stop-all afterward.
- Unused preview grants now have an explicit cancel route used by normal stop,
  late preview completion and dispose. HTTP sample admission runs before secret
  scanning and audio mapping, with an `8kb` JSON limit on the sample route, so
  rejected concurrent samples cannot consume the mapper. Backend and Electron
  lifecycle owners do not permit process exit after a failed or incomplete safe
  shutdown.
- Browser emergency acceptance now opens a second A/C session, proves both
  selected channels are nonzero before the global emergency command, waits for
  local capture cancellation, and proves A/B/C are all zero afterward.
- A later independent lifecycle review invalidated the first closeout claim in
  three places: normal stop and timed pause could wait behind a hung later
  channel write while earlier output remained nonzero; backend and Electron
  close paths had unbounded or permanently cached failed waits; and HTTP sample
  admission could advance sequence state before strict route validation. The
  current correction round adds an immediate preliminary zero, bounded and
  retryable shutdown, and commits sequence/rate state only after strict sample
  validation. New tests must prove prior A/C output reaches zero before a held
  second write is released, a rejected maximum sequence cannot poison sequence
  `1`, and failed shutdown/quit attempts can be retried to a confirmed final
  zero state.
- The first focused rerun exposed two testable defects in that correction: the
  asynchronous-stop fixture blocked both preliminary and final confirmation,
  and a preliminary timed-pause stop failure sat outside the existing global
  stop escalation. The fixture now blocks only the intended first stop, while
  every preliminary/final pause stop failure shares one audited fail-closed
  escalation path.
- The second independent review found that bounded outer close did not make the
  real nested runtime retryable: an underlying `stopAll()` that never settled
  remained cached in runtime, scheduler and watchdog, so a second Electron quit
  still reused the first attempt. It also found a redundant direct stop-all on
  scheduler retry and an audit path that called a timed-out emergency escalation
  successful. Retry intent now propagates through backend, runtime, scheduler
  and watchdog; each retry creates one new idempotent stop attempt, pending-write
  timeout returns `ok:false`, and pause audit cannot report that incomplete
  escalation as successful.
- The third independent review found two remaining P1 paths and one P2 audit
  ambiguity. Global stop accepted `{success:false}`, `{}` and `null` as success,
  which could reopen output or allow Electron exit without positive stop
  confirmation. An active game's permanently pending emergency stop also kept a
  retry from reaching `outputScheduler.shutdown()`. Finally, an older shutdown
  attempt completing after a newer one could append an apparently current audit
  result with the opposite outcome. The next correction requires positive
  `ok:true` or `success:true` stop acknowledgement, delegates runtime game-output
  shutdown to the authoritative scheduler after synchronously quiescing game
  state, and marks late audit rows as superseded by the latest attempt.
- The fourth independent review found that positive acknowledgement had not yet
  reached channel-level stop responses: an empty HTTP 2xx could mark YCY or
  ordinary output inactive while the device stayed nonzero. It also reproduced
  an Electron race where attempt 1 timed out, attempt 2 failed, then attempt 1
  completed successfully and allowed exit. Two adjacent P2 paths remain in the
  same correction: a confirmed preliminary global stop was followed by a
  redundant channel stop and second escalation, while an old game emergency
  result could mutate `safetyStopRequired` and append an unmarked audit after a
  newer shutdown. Planned falsification requires positive channel-stop
  acknowledgement, exactly one confirmed global fallback, Electron attempt
  identity fencing, and superseded emergency audit/state isolation.
- The fifth independent review found no P0/P1 and three remaining P2 evidence
  gaps. Older watchdog unsafe/recovery completions can still overwrite a newer
  shutdown's `safetyStopRequired` state without a `superseded` audit marker. A
  positively acknowledged preliminary YCY global stop is also conflated with
  completion of a genuinely pending write, so session close can wait behind
  that write and issue repeated stop-all attempts. Finally, backend, Electron
  and signal exit boundaries accept malformed fulfilled values such as `null`,
  `{}` or `{ success: false }` because they check only `ok !== false`.
  Corrections must generation-fence watchdog state/audit, separate confirmed
  global zero from pending-write completeness, and require exact `ok:true` at
  every process-exit boundary. Red-first tests cover both directions of stale
  safety-state overwrite, a tracked hanging YCY write, immediate and delayed
  Electron close, backend close and signal shutdown.
- The fifth-review corrections now preserve the newest safety latch when an old
  watchdog unsafe or recovery call settles, and mark obsolete audit results as
  `superseded`. A fulfilled preliminary emergency stop now records
  `stopAllConfirmed` independently from `incomplete`, returns a bounded
  `ok:false` while the pending write remains unresolved, keeps output locked and
  leaves the late write's compensation as the only final retry owner. Backend,
  signals and all immediate/delayed Electron exit continuations now require
  exact `ok:true`; `null`, `{}` and `{ success:false }` remain fail-closed.
- A fresh production-browser rerun falsified the renderer pacing assumption at
  the 20Hz boundary: the client scheduled from its pre-request timestamp while
  the scheduler rate-limited from the later server-admission timestamp. Network
  and event-loop delay could therefore turn a nominal 50ms client interval into
  a 49ms server interval and a real HTTP 429. The correction anchors the next
  sample to successful response completion, retains server-side 429 backpressure
  and adds a delayed-response falsification test. Rollback remains `43f2378`;
  no physical-device output is authorized for this correction.
- The seventh independent hostile review found two P2 races before checkpoint.
  A failed late-write channel compensation could start a direct global stop
  outside the transport ordering used by watchdog recovery, allowing recovery
  to reopen output before that older stop completed. Global-stop transport for
  compensation and recovery must share one serial tail, and a recovery-race
  test must prove no new output is accepted while the old stop is unresolved.
  It also found that a successful preliminary YCY channel stop followed by a
  failed serialized stop could receive a confirmed global fallback but still
  throw the original channel error, causing the renderer to send a redundant
  stop-all. The close contract must preserve confirmed fallback evidence and
  distinguish complete from pending-write-incomplete outcomes without weakening
  ordinary channel-stop errors.
- The eighth hostile review invalidated the first stop-transport serialization
  fix with a P1 liveness counterexample: a permanently pending old compensation
  occupied the transport tail; recovery then occupied `safetyTransitionTail`
  while waiting behind it, so a later emergency stop could not issue a fresh
  stop-all. The replacement design removes that unbounded tail dependency.
  Recovery instead performs a bounded wait for every tracked write and refuses
  to reopen output when any remains pending; the failed recovery then releases
  the safety-transition queue so emergency stop can make a fresh bounded
  attempt. This preserves fail-closed behavior without making the emergency
  path wait forever. A new fault-injection test must hold the old stop-all
  permanently, prove recovery rejects, and prove a later emergency call still
  reaches a new stop-all. The same review found that fallback evidence was
  recorded under `preliminaryStopAllConfirmed`; audit fields must separately
  report preliminary and later fallback confirmation.
- The ninth independent hostile review found a remaining P1 liveness failure in
  the adjacent recovery path. `recoverWatchdog()` bounded pending device writes,
  but then awaited its recovery safety stop and watchdog recovery heartbeat
  without a deadline while still owning `safetyTransitionTail`. Either external
  call could permanently prevent a later emergency stop from issuing a fresh
  stop-all. Recovery external calls now use the same bounded safety window,
  timeout keeps output locked, locally blocks and generation-invalidates the
  watchdog, records the failed stage, and releases the safety queue. A
  superseded `WatchdogClient.recover()` cannot start a new heartbeat after the
  old in-flight heartbeat settles. Two fault-injection tests prove a later
  emergency stop reaches fresh stop-all transport for both timeout stages and
  that late heartbeat completion cannot reactivate or launch another heartbeat.
- The tenth independent hostile review found two P1 liveness/safety gaps and
  one P2 retry gap. A permanently pending emergency or watchdog-unsafe stop
  could monopolize the safety transition path; an unconfirmed heartbeat shape
  could be treated as a valid lease; and `WatchdogClient.block()` retained the
  obsolete `inFlight` promise so a recovery retry could not issue a fresh
  heartbeat. Safety operations are now individually bounded, heartbeat success
  requires explicit positive acknowledgement, lifecycle generations fence late
  completions, and a timed-out heartbeat is detached before a later retry.
- The eleventh independent hostile review found two P1 authorization races and
  one P2 stale-state race. A recovery timeout did not advance the scheduler
  generation, allowing an older `start()` to write after a later successful
  recovery; a lease with only 1ms remaining could still authorize output; and an
  older safety timeout could relatch `safetyStopRequired` after a newer confirmed
  shutdown. Recovery timeout now fences output and advances lifecycle ownership,
  output requires more than two seconds of confirmed lease time, accepted lease
  expiry is capped to the requested TTL, and timeout state changes are applied
  only by the current lifecycle owner.
- The twelfth independent hostile review found one P1 late-write path. The
  `pendingWrites.timedOut` recovery branch latched safety state but did not
  advance the lifecycle generation, so a real write admitted before the timeout
  could still complete with nonzero output after recovery had failed. That
  branch now fences output before returning; the adversarial test holds a real
  `start()`, forces recovery timeout, releases the late write, and proves the
  compensating stop and final virtual zero state.
- The thirteenth independent hostile review found no remaining P0/P1/P2 in its
  scoped static pass. It independently traced pending-write timeout generation,
  late-write compensation and final-zero assertions. Its own review command was
  not run before that reviewer returned, so execution evidence comes from the
  later focused 107-test command, full 425-test suite and 39 isolated mutation
  controls recorded below rather than from the read-only review itself.

### Final Evidence And Negative Controls

- `node --test backend/tests/ycyAudioFollow.test.js backend/tests/routes.test.js`
  passed 51 tests. The dedicated scheduler suite covers one-time preview and
  cancellation, sequence bounds, rate/flood control, selected-channel writes, stream loss,
  maximum duration, timed pause, partial failure, failed-stop escalation,
  emergency races, ordinary-output ownership and shutdown cleanup.
- `node --test tests/frontend/ycyAudioFollow.test.mjs tests/frontend/api-client.test.mjs tests/frontend/layout-contract.test.mjs`
  passed 43 tests. Nine dedicated lifecycle tests cover denied and delayed
  permission, delayed resume/preview, unsupported analyser, non-overlapping
  requests, emergency fencing, sample/offline failure and dispose cleanup.
- `npm run verify:ycy-audio:browser` rebuilt and served the current worktree on
  an owned isolated backend. Twelve 320/375/768/1024/1440/1920 light/dark cases,
  the A/C follow workflow, permission denial, continuous resize, 125% zoom,
  reduced motion, internal text fit, 44px targets and scroll reachability are
  `mock-tested`; screenshots are under
  `output/playwright/desktop-ycy-audio/`.
- Thirty-nine isolated mutations across the hostile passes made their guarded tests
  fail. The final nineteen covered bounded emergency/unsafe/recovery I/O,
  positive heartbeat acknowledgement and lease lifetime, stale `inFlight`
  detachment, recovery-generation ownership, late-write fencing, retryable
  shutdown attempts, stale audit/state isolation and the associated final-zero
  guards. The preceding four removed watchdog unsafe/recovery generation fencing,
  made pending-write completeness determine whether a positively confirmed
  global stop counted, and restored permissive backend/signal/Electron exit
  checks; all turned their new focused tests red. The preceding four covered
  empty channel-stop acknowledgement, stale delayed Electron close identity,
  redundant confirmed global fallback and superseded emergency state. Earlier
  controls reintroduced legacy boolean output, removed the pending
  pause gate, returned from shutdown before late writes settled, moved HTTP
  mapping before admission, left a cancelled preview reusable, or falsely
  acknowledged emergency stop without zeroing A/B/C; they also restored implicit
  A/B channel selection and let Tavern samples bypass the `8kb` parser. The
  earlier four removed
  preview replay protection, timed-pause write fencing, atomic channel
  acquisition or the post-resume cancellation check. All mutation directories
  were removed.
- `node --test backend/tests/lifecycle.test.js backend/tests/ycyAudioFollow.test.js tests/electron/lifecycle.test.js`
  passed 107 tests, including stale watchdog outcomes, real pending-write global
  fallback, malformed close values and delayed/failed safe shutdown that must
  block Electron exit.
- The fresh full `npm test` passed 425 tests: backend 242, frontend 99,
  SillyTavern 30, installer 7, Electron 32 and delivery 15.
  `node scripts/verify-delivery.js` passed all five repository boundaries,
  `git diff --check` passed and the repository credential-shape scan found only
  the declared non-secret test marker `Bearer browser-session-marker`; the
  official credential boundary classified it correctly and found no secret.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Desktop microphone preview and explicitly confirmed A/B/C virtual following use one backend session contract |
| Safety | improved | One-time grant, server pacing, atomic ownership, late-write compensation, deadlines and all-zero stop are adversarially tested |
| Evidence integrity | improved | Browser nonzero/zero readback and 39 mutation controls reject the previous false-green paths |
| Installation | unchanged | No package or fresh-install run was performed for this focused slice |
| Compatibility | improved | Existing YCY replay and one-shot audio routes remain while the live path uses relative XiaoNian APIs |
| UX | improved | Local preview precedes output consent; following, permission denial and stop remain visible across the required browser matrix |
| Performance | unknown | Work is bounded to 1-20 Hz and one request in flight, but low-end and soak measurements remain `blocked` |
| Maintainability | improved | Capture lifecycle and scheduler session ownership are explicit and covered independently |
| Observability | improved | Session status and sanitized failure states are visible without storing high-rate samples |
| Security | improved | Preview credentials are server-issued and single-use; changed files passed boundary and credential scans |

### Residual And Next Experiment

- Packaged Electron microphone permission, operating-system revocation during a
  session, system-audio capture, the real independent main client, low-end/soak
  performance, fresh install, real-user acceptance and physical-device readback
  remain `blocked`. The next audio-source experiment is system audio on the same
  scheduler session contract; it must not add transport ownership to the
  renderer.
- The disabled third-party bridge form still exposes WebSocket, HTTP and token
  vocabulary in an advanced subview. It has no save/probe handler and no direct
  frontend transport, but a later desktop information-architecture round should
  move protocol configuration behind a main-client-owned advanced disclosure so
  the beginner surface reads as a product rather than a plugin console.
- The user clarified that the global XiaoNian pet must be a separate transparent,
  system-level always-on-top Electron window outside the main client. Current
  in-client pet screenshots prove only migration UI and preferences. The next
  round must implement and natively verify the independent window, main-window
  minimize/close independence, explicit whole-app quit, multi-display bounds,
  drag/dock, click behavior, persistence, scaling and low-resource behavior.

## 2026-08-08 GDDZ Global Pet Preferences And Desktop Responsibility Freeze

Base commit and rollback point: `a8df46f` (`feat: add safe desktop role card
workbench`). The worktree was clean at round start. The prior production-browser
role-card matrix and 315-test suite are baseline evidence for that checkpoint,
not acceptance evidence for the UI and runtime changes planned here. The owned
preview server's shutdown request failed when intentionally configured against
unreachable `127.0.0.1:65534`; no device existed and no output occurred, so the
failure is recorded as a harness baseline rather than a product pass. The
protected SillyTavern process on `127.0.0.1:8001` remains untouched. No physical
device output is authorized.

### Latest Commit Risk Review

- The role workbench correctly separates persona from settings and device
  commands, but `XiaoNianPet.vue` still owns density, opacity and free position
  through three independent `localStorage` values. Browser/Electron profiles
  can drift, invalid values are silently coerced, persistence failures are
  swallowed and reset has no backend-confirmed recovery state.
- `proactiveIntervalSeconds` currently lives in `SettingsService` beside safety
  consent, device selection and output limits. Extending that object with pet
  appearance and behavior would let a presentation domain share the same save
  path as physical-device authority. Adding a second interaction interval to a
  pet service would instead create two authoritative cadence values.
- The current `AUTO` switch is a safety-relevant automation enablement and must
  remain in settings. Only its cadence and fixed behavior guidance move to pet
  preferences. A preference save or migration must never enable automation,
  change output limits, select a device, issue a command or resume a paused
  automation loop.
- The existing compact/roomy choice is a real presentation preference, not a
  responsive repair. No additional density mode will be added, and every mode
  must retain the same safety and information priority at all required widths.

### Before Action And Alternatives

- Chosen approach: add a dedicated backend `PetPreferencesService`, relative
  `/api/pet/preferences` routes, revision-aware persistence and a focused pet
  personalization subview. Persist appearance, motion, avatar size, density,
  docking/free position, opacity, interaction frequency, behavior mode and
  performance tier independently. `AutoPilotService` consumes the resulting
  fixed cadence and behavior guidance; `proactiveEnabled` remains in safety
  settings.
- Rejected approach: extending the existing browser `localStorage` keys keeps
  the implementation small but cannot provide one authority, schema migration,
  error recovery or parity between renderer profiles.
- Rejected approach: putting all fields in `SettingsService` minimizes files
  but couples visual imports and resets to the object that authorizes device
  output. That creates a ten-step migration and security trap.
- One step: freeze information responsibility, define the strict service and
  migration contract with failing tests, then make every exposed preference
  visibly or behaviorally effective.
- Ten steps: role-specific presentation, cloud sync and future mobile clients
  can reuse the preference contract without receiving settings/device access;
  revisions and explicit migration protect concurrent surfaces and upgrades.
- Hundred steps: if pet, persona, story, capture consent and device authority
  collapse into one profile, marketplace imports and federated sync can become
  privilege-transfer paths. Separate records and APIs preserve independent
  consent, export and rollback lifecycles.
- Counterfactual: a backend preference service may be unnecessary for a purely
  single-window offline pet. GDDZ explicitly targets Electron, WebUI, Tavern and
  later clients, so cross-renderer persistence and migration already justify
  the boundary; cloud sync and analytics are intentionally not built now.
- Pre-mortem: likely failures are stale save responses, legacy pixel positions
  landing off-screen, reduced-motion being overridden, rapid slider writes,
  settings cadence continuing to win, preference fields reaching prompts as
  arbitrary text, and reset silently changing automation. Each has an explicit
  falsification check below.

### UI And Architecture Skill Invocation

- Reread `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`,
  `references/quick-reference.md`, `references/pro-rules.md`, repository
  `AGENTS.md`, the product roadmap, GDDZ action plan and verification matrix.
- Queries executed:
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "desktop companion personalization appearance motion size dock interaction frequency behavior performance minimal accessible" --design-system -p "XiaoNian Pet Preferences" --variance 5 --motion 3 --density 6`,
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "settings personalization segmented control color swatch slider toggle responsive mobile accessibility" --domain ux -n 12`, and
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "Vue settings form segmented controls range input responsive reduced motion touch targets" --stack vue -n 12`.
- Selected rules: visible labels, text plus swatches rather than color alone,
  segmented bounded options, numeric input semantics, inline errors, 44px phone
  targets, reduced-motion override, mobile-first fit and exact production
  viewport testing. Preserve the existing XiaoNian glass language and keep
  status plus `STOP` visible while personalization is open.
- Rejected rules: generated landing-page/personalized-hero guidance, Space
  Grotesk, black/gold replacement, analytics-dependent adaptation, GSAP,
  nested cards and another density mode do not fit this operational desktop
  surface or its accepted product language.

### Planned Falsification

- Service tests will reject unknown/prototype/secret fields, invalid enums,
  booleans as numbers, out-of-range opacity/position, stale revisions and
  repeated legacy migrations; persistence will survive a fresh service
  instance and malformed stored data will fail to bounded defaults.
- Backend migration will map the legacy settings interval once, then remove it
  as an authority. The mapped pet record must be durable across restart before
  the legacy field is removed; an injected pet-record write failure must leave
  the old setting recoverable. Browser migration will accept only bounded
  density, opacity and position keys, be idempotent and remove local keys only
  after confirmed persistence.
- Isolation tests will compare settings bytes and control-client calls across
  save, reset and migration. Preferences must not enable automation, resume a
  paused loop, alter device settings or issue output.
- AutoPilot tests will prove the dedicated preference cadence controls its
  timer, fixed behavior modes change only audited guidance, and disabling or
  emergency-pausing automation still wins over preferences.
- Frontend tests will cover relative API routes, initial loading, queued saves,
  stale/conflict recovery, failed-save rollback, one-time local migration and
  reset. Save and reset mutations must share one invocation-ordered queue so
  direct runtime calls cannot race on the same revision in either direction.
  Exposed appearance, motion, size, docking, opacity, frequency,
  behavior and performance choices must affect actual UI/runtime behavior.
- Production-browser acceptance will exercise 320/375/768/1024/1440/1920,
  light/dark, continuous resize, zoom, keyboard, reduced motion, long labels,
  loading/error/offline states, 44px phone targets, internal text fit and
  floating-surface occlusion. Fresh Electron install, cross-device sync,
  uploaded avatar assets and real-user acceptance remain `blocked`.

### Hostile Review Findings And Corrections

- The first visual implementation applied opacity to the whole panel, fading
  text and controls while exposing background copy. Opacity now changes only
  the panel background composition; all content remains fully opaque.
- A negative-z-index panel background passed static checks but failed in the
  production screenshot. It was removed in favor of the panel's own bounded
  background color and image layers. The efficient tier retains an 8px blur so
  background text cannot become visually entangled with controls.
- Left docking initially occupied the phone emergency-stop area. Phone left
  docking now reserves the stop target, and both controls are measured for
  non-overlap at 320 and 375 CSS pixels.
- The static 44px assertion initially omitted `styles/desktop.css`, so a real
  44px control produced a false failure. The contract now reads the stylesheet
  that owns the mobile stop rule; the production browser still measures the
  rendered target independently.
- Save requests were queued while reset could bypass them and race on the same
  revision. Save and reset now share one invocation-ordered mutation queue,
  with tests for both orderings and conflict reconciliation.
- Legacy cadence was removed from settings before its mapped pet record was
  durable. Initialization now persists the new authority first; restart keeps
  the selected cadence, and an injected write failure leaves the old field
  recoverable. Concurrent first-load migration conflicts perform one bounded
  authority reload and do not delete unconfirmed local values.

### Result And Evidence

- `mock-tested`: `PetPreferencesService` owns strict, revision-aware appearance,
  motion, size, density, docking, opacity, interaction frequency, fixed behavior
  mode, performance tier and position records. Unknown, prototype, secret-shaped,
  invalid, stale and failed-persistence inputs do not become confirmed state.
- `mock-tested`: settings cadence migration survives restart and fails without
  deleting its source when the destination write is injected to fail. Browser
  density, opacity and position migrate once; migration, save and reset cannot
  change settings, resume emergency-paused automation or issue device commands.
- `mock-tested`: `AutoPilotService` consumes the dedicated cadence and audited
  behavior guidance. Appearance-only changes do not restart its timer;
  `proactiveEnabled`, shutdown and emergency pause remain authoritative.
- `mock-tested`: the desktop pet exposes a header-level personalization view
  without adding a fifth primary tab. Status and STOP remain visible, and every
  exposed choice changes presentation or backend behavior.
- `npm test` passed 333 tests: backend 175, frontend 83, SillyTavern 30,
  installer 7, Electron 23 and delivery 15. The production Vite build transformed
  1,808 modules and emitted the current worktree bundle.
- `npm run verify:pet-preferences:browser` passed 12 width/theme cases at
  320/375/768/1024/1440/1920 plus old-value migration, full personalization,
  loading, injected 409 recovery, continuous 320-to-620 resize, 125% zoom and
  reduced motion. It checks internal text fit, one-line controls, 44px phone
  targets and mobile pet/STOP non-overlap. Current screenshots are under
  `output/playwright/desktop-pet-preferences/`.
- The revision negative control copied the current worktree to a run-scoped
  temporary root, disabled `assertRevision`, and made the stale-write route
  return 200 instead of the required 409. The mutated suite failed two tests
  and exited 1; the temporary root was removed.
- No physical device was selected or controlled. The protected SillyTavern
  listener on `127.0.0.1:8001` remained running and untouched.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Dedicated preference CRUD, migration, reset, visual application and AutoPilot cadence/guidance are exercised |
| Safety | unchanged | Output authority, consent, STOP and automation enablement remain separate; preference isolation tests send no commands |
| Evidence integrity | improved | Red-first races, restart/write-failure cases, current-bundle browser checks and a revision mutation control can fail |
| Installation | unknown | No fresh Electron or packaged-desktop install was run for this milestone |
| Compatibility | improved | Legacy settings and browser values have bounded migration; real multi-client and package upgrade acceptance remain blocked |
| UX | improved | One focused subview provides visible labels, swatches, bounded controls, status, recovery and responsive phone targets |
| Performance | unknown | Efficient/balanced/quality rendering paths exist, but startup, frame-time, memory and low-end-device budgets were not measured |
| Maintainability | improved | Presentation preferences, persona, story/capture and device settings now have explicit independent authorities |
| Observability | improved | Loading, saving, synchronized, retry and conflict states are visible without exposing internal data |
| Security | improved | Strict envelopes, allow-listed values, prototype/secret rejection and relative routes reduce import and privilege-coupling risk |

### Residual And Rollback

Fresh Electron/package install, real-user acceptance, an explicit offline
preference-page browser case, avatar uploads, marketplace themes, per-character
preferences, cloud synchronization and real independent-client conflict testing
remain `blocked`. No hardware claim is made. Roll back this milestone to
`a8df46f`; the long-running GDDZ Active and every residual item remain open.

## 2026-08-08 GDDZ Main Desktop Role Card Workbench

Base commit and rollback point: `499a09f` (`docs: prioritize GDDZ desktop role
cards`). That checkpoint contains the reviewed scope correction and the
worktree was clean before behavioral implementation began.

### Latest Commit Risk Review

- The user has explicitly corrected product priority: `st-iot-bridge` remains
  a first-party migration source and compatibility entry, but its plugin surface
  is no longer the primary production focus. The current seven-tab fresh-install
  gap remains real release evidence, but spending the next round extending the
  plugin would pull GDDZ away from the rebuilt desktop client.
- The backend already owns a bounded `PersonaService`, but the desktop runtime
  does not load or expose it. `/api/persona` applies a patch immediately; there
  is no role-card format detector, preview, explicit apply confirmation, safe
  export, conflict boundary or user-visible desktop entry. The roadmap promise
  for role-card import/export is therefore still `blocked`.
- A naive SillyTavern-card mapper could import `system_prompt`, remote endpoints,
  device ids, secrets or oversized nested data into the active persona. A naive
  export could leak settings, provider configuration, local paths or device
  identifiers. Import preview must retain only bounded role fields, never issue
  device writes and never echo ignored private fields.
- Adding a fifth persistent pet tab would weaken the existing four-command
  hierarchy and responsive contract. Role management belongs in a focused
  subview reached from the pet header while STOP/status remain visible.

### Before Action

- One step: add a backend-owned role-card preview/apply/export service plus a
  compact main-desktop pet subview. Support XiaoNian JSON and SillyTavern V1/V2
  JSON in this slice; require preview and a second explicit apply action; export
  only normalized persona data in XiaoNian or V2 form.
- Ten steps: the same preview contract can later accept PNG metadata, YAML and
  cloud cards without letting each UI invent parsing, privacy or confirmation.
  Character identity remains separate from device permissions, output settings,
  memories and story packages.
- Hundred steps: if role cards are merged directly into generic settings, future
  sync, marketplace, multi-character and migration work will inherit secret
  leakage and prompt/device-policy coupling. The counterfactual is to build a
  broad settings backup first; that covers more data but makes it harder to
  prove that a role card cannot enable output. A dedicated role-card boundary is
  the safer reusable foundation.

### UI And Browser Skill Invocation

- Skills read: `ui-ux-pro-max` and `playwright`; `npx` is available at
  `/Users/apple/.local/bin/npx`.
- References read: `ui-ux-pro-max/references/quick-reference.md` and
  `ui-ux-pro-max/references/pro-rules.md`.
- Queries:
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "AI desktop companion role card import export preview minimal safe beginner" --design-system -p "XiaoNian Role Cards" --variance 4 --motion 2 --density 7`,
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "file import preview confirmation form validation privacy mobile responsive" --domain ux -n 12`
  and
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "accessible file input preview form responsive" --stack vue -n 10`.
- Selected rules: visible labels and inline errors, loading/success feedback,
  preview before a state-changing apply, 44px phone actions, keyboard focus,
  mobile-first fit, reduced motion and one focused subview reached from the
  existing pet header.
- Rejected rules: the generated purple/pink palette, Inter, landing-page input
  hero and GSAP scroll reveal conflict with XiaoNian's existing liquid-glass
  product language. No fifth permanent pet tab, nested card stack, decorative
  motion, protocol setup or role-card control of device permissions is added.

### Planned Falsification

- Service tests must reject malformed roots, unsupported formats, prototype
  keys, oversized cards, unknown native fields, expired/replayed preview ids,
  apply without explicit confirmation and more than the bounded preview count.
- V1/V2 cards may contribute only mapped persona fields. Unused system prompts,
  endpoints, device ids, paths, tokens and arbitrary extensions must neither be
  persisted nor echoed. Applying a role card must leave settings and control
  client commands byte-for-byte unchanged.
- Native and V2 exports must contain no key/token/password/secret, device id,
  endpoint, local path, settings, history or provider status. Native export
  must round-trip through preview without data loss.
- Frontend/API tests must prove relative `/api/role-cards/*` calls, preview-first
  state, second-click apply, safe filename/type/size checks, two explicit export
  formats and stale preview invalidation after editor or file changes.
- Browser checks must exercise import-preview-apply and both downloads from the
  production bundle at the full `320/375/768/1024/1440/1920` matrix in light and
  dark themes, then check zoom, keyboard focus, long text, clipping, overflow
  and phone touch targets. PNG metadata, YAML, cloud sync and physical-device
  behavior remain `blocked`.

### Result And Evidence

- Red-first role-card tests initially failed because the service, routes,
  frontend state module and workbench did not exist. The completed backend now
  owns format detection, normalization, preview expiry, one-time apply and both
  export shapes; the frontend sends only relative XiaoNian API requests.
- `mock-tested`: XiaoNian v1 JSON round-trips without losing normalized persona
  fields. SillyTavern V1 and V2 map only name, description, personality and
  first message, plus bounded XiaoNian intensity/rules. Mandatory XiaoNian
  safety rules are merged back into every imported and exported profile.
- `mock-tested`: malformed JSON/root shapes, unsupported formats and versions,
  256 KiB overflow, deep/large structures, `__proto__`, `constructor`,
  `prototype`, unknown native fields, missing confirmation, expired/replayed
  ids and preview-cache overflow fail before persona persistence. Applying a
  card leaves settings byte-identical and sends no control-client command.
- Preview responses and exports contain only normalized identity fields. After
  preview, the desktop editor replaces the original card with a locally
  allow-listed XiaoNian JSON view, so ignored prompt/provider/private extension
  fields do not remain visible. Native and V2 export objects contain no
  settings, history, endpoint, path, provider status, credential or device id
  keys.
- `mock-tested`: the global pet exposes a header-level `角色` subview while the
  four original capability tabs remain unchanged and status plus STOP remain
  visible. JSON/file edits invalidate stale previews; first apply click only
  arms the preview and the second sends `confirmed: true`; both export buttons
  produce local JSON downloads.
- `mock-tested`: `npm run test:backend` passed 166 tests and
  `npm run test:frontend` passed 73 tests before the final visual polish;
  focused role-card/layout tests and the production Vite build passed again
  after that polish.
- `mock-tested`: `npm run verify:role-cards:browser` exercised the production
  bundle through Chromium at `320/375/768/1024/1440/1920` in light and dark,
  plus reduced motion, keyboard order, long content, 125% zoom, second-confirm
  apply and both downloads. It now builds first, owns an ephemeral-port backend
  from the current worktree and closes that backend after the run, preventing a
  stale `5280` process from creating false visual evidence. It measured inner
  control fit, horizontal writing, viewport containment and 44px phone targets.
  It also scrolls apply/export actions fully into the panel viewport and proves
  their center points are not obscured by the global stop/avatar surfaces.
  Fourteen screenshots are under `output/playwright/desktop-role-cards/`.

### Hostile Review

- The first browser pass found a real 2px phone overflow and long-name clipping;
  the second found three normalized narrative fields still using one-line
  ellipsis. Those defects were fixed in product CSS and the complete matrix was
  rerun rather than suppressing its checks.
- The initial post-preview UI retained the user's raw source text. Although the
  backend neither stored nor echoed it, manual screenshot review treated that
  as a privacy-quality defect. The editor now replaces it with an allow-listed
  normalized card and browser evidence asserts the private marker is absent
  from both editor value and rendered text.
- Scroll-and-center-point inspection found that the duplicate global preview
  toast temporarily covered the first export action even though the panel also
  showed the same success state inline. The redundant global success toast was
  removed; errors remain global and inline, while preview success remains next
  to the role-card action it describes.
- The role-card service stores only normalized profiles in a bounded in-memory
  preview map. It never receives settings/control-client dependencies and its
  apply path invokes only `PersonaService.save`; device output, control
  ownership and safety settings remain separate.
- The Playwright CLI defaulted to a missing system Chrome. Verification reused
  the repository's already installed Playwright Chromium without downloading a
  browser or weakening the matrix.
- The first browser harness depended on a caller-managed URL and defaulted to
  `5280`, which could silently exercise a stale service. The final harness
  builds the current frontend, starts the current backend on an ephemeral port,
  uses only an empty in-memory control-panel client and verifies clean shutdown.
- `mock-tested`: an isolated mutation removed the backend confirmation gate;
  the role-card suite then failed with exit code 1, proving the critical test is
  not a false-positive pass. The mutation copy was removed after the run.
- `mock-tested`: final `npm test` passed 315 tests: backend 166, frontend 74,
  SillyTavern 30, installer 7, Electron 23 and delivery 15. The delivery
  credential scan initially rejected a secret-shaped test fixture; after the
  fixture was changed to non-credential wording, the complete suite passed.
- `mock-tested`: the final product-source hostile scan found no role-card path
  to provider credentials, remote endpoints or device-control dispatch;
  `package-lock.json` remained unchanged and `git diff --check` returned clean.
  No physical device output was authorized or needed for this acceptance.

### Quality Dimensions And Residuals

- Functionality: `improved`; two import families, safe preview/apply and two
  exports now exist on the main desktop surface.
- Safety: `improved`; role identity cannot carry device/settings authority and
  application requires a bounded one-time confirmation handle.
- Evidence integrity: `improved`; red-first unit/route/runtime tests and a
  repeatable production-browser matrix cover the real workflow.
- Installation: `unchanged`; the production bundle is built, but current
  Windows/macOS/Linux fresh-install evidence is not part of this slice.
- Compatibility: `improved`; XiaoNian JSON and SillyTavern V1/V2 JSON are
  covered with synthetic adversarial cards. Real-world PNG metadata and a broad
  external card corpus remain `blocked`.
- UX: `improved`; role management is one step from the pet, keeps safety status
  visible and passed the required responsive/theme/zoom matrix.
- Performance: `unchanged`; input, tree, cache and TTL are bounded, but no
  low-end memory/startup benchmark was run.
- Maintainability: `improved`; backend format ownership and one normalized
  persona contract prevent parser drift across desktop and later clients.
- Observability: `unchanged`; user errors are structured, but aggregate
  role-import diagnostics are not yet instrumented.
- Security: `improved`; prototype keys, hostile complexity, sensitive field
  persistence/export and replayed confirmation ids are covered adversarially.
- Still `blocked`: SillyTavern PNG metadata, YAML, cloud sync/conflict recovery,
  multiple saved roles, broader pet appearance/behavior personalization,
  Electron-native file-dialog acceptance, fresh install and real-user
  acceptance. These return to GDDZ Unfinished rather than disappearing.

## 2026-08-08 GDDZ DG-Lab SillyTavern HUD Replay UI

Base commit and rollback point: `222070b` (`test: add DG-Lab desktop replay
UI`). The worktree was clean before this round.

### Latest Commit Risk Review

- The desktop global-pet DG-Lab replay surface is `mock-tested`, but the
  SillyTavern HUD still exposes only YCY replay. This creates a product split:
  desktop users can exercise the backend DG-Lab replay seam while Tavern users
  cannot, even though `st-iot-bridge` is a first-party/user-authorized source
  whose HUD experience must be fully fused and improved in GDDZ.
- Adding a seventh compact HUD tab can regress the current one-row phone layout,
  touch target size, focus restoration and no-horizontal-overflow guarantees.
- Reusing the YCY replay flow too mechanically could leak brand-specific
  language, route names, target ids, token-shaped fields or direct-transport
  copy into the user-facing HUD.
- A browser harness mock can prove UI flow and proxy route shape, but it cannot
  prove a real running SillyTavern session, user themes, browser zoom, main
  client execution or physical DG-Lab device output.

### UI Skill Invocation

- Skill: `ui-ux-pro-max`, read
  `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`,
  `references/pro-rules.md` and `references/quick-reference.md`.
- Search evidence:
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "sillytavern hud device replay preview confirm stop safety compact responsive" --domain ux -n 8`
  and
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "compact game companion hud tab controls touch target status safety" --design-system -p "XiaoNian Tavern HUD" --variance 5 --motion 2 --density 8`.
- Final-review search evidence:
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "compact entertainment device control HUD safety confirmation responsive tabs" --domain ux -n 12`
  and
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "responsive tabs forms feedback touch accessibility" --stack html-tailwind`.
- Selected rules: visible submit/success/error feedback, no horizontal scroll,
  mobile-first responsive checks, one-row tab stability, visible labels,
  semantic buttons/selects/textareas, keyboard focus visibility, 44px
  coarse-pointer controls and reduced-motion compatibility.
- Rejected rules: no marketplace/search-page information architecture, no new
  visual language, no decorative animation, no density toggle, no icon-only
  DG-Lab controls, no direct BLE/WebSocket/MQTT/token setup, and no client-side
  replay plan execution outside XiaoNian backend.

### Planned Falsification

- Red tests should prove the HUD has no DG-Lab tab, preview route, play route
  or stop route before implementation.
- Plugin browser harness must exercise DG-Lab pulse JSON import, backend
  preview, two-step confirm playback and stop through
  `/api/plugins/st-iot-bridge/gddz/dglab/*`.
- HUD checks must prove seven tabs stay on one row at 320/375/768/1024/1440/1920
  widths, DG-Lab labels/status/buttons do not clip, phone controls remain at
  least 44px, keyboard focus reaches the DG-Lab tab/editor/device/preview/stop
  controls, and hostile `targetDeviceId`/token/secret fields are not rendered.
- Route payload checks must prove playback sends only `pulse`, `deviceId` and
  `previewConfirmed: true`, while stop uses an encoded backend playback id and
  a HUD-specific reason.
- This round must not claim real running SillyTavern, browser zoom/user-theme
  matrix, fresh install, independent main-client execution or physical-device
  readback.

### Result And Evidence

- Red-first `node --test integrations/sillytavern/tests/hudVisual.test.js`
  failed against the inherited HUD because it had no DG-Lab tab or DG-Lab
  preview/play/stop flow.
- Added a seventh `DG-Lab` tools tab to the canonical SillyTavern HUD source.
  The panel accepts pulse JSON, shows local/preview summary, filters to online
  DG-Lab-compatible devices, toggles the backend `dglabEnabled` permission,
  requires a second explicit click before playback and exposes a stop button
  while a playback id is active.
- The HUD calls only the existing plugin proxy namespace:
  `/api/plugins/st-iot-bridge/gddz/dglab/pulse/preview`,
  `/api/plugins/st-iot-bridge/gddz/dglab/pulse/play` and
  `/api/plugins/st-iot-bridge/gddz/dglab/replay/:playbackId/stop`.
  Playback sends only `pulse`, `deviceId` and `previewConfirmed: true`; stop
  sends only the HUD stop reason.
- `mock-tested`: `node --test integrations/sillytavern/tests/hudVisual.test.js`
  passed after implementation. The Chromium harness covers YCY seven-tab replay
  at `320/375/768/1024/1440/1920`, DG-Lab pulse replay at
  `320/375/768/1024/1440/1920`, offline light states at `320/1024`, and paused
  YCY state at `320`, with screenshots under
  `output/playwright/tavern-gddz-hud/`.
- `mock-tested`: `npm run test:plugin` passed 30 proxy/HUD/browser-harness
  tests after the tour assertions, DG-Lab route contracts and CRLF-normalized
  stylesheet hash were updated.
- Final verification reran `npm run test:plugin` with 30/30 tests, completed
  the production `npm run build`, and returned clean from `git diff --check`.

### Hostile Review

- No direct BLE, MQTT, WebSocket, Web Bluetooth, Python bridge, firmware,
  broker, remote tunnel or control-panel runtime code was added to the plugin.
- User-facing DG-Lab copy keeps real connection and device discovery owned by
  the XiaoNian main client; it does not instruct users to paste tokens or
  configure protocol endpoints inside SillyTavern.
- The visual harness injects hostile `targetDeviceId`, `token` and secret-like
  fields into preview responses and asserts they are not rendered or sent back
  during play.
- Seven-tab mobile layout is measured rather than inferred from outer overflow:
  tab row stability, critical label/button/select/text visibility, vertical
  writing, keyboard focus and 44px phone controls are checked.
- No physical output, physical readback, real running SillyTavern session,
  browser zoom/user-theme matrix, fresh install or independent main-client
  execution is claimed for this round.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Tavern users now have the same visible DG-Lab preview-confirm-stop seam that desktop users had |
| Safety | improved | DG-Lab playback remains permission-gated, preview-gated, backend-owned and stoppable from the HUD |
| Evidence integrity | improved | Seven-tab and DG-Lab claims are recorded as `mock-tested`; fresh install and hardware remain unclaimed |
| Installation | unchanged, blocked | Current seven-tab plugin was not installed into an empty SillyTavern tree in this round |
| Compatibility | unchanged | Existing `/api/plugins/st-iot-bridge/*` route namespace and loopback proxy boundary are preserved |
| UX | improved | DG-Lab controls are visible in the compact HUD and measured across the required width matrix |
| Performance | unchanged | The slice adds small DOM/CSS logic only; no runtime or long-session performance benchmark was run |
| Maintainability | improved | DG-Lab mirrors the existing replay contract without adding a second safety or transport owner |
| Observability | unchanged | Existing notices and backend route responses surface preview/play/stop outcomes; no new tracing was added |
| Security | improved | Proxy payload allow-listing and hostile-field non-rendering were added to tests |

### Residual And Rollback

- Current seven-tab empty SillyTavern install, real running SillyTavern HUD
  matrix, browser zoom/user-theme matrix, independent main-client conformance
  and physical-device readback remain `blocked`.
- Browser harness evidence is not release acceptance for custom Tavern themes
  or installed user plugins that may modify the DOM/CSS around the HUD.
- Roll back this round to `222070b` if the seven-tab HUD conflicts with a later
  real SillyTavern acceptance pass.

## 2026-08-08 GDDZ DG-Lab Desktop Pulse Replay UI

Base commit and rollback point: `819518a` (`test: show YCY pause in UI`).
Latest checkpoint risk: the backend already exposes a `mock-tested` DG-Lab
pulse preview/play/stop seam, but the desktop product has no visible DG-Lab
replay surface. A user can see DG-Lab in the bridge area and waveforms, yet
cannot perform the same preview-confirm-stop workflow that now exists for
first-party YCY/Yokonex recordings.

### Before Action

- One step: add a desktop-only DG-Lab pulse replay surface that previews a
  pasted/file pulse JSON, requires a second explicit confirmation before
  output, targets only compatible online DG-Lab virtual devices and exposes a
  stop button for active playback.
- Ten steps: YCY, DG-Lab, future game adapters and AI NPC actions should share
  the same permission explanation and backend replay player ownership, so UI
  additions do not fork safety state or teach users different control habits
  per brand.
- Hundred steps: if DG-Lab UI grows from the bridge form or waveform import
  without a replay-specific contract, the product will accumulate hidden
  transport assumptions, stale identifiers and duplicated stop semantics. The
  counterfactual is to wait for a full information-architecture redesign, but
  that delays an already available safe backend seam. The selected approach is
  a small visible panel that preserves the current legacy link hierarchy and
  keeps real transport ownership in the independent main client.

### UI Skill Invocation

- Skill: `ui-ux-pro-max`, read
  `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`,
  `references/pro-rules.md` and `references/quick-reference.md`.
- Search evidence:
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "device control replay preview confirm stop safety visible status responsive dashboard" --domain ux -n 8`
  and
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "vue component state rendering disabled controls accessibility responsive" --stack vue -n 8`.
- Selected rules: visible loading/success/error feedback, visible input labels,
  focus states, no horizontal scroll, semantic buttons, dynamic ARIA/state
  attributes, mobile-first responsive checks and touch targets at 44px on phone
  width.
- Rejected rules: no new design-system regeneration, no bridge transport
  editor activation, no direct WebSocket/BLE/MQTT path, no icon-only controls,
  no decorative animation, no density toggle and no client-side action plan
  playback that bypasses the backend compiler.

### Planned Falsification

- API client tests must prove DG-Lab preview/play/stop calls use only relative
  `/api/gddz/dglab/*` XiaoNian routes and URL-encode playback ids.
- State/runtime tests must prove DG-Lab replay requires preview, compatible
  `dglab.pulse` support, enabled `dglabEnabled`, bounded status updates and a
  backend-owned `previewConfirmed: true` play request; hostile raw identifiers
  and token-shaped fields must not become rendered UI state.
- Layout tests must prove the link tab exposes a DG-Lab pulse replay subview,
  preview/confirm/stop copy, semantic status regions and no transport/token
  runtime language in the component.
- Focused verification: `node --test tests/frontend/state.test.mjs`,
  `node --test tests/frontend/dglabReplay.test.mjs`,
  `node --test tests/frontend/api-client.test.mjs`,
  `node --test tests/frontend/runtime.test.mjs`,
  `node --test tests/frontend/layout-contract.test.mjs`, then
  `npm run test:frontend`, `npm run build`, `git diff --check`, added-line
  boundary scan and a focused production-bundle browser harness for the changed
  desktop surface.
- This round must not claim SillyTavern DG-Lab HUD controls, fresh install,
  real independent main-client execution, browser zoom/user-theme matrix or
  physical-device readback.

### Evidence

- `mock-tested`: red-first `node --test tests/frontend/dglabReplay.test.mjs`
  failed because `frontend/src/dglabReplay.mjs` did not exist.
- `mock-tested`: red-first `node --test tests/frontend/api-client.test.mjs`
  failed because `XiaoNianApi.previewDglabPulse()` did not exist.
- `mock-tested`: red-first `node --test tests/frontend/state.test.mjs`
  failed because `deriveOutputPermission()` still rejected `dglab.pulse` as an
  invalid output channel.
- `mock-tested`: red-first `node --test tests/frontend/runtime.test.mjs`
  failed because the runtime had no DG-Lab preview/play/stop methods.
- `mock-tested`: red-first
  `node --test tests/frontend/layout-contract.test.mjs` failed because
  `DglabPulseReplayStudio.vue` did not exist.
- `implemented`: `frontend/src/dglabReplay.mjs` now parses local DG-Lab pulse
  JSON/envelopes/sample arrays, rejects unsupported fields before backend
  calls, summarizes backend plans and exposes only `dglab.pulse` as the
  user-facing replay capability.
- `implemented`: `frontend/src/api/client.mjs` adds relative
  `/api/gddz/dglab/pulse/preview`, `/play` and encoded replay stop routes.
- `implemented`: `frontend/src/state.mjs` and `frontend/src/runtime.mjs` add
  shared DG-Lab replay permission, preview, two-step playback and stop state
  without adding direct transport runtime paths.
- `implemented`: `frontend/src/components/DglabPulseReplayStudio.vue`,
  `frontend/src/components/LinkTab.vue`, `frontend/src/styles.css` and
  `frontend/src/styles/dglab-replay.css` expose a desktop DG-Lab pulse replay
  entry in the existing global pet `联动` tab.
- `mock-tested`: `node --test tests/frontend/dglabReplay.test.mjs` passed 3
  tests.
- `mock-tested`: `node --test tests/frontend/api-client.test.mjs` passed 10
  tests.
- `mock-tested`: `node --test tests/frontend/state.test.mjs` passed 10 tests.
- `mock-tested`: `node --test tests/frontend/runtime.test.mjs` passed 16
  tests.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  20 tests.
- `mock-tested`: `npm run test:frontend` passed 68 tests.
- `implemented`: `npm run build` produced the production frontend bundle.
- `mock-tested`: the first production-bundle Playwright harness caught a
  `30px` phone-width DG-Lab back button and a default pulse textarea requiring
  internal scroll. The component was corrected with a shorter default sample
  and a 44px phone-width back target.
- `mock-tested`: the rerun production-bundle Playwright harness clicked through
  the real global pet `联动` tab, opened DG-Lab pulse replay, exercised preview,
  two-step confirm, play and stop at `375x812` dark and `1024x768` light,
  verified no horizontal overflow, no critical clipping, no vertical writing,
  no sub-44px phone controls, no browser/page errors and no hostile
  `targetDeviceId`/token-shaped preview fields rendered. Screenshots:
  `output/playwright/desktop-dglab-replay/dglab-375-dark.png` and
  `output/playwright/desktop-dglab-replay/dglab-1024-light.png`.
- `blocked`: SillyTavern DG-Lab HUD controls, real running SillyTavern,
  browser zoom/user-theme matrix, current fresh install, real independent
  main-client execution and physical-device readback were not run in this
  slice.

### Hostile Review

- The desktop UI sends only user pulse input plus backend-owned
  `previewConfirmed: true`; it never accepts client-supplied action envelopes
  or replay plans for playback.
- The permission path is centralized through `deriveOutputPermission()`, so
  disabled DG-Lab settings, incompatible devices, stale device state, missing
  safety consent and unsafe watchdog state all produce visible fail-closed
  reasons.
- The panel copy avoids token and protocol setup language; it tells ordinary
  users that real connection and discovery belong to the main client.
- The component does not render hostile preview fields such as target ids or
  token-shaped values returned by the mock backend.
- No BLE, Web Bluetooth, WebSocket, MQTT, remote tunnel, token, password,
  provider key, first-party license secret or physical-device output path was
  added to product code.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Desktop global-pet link tab now exposes DG-Lab pulse preview-confirm-stop |
| Safety | improved | DG-Lab replay uses shared permission and backend replay compiler/player gates |
| Evidence integrity | improved | Red-first failures, focused tests and a production browser harness caught real UI regressions |
| Installation | unchanged | No installer behavior changed; fresh install was not rerun |
| Compatibility | improved | Desktop consumes existing native `/api/gddz/dglab/*` backend routes |
| UX | improved | Visible DG-Lab replay workflow, status feedback and phone-width 44px touch target evidence |
| Performance | unchanged | Added bounded computed state and no polling/animation frequency changes |
| Maintainability | improved | DG-Lab helper mirrors YCY replay seams without copying transport logic |
| Observability | improved | Playback state and failure reasons become visible in the desktop UI |
| Security | unchanged | Relative API calls and hostile-field non-rendering are tested; no secret path added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `819518a`. SillyTavern
DG-Lab HUD controls, real running SillyTavern, browser zoom/user-theme matrix,
fresh install, real independent main-client execution and physical-device
readback remain unclaimed.

## 2026-08-08 GDDZ YCY Pause UI/HUD Visibility

Base commit and rollback point: `e7f107e` (`test: expose YCY pause status`).
Latest checkpoint risk: shared native/Tavern status now exposes sanitized
`ycyPause`, but neither the desktop YCY replay surface nor the SillyTavern HUD
renders that state. A user can therefore see YCY enabled, import a recording,
and still receive a blocked playback command without understanding that the
first-party timed-pause gate is intentionally active.

### Before Action

- One step: render the shared `ycyPause` state in both user-facing YCY replay
  surfaces and make replay permission fail closed while the pause is active.
- Ten steps: audio-reactive, replay, AI/game triggers and Tavern controls should
  share the same visible pause reason, so future UI does not retry or bypass the
  scheduler-owned gate.
- Hundred steps: hidden safety state would teach users and future maintainers
  to treat failed outputs as flaky transport behavior. The counterfactual is a
  separate pause route or modal, but that adds duplicate contracts and extra
  interruption. The selected design is a small inline safety status within the
  existing YCY panel hierarchy.

### UI Skill Invocation

- Skill: `ui-ux-pro-max`, read
  `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md` and
  `references/pro-rules.md`; for this desktop/web round the native/mobile
  checklist was treated as secondary and `references/quick-reference.md`
  sections 1-8 were used for web-relevant checks.
- Search evidence:
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "safety status badge pause state visible system status responsive dashboard" --domain ux -n 8`
  and
  `python3 /Users/apple/.codex/skills/ui-ux-pro-max/scripts/search.py "vue state rendering accessibility responsive component" --stack vue -n 8`.
- Selected rules: visible system status, focus states, semantic state text,
  horizontal-scroll avoidance, mobile-first responsive checks, non-color-only
  feedback, Vue state-bound rendering and semantic elements.
- Rejected rules: no new design system, no navigation restructure, no icon-only
  status, no decorative animation, no extra modal, no density toggle, no
  direct transport or token display.

### Planned Falsification

- Frontend permission derivation must reject `ycy.speed`/`ycy.mode` while
  `status.ycyPause.paused` is true, preserve bounded remaining time, and not
  expose target device ids or raw pause internals as UI strings.
- The desktop YCY replay component must contain a visible pause status region
  with `role="status"`/`aria-live`, keep the existing import-preview-confirm-stop
  flow, and continue using only relative XiaoNian API seams.
- The SillyTavern HUD visual harness must render a YCY pause banner when
  `/status` returns `ycyPause.paused: true`, disable replay, avoid leaking a
  hostile `targetDeviceId`, and keep 320px touch/overflow/focus checks clean.
- Focused tests: `node --test tests/frontend/state.test.mjs`,
  `node --test tests/frontend/layout-contract.test.mjs`,
  `node --test tests/frontend/runtime.test.mjs`,
  `node --test integrations/sillytavern/tests/hudVisual.test.js`, then
  `npm run test:frontend`, `npm run test:plugin`, `npm run build`,
  `git diff --check` and added-line boundary scan.
- This round must not claim real running SillyTavern, browser zoom/user-theme
  matrix, fresh install or physical-device readback.

### Evidence

- `mock-tested`: red-first `node --test tests/frontend/state.test.mjs`
  failed because `deriveOutputPermission()` still allowed `ycy.speed` while
  `status.ycyPause.paused` was true.
- `mock-tested`: red-first
  `node --test tests/frontend/layout-contract.test.mjs` failed because
  `YcyReplayStudio.vue` had no `ycyPause` rendering or pause status region.
- `mock-tested`: red-first `node --test tests/frontend/runtime.test.mjs`
  failed because imported YCY replay could still be played during an active
  timed pause.
- `mock-tested`: red-first
  `node --test integrations/sillytavern/tests/hudVisual.test.js` failed because
  the YCY HUD panel never reached `定时暂停中` and left replay visually
  available.
- `implemented`: `frontend/src/state.mjs` now treats active `ycyPause` as a
  YCY/Yokonex output-permission blocker for `ycy.speed` and `ycy.mode`.
- `implemented`: `frontend/src/components/YcyReplayStudio.vue` renders a
  compact `定时暂停中` status with `role="status"` and `aria-live="polite"`,
  changes the badge to `暂停中`, and keeps confirm playback disabled through the
  shared blocker.
- `implemented`: `integrations/sillytavern/ui/extension.js` and
  `integrations/sillytavern/ui/style.css` render the same sanitized pause state
  in the six-tab YCY HUD and disable replay while paused.
- `mock-tested`: `node --test tests/frontend/state.test.mjs` passed 9 tests.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  19 tests.
- `mock-tested`: `node --test tests/frontend/runtime.test.mjs` passed 14 tests.
- `mock-tested`: `node --test integrations/sillytavern/tests/hudVisual.test.js`
  passed 3 browser-harness tests.
- `mock-tested`: `npm run test:frontend` passed 60 tests.
- `mock-tested`: `npm run test:plugin` passed 28 tests.
- `implemented`: `npm run build` produced the production frontend bundle.
- `mock-tested`: a production-bundle Playwright harness rendered the desktop
  YCY pause surface at `375x812` dark and `1024x768` light, verified the pause
  text, disabled confirm button, no hostile pause-field leakage, no clipping,
  no vertical writing and no horizontal overflow. The first run caught a
  `31px` mobile YCY device select touch target; CSS was fixed to `44px` minimum
  at phone width and the harness passed on rerun. Screenshots are under
  `output/playwright/desktop-ycy-pause/`.
- `mock-tested`: the SillyTavern HUD browser harness rendered the paused
  `320px` dark-theme YCY panel, verified replay disabled, no sensitive
  pause-field leakage and no touch/overflow issues. Screenshot:
  `output/playwright/tavern-ycy-hud/paused-320.png`.
- `mock-tested`: final `git diff --check` returned clean.
- `mock-tested`: the changed product UI/runtime scan found no added direct
  `fetch`, remote URL, BLE/Web Bluetooth, WebSocket, MQTT, token, secret,
  client id, target id, Authorization, Cookie or CSRF runtime path. The broader
  added-line scan only matched documentation prohibitions and test canaries
  that assert hostile `targetDeviceId`/secret-shaped strings are not rendered.
- `blocked`: real running SillyTavern runtime, browser zoom/user-theme matrix,
  current-round fresh install, Electron full matrix and physical-device
  readback were not run in this slice.

### Hostile Review

- The UI derives user text only from `paused` and bounded `remainingMs`; it does
  not render `targetDeviceId`, raw `reason`, `pauseUntil`, audit data, command
  payloads, tokens or transport fields.
- Permission blocking lives in the shared frontend state helper, so desktop
  replay follows the same pause state even if another YCY capability is added
  to the replay plan.
- Tavern and desktop preserve existing import-preview-confirm-stop hierarchy.
  The pause state is an inline status, not a modal or new navigation layer, so
  emergency stop, device status and safety controls remain visible.
- The temporary desktop visual harness found an adjacent mobile touch target
  regression in the YCY device select; fixing it in the same component reduces
  beginner friction without changing transport behavior.
- No BLE, Web Bluetooth, WebSocket, MQTT, remote tunnel, API key, token,
  password, physical-device output or first-party license secret path was added
  to product code.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Desktop and Tavern YCY replay surfaces now show active timed pause and block replay |
| Safety | improved | Users can see the scheduler-owned pause gate instead of retrying hidden output failures |
| Evidence integrity | improved | Red-first failures and visual harness caught both missing state and touch-target issue |
| Installation | unchanged | No installer behavior changed; fresh install was not rerun |
| Compatibility | improved | Desktop and Tavern consume the shared `ycyPause` contract |
| UX | improved | Pause state is visible, semantic and non-modal; phone-width controls meet 44px in the checked desktop YCY surface |
| Performance | unchanged | Added computed/string formatting only; no polling or animation frequency changed |
| Maintainability | improved | Permission blocking is centralized; HUD and desktop render small derived views |
| Observability | improved | User-facing surfaces now reflect backend pause observability |
| Security | unchanged | Tests verify hostile target ids and raw pause fields are not rendered |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `e7f107e`. Full
Electron viewport matrix, real running SillyTavern, browser zoom/user-theme
matrix, current fresh install, live audio input and physical-device readback
remain unclaimed and stay in the unfinished ledger.

## 2026-08-08 GDDZ YCY Pause Status Visibility

Base commit and rollback point: `2c89413` (`test: add YCY timed pause gate`).
Latest checkpoint risk: YCY timed pause is enforced in the scheduler, but
native and Tavern status payloads do not expose that pause state. A future UI
could therefore show only `ycyEnabled: true` and make a temporary pause look
like an unexplained output failure.

### Before Action

- One step: expose sanitized `ycyPause` status in the shared status payload so
  native UI and Tavern HUD can show whether output is temporarily paused.
- Ten steps: desktop replay, audio-reactive controls, Tavern HUD, AI/game
  controls and future role/story surfaces should all consume the same backend
  pause status instead of inferring it from failed commands.
- Hundred steps: if pause visibility is omitted now, future UX may paper over
  safety gates with retries or hidden state. The counterfactual is to make each
  feature call a separate pause status route, but that creates duplicate UI
  contracts. The selected design is one shared status field.

### Planned Falsification

- `/api/health` and `/api/tavern/status` must both show `ycyPause.paused: true`
  during a pause with bounded `remainingMs`, `pauseUntil` and `reason`.
- The same shared status must return `paused: false` after expiry without
  leaking device identifiers, secrets, raw commands or audit details.
- Existing status fields such as `ycyEnabled`, `watchdog`, device counts and
  online devices must remain present.
- This round must not add UI, direct transport runtime, fresh-install claims or
  hardware claims.

### Evidence

- `mock-tested`: the red-first run of
  `node --test backend/tests/routes.test.js` failed on the new status
  visibility assertion because `body.ycyPause` was undefined in the shared
  status payload.
- `implemented`: `backend/app.js` now adds sanitized `ycyPause` status from
  `runtime.outputScheduler.ycyPauseStatus()` to the shared `statusPayload`.
  Native `/api/health`, Tavern `/api/tavern/status`, doctor and diagnostics
  status consumers inherit the same contract.
- `mock-tested`: `backend/tests/routes.test.js` covers a timed pause appearing
  in both native and Tavern status payloads with `paused`, `reason`,
  `remainingMs` and `pauseUntil`, verifies the serialized pause status does not
  include the target device id, and verifies status returns `paused: false`
  after expiry.
- `mock-tested`: syntax checks for `backend/app.js` and
  `backend/tests/routes.test.js` returned no syntax errors.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 33 tests.
- `mock-tested`: `npm run test:backend` passed 159 backend tests.
- `blocked`: no visible UI/HUD rendering, browser visual matrix, fresh install,
  real SillyTavern runtime or physical-device evidence is claimed.

### Hostile Review

- The status payload exposes only scheduler pause status: `paused`,
  `remainingMs`, `pauseUntil` and `reason`. It does not include target device
  ids, command logs, raw stop responses, secrets, transport details or audit
  entries.
- Native and Tavern status share the same `statusPayload`, so the HUD will not
  drift from desktop status semantics when a pause is active.
- Expired pauses report `paused: false` rather than stale positive state. The
  test waits past expiry and verifies the shared status resets without
  requiring a separate cleanup timer.
- This round only adds backend observability. It intentionally does not claim a
  user-visible pause banner, button state, accessibility behavior or visual
  acceptance.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Native and Tavern status can now report active YCY timed pauses |
| Safety | improved | UI/HUD consumers can distinguish a safety pause from unexplained output failure |
| Evidence integrity | improved | Red-first status failure proves the field was absent |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Native and Tavern status share the same field |
| UX | unchanged | No visible UI changed |
| Performance | unchanged | Status computation is in-memory and bounded |
| Maintainability | improved | Pause visibility is centralized in `statusPayload` |
| Observability | improved | `ycyPause` is visible to backend status consumers |
| Security | unchanged | No device id, secret, transport or audit payload is added to pause status |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `2c89413`. Visible
desktop/HUD pause rendering, UI matrix, fresh install, real SillyTavern runtime
and physical-device readback remain unclaimed.

## 2026-08-08 GDDZ YCY Timed Pause Gate

Base commit and rollback point: `51c3464` (`test: execute YCY audio reactive
output`). Latest checkpoint risk: first-party `ycy-controller-public` records a
timed pause/resume behavior, but the safe GDDZ interpretation is not yet
implemented. If copied literally, a pause expiry could restart or permit output
without rechecking current consent, settings, watchdog, device presence or
target ownership.

### Before Action

- One step: add a YCY-only temporary pause gate that stops current YCY scheduler
  outputs, blocks new YCY nonzero scheduling until `pauseUntil`, then only
  removes the block; it must never auto-restart output.
- Ten steps: this gate should work for manual, audio-reactive, replay, Tavern
  and future AI/game YCY paths because they all pass through `outputScheduler`.
  Native and Tavern routes must share one helper to prevent drift.
- Hundred steps: if timed pauses become ad-hoc route state, future role cards,
  stories, games and sensor loops could each implement different pause
  semantics. The counterfactual is to treat pause as a broad emergency stop,
  but that overreaches by blocking non-YCY brands. The selected design is a
  scheduler-owned YCY gate with ordinary authorization checks still required
  after expiry.

### Planned Falsification

- Calling timed pause while YCY output is active must stop virtual YCY speed and
  mode channels and leave readback at zero.
- Starting YCY output before the pause expires must fail with a YCY-specific
  pause error without sending a new device command.
- Starting YCY output after the pause expires must still require `ycyEnabled`,
  consent, watchdog and a valid device; revoking `ycyEnabled` during the pause
  must keep later output rejected.
- DG-Lab and legacy strength/shock paths must not inherit the YCY-specific
  pause gate.
- Native and Tavern pause routes must share the same helper and reject secret
  or unsupported route fields before stopping output.
- This round must not add BLE, Web Bluetooth, WebSocket, MQTT, Python runtime
  driver code, fresh-install claims or physical-device claims.

### Evidence

- `mock-tested`: the first red run of
  `node --test backend/tests/routes.test.js` failed on the two new pause route
  tests because native `/api/gddz/ycy/pause` and Tavern
  `/api/tavern/gddz/ycy/pause` returned HTML 404s instead of JSON route
  responses.
- `implemented`: `backend/app.js` now exposes native and Tavern YCY timed pause
  routes through one `handleYcyPause` helper. The helper reuses
  `YcyFeatureMapper.assertNoSecrets`, rejects unsupported fields, accepts
  `durationMs` or old-style `stopDuration`, and caps the pause duration at 60
  seconds.
- `implemented`: `backend/services/outputScheduler.js` now owns YCY pause
  status. It stops active tracked YCY scheduler outputs, invokes `ycy.stopAll`
  on matching online YCY devices, blocks new `ycy.speed` and `ycy.mode`
  scheduling with `YCY_TEMPORARY_PAUSE_ACTIVE` until expiry, and does not block
  DG-Lab/legacy output capabilities.
- `mock-tested`: a hostile follow-up route test first failed because a rejected
  `ycy.stopAll` did not escalate to global stop-all. `pauseYcy` now escalates
  to `emergencyStop('ycy-timed-pause-stop-failed')` on YCY stop failure.
- `mock-tested`: route tests cover secret-field rejection before stopping
  output, active virtual YCY speed/mode stop and readback zero, pause blocking
  confirmed audio-reactive output, DG-Lab output during a YCY pause, expiry
  allowing new output only when settings still allow it, later `ycyEnabled`
  revocation remaining effective after expiry, Tavern route parity and YCY stop
  failure escalation to global stop-all.
- `mock-tested`: syntax checks for `backend/app.js`,
  `backend/services/outputScheduler.js` and `backend/tests/routes.test.js`
  returned no syntax errors.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 32 tests.
- `mock-tested`: `npm run test:backend` passed 158 backend tests.
- `mock-tested`: final `git diff --check` returned clean.
- `mock-tested`: the added-line boundary scan over changed backend/docs files
  produced intentional test canaries, documentation prohibitions, the defensive
  `assertNoYcySecrets` helper reference and local `targetId` variables; it did
  not add BLE/WebSocket/MQTT, remote tunnel runtime code or real credential
  material.
- `blocked`: no real timed pause on physical YCY/Yokonex hardware, real
  independent main-client driver, fresh install or physical readback is
  claimed.

### Hostile Review

- Pause expiry never restarts output. It only removes the scheduler gate; any
  later nonzero YCY command must again pass `enabled`, consent, `ycyEnabled`,
  source permission, target device support, watchdog lease, output limits,
  cooldown and duration checks.
- Secret and remote-tunnel fields are rejected before output is stopped, so a
  hostile payload cannot smuggle credentials into audit or use an invalid route
  body to trigger device changes.
- The YCY pause gate is capability-specific. It blocks `ycy.speed` and
  `ycy.mode`, but route tests prove DG-Lab scheduling still works during a YCY
  pause.
- A failed YCY-specific stop now escalates to global emergency stop/stop-all and
  keeps the original failure visible. The test proves virtual YCY readback ends
  at zero even when the first YCY stop path rejects.
- Native and Tavern routes share one helper, reducing duplicate-copy drift
  between the desktop API and SillyTavern plugin seam.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | First-party timed pause semantics are available through native and Tavern routes |
| Safety | improved | Pause stops active YCY output, blocks new YCY output, does not auto-restart and escalates failed YCY stop to stop-all |
| Evidence integrity | improved | Red-first missing-route and missing-escalation failures prove both gaps were real |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Tavern and native API paths share the same pause helper |
| UX | unchanged | No visible UI changed |
| Performance | unchanged | No latency or scheduling frequency behavior changed |
| Maintainability | improved | Pause ownership lives in `outputScheduler` rather than per-route state |
| Observability | improved | Pause success/failure and escalation are audited |
| Security | unchanged | No credential storage, direct transport runtime or remote tunnel was added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `51c3464`. The route
does not yet expose a user-visible UI, real SillyTavern browser flow, fresh
install, independent main-client implementation or physical YCY/Yokonex
readback. Timed pause is `mock-tested` only.

## 2026-08-08 GDDZ YCY Audio-Reactive Runtime Dispatch

Base commit and rollback point: `4a9d136` (`test: execute YCY voice climax
stop`). Latest checkpoint risk: first-party `ycy-controller-public` audio
reactive behavior is parsed into a safe plan, but confirmed user intent still
does not reach the runtime scheduler. That leaves the user's first-party
audio-following detail under-integrated and easy to lose behind broad roadmap
language.

### Before Action

- One step: keep unconfirmed or device-less audio-reactive events plan-only,
  then dispatch confirmed positive-intensity events through the existing
  `outputScheduler` `ycy.speed` path for each mapped channel.
- Ten steps: this should become the common pattern for first-party sensor
  features: mapper validation and secret rejection first, explicit preview and
  target device second, shared watchdog/cooldown/auto-stop scheduling third,
  and native/Tavern route helpers sharing one implementation.
- Hundred steps: if sensor outputs gain direct device-writing shortcuts now,
  future AI NPC, game, screen and audio loops could gradually bypass the safety
  scheduler. The counterfactual is to leave audio-reactive plan-only forever,
  but that fails the user's request to fully fuse their first-party
  controller. The selected compromise executes only after explicit preview
  confirmation and remains scheduler-owned.

### Planned Falsification

- Audio-reactive requests without `previewConfirmed: true` must not send device
  commands and must explain that preview confirmation is required.
- Preview-confirmed requests without `deviceId` must not resolve an arbitrary
  default device.
- Zero-intensity requests must stay observe-only even when confirmed and a
  device id is present.
- Secret fields, token-shaped values, remote tunnels and unsupported fields
  must fail before runtime dispatch.
- Confirmed positive-intensity native and Tavern requests must heartbeat first,
  write `ycy.speed` through `outputScheduler`, and auto-stop the virtual YCY
  channel back to zero.
- This round must not add BLE, Web Bluetooth, WebSocket, MQTT, Python runtime
  driver code, fresh-install claims or physical-device claims.

### Evidence

- `mock-tested`: the red-first run of
  `node --test backend/tests/routes.test.js` failed on the new native
  audio-reactive assertion because the route returned no `runtimeDispatch`, and
  failed on the new Tavern assertion because
  `/api/tavern/gddz/ycy/audio-reactive` did not exist yet.
- `implemented`: `backend/app.js` now routes native
  `/api/gddz/ycy/audio-reactive` and Tavern
  `/api/tavern/gddz/ycy/audio-reactive` through one
  `handleYcyAudioReactive` helper. The helper keeps unconfirmed, device-less or
  non-positive suggested output plan-only, and dispatches confirmed
  positive-intensity events only through `runtime.outputScheduler.start`.
- `implemented`: `backend/services/ycyFeatureMapper.js` now accepts
  `previewConfirmed` and `deviceId` as route control fields for audio-reactive
  input while still scanning them for secret-shaped values and without storing
  them inside the mapped event body.
- `mock-tested`: `backend/tests/routes.test.js` covers no-preview,
  no-device, zero-intensity, secret-field rejection before dispatch, confirmed
  native A/B channel scheduling, confirmed Tavern C-channel scheduling, safety
  clamping and automatic virtual-channel stop back to zero.
- `mock-tested`: syntax checks for `backend/app.js`,
  `backend/services/ycyFeatureMapper.js` and `backend/tests/routes.test.js`
  returned no syntax errors.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 29 tests.
- `mock-tested`: `npm run test:backend` passed 155 backend tests.
- `mock-tested`: final `git diff --check` returned clean.
- `mock-tested`: the added-line boundary scan over changed backend/docs files
  produced only intentional test canaries and documentation prohibitions for
  token/secret/transport terminology; a product-source-only scan over changed
  backend runtime/service files had no matches for BLE/WebSocket/MQTT,
  remote-tunnel, credential or secret-boundary patterns.
- `blocked`: no live microphone/system-audio capture, real SillyTavern runtime,
  fresh install, independent main-client driver or physical-device readback is
  claimed.

### Hostile Review

- Mapper validation still runs before dispatch. A hostile `apiKey` field fails
  with `YCY_SECRET_FIELD_REJECTED` and leaves the virtual command log unchanged.
- `previewConfirmed` and `deviceId` are required for nonzero dispatch, so the
  route does not silently select the default device or convert ambient audio
  into a hidden control plane.
- The helper never calls BLE, Web Bluetooth, WebSocket, MQTT, Python runtime
  code, remote tunnels or direct `invokeCapability`; every nonzero write goes
  through `outputScheduler.start` and inherits watchdog lease, consent,
  `ycyEnabled`, speed max clamping, cooldown, duration and auto-stop behavior.
- Multi-channel dispatch is sequential and records the scheduler outputs. If a
  later channel fails after an earlier one starts, the helper attempts a
  scheduler stop rollback for already-started channels before rethrowing.
- Native and Tavern routes share one helper, reducing duplicate-copy drift
  between XiaoNian and the SillyTavern plugin seam.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | First-party YCY audio-reactive events can now execute preview-confirmed virtual `ycy.speed` output |
| Safety | improved | No-preview, no-device, zero-intensity and secret-bearing inputs remain non-dispatching; confirmed output uses scheduler limits and auto-stop |
| Evidence integrity | improved | Red-first failures proved the route gap; tests cover native and Tavern siblings |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Tavern and native API paths share the same helper |
| UX | unchanged | No visible UI changed |
| Performance | unchanged | No latency optimization changed; scheduler latency tracing remains existing behavior |
| Maintainability | improved | Audio-reactive runtime dispatch is centralized beside voice-climax dispatch |
| Observability | unchanged | Existing scheduler audit and latency records are reused |
| Security | unchanged | No credential storage, direct transport runtime or remote tunnel was added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `4a9d136`. Real audio
capture, live microphone/system-audio timing, real running SillyTavern, fresh
install, independent main-client implementation and physical YCY/Yokonex
readback remain outside this slice unless separately authorized and evidenced.

## 2026-08-08 GDDZ YCY Voice-Climax Runtime Stop

Base commit and rollback point: `ef614ef` (`test: add latency diagnostics
baseline`). Latest checkpoint risk: first-party `ycy-controller-public` voice
climax behavior is mapped as a stop-all safety plan, but the current local
route can still return a plan without proving the runtime stop path is invoked.
That leaves an important user-authored detail only half-integrated.

### Before Action

- One step: make triggered `/api/gddz/ycy/voice-climax` requests execute the
  existing `runtime.emergencyStop('ycy-voice-climax')` path after the mapper
  validates the event, while below-threshold voice samples remain observe-only.
- Ten steps: this establishes the pattern for first-party sensor events:
  validate and normalize in `YcyFeatureMapper`, then dispatch only through
  shared runtime safety owners, never directly to BLE, Web Bluetooth, MQTT,
  arbitrary device ids or raw capability writes.
- Hundred steps: if future audio-reactive/gameplay features skip this split,
  sensor data could gradually become a hidden control plane. The counterfactual
  is to keep every sensor mapping plan-only forever, but that fails the user's
  request to fully fuse first-party behavior. The safe compromise is runtime
  stop execution only for the safety-decreasing trigger.

### Planned Falsification

- A below-threshold voice-climax route call must not send any device command or
  stop-all request.
- A triggered voice-climax route call while YCY output is active must cancel via
  `runtime.emergencyStop`, pause automation, invoke stop-all and leave YCY
  speed/mode readback at zero in the virtual device.
- Secret fields, token-shaped values, remote tunnels and malformed voice
  dimensions must still fail before runtime dispatch.
- This round must not add BLE/Web Bluetooth/MQTT/runtime driver code and must
  not claim physical-device evidence.

### Evidence

- `mock-tested`: the red-first run of
  `node --test backend/tests/routes.test.js` failed on the new voice-climax
  trigger assertion because the route still returned
  `plan-only-no-device-write` instead of `runtime.emergencyStop`.
- `implemented`: `backend/app.js` now routes triggered YCY voice-climax events
  through a shared `handleYcyVoiceClimax` helper for both native
  `/api/gddz/ycy/voice-climax` and Tavern `/api/tavern/gddz/ycy/voice-climax`.
  The helper executes only `runtime.emergencyStop(reason)` after mapper
  validation returns a stop-all safety plan.
- `mock-tested`: `backend/tests/routes.test.js` now covers below-threshold
  voice-climax observe-only behavior, secret-field rejection before dispatch,
  native triggered emergency stop, Tavern triggered emergency stop, automation
  pause, stop-all invocation and virtual YCY A/B channel readback returning to
  zero.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 27 tests.
- `mock-tested`: syntax checks for `backend/app.js` and
  `backend/tests/routes.test.js` returned no syntax errors.
- `mock-tested`: `npm run test:backend` passed 153 backend tests.
- `mock-tested`: final `git diff --check` returned clean.
- `mock-tested`: the added-line boundary scan over changed backend/docs files
  produced only intentional test canaries and documentation prohibitions for
  token/secret/transport terminology; a product-source-only scan over changed
  backend runtime files had no matches for BLE/WebSocket/MQTT, remote-tunnel,
  credential or secret-boundary patterns.
- `blocked`: no physical-device voice trigger, live microphone stream, fresh
  install, independent main-client driver or hardware readback is claimed.

### Hostile Review

- The mapper still owns validation and secret rejection before any runtime
  dispatch. Unknown secret fields such as `apiKey` fail with
  `YCY_SECRET_FIELD_REJECTED`, so hostile payloads cannot trigger stop-all as a
  side effect of invalid input.
- The route dispatch is safety-decreasing only: it calls the existing runtime
  emergency stop path and does not call `outputScheduler.start`,
  `invokeCapability`, BLE, Web Bluetooth, MQTT, remote tunnels or arbitrary
  device-specific writes.
- Below-threshold events stay plan-only/observe-only, preserving the existing
  sensor mapping contract and preventing noisy audio samples from becoming a
  hidden control plane.
- Native and Tavern routes share one helper, reducing duplicate-copy drift
  between the XiaoNian client and SillyTavern plugin seam.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | First-party YCY voice-climax trigger now executes runtime stop instead of only returning a plan |
| Safety | improved | Triggered behavior is routed through `runtime.emergencyStop`; below-threshold and invalid inputs do not dispatch |
| Evidence integrity | improved | Red-first route failure proves the previous gap; route tests cover native and Tavern siblings |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Tavern and native API paths share the same helper |
| UX | unchanged | No visible UI changed |
| Performance | unchanged | No latency behavior changed |
| Maintainability | improved | Runtime dispatch logic is centralized in `backend/app.js` |
| Observability | unchanged | Existing audit/stop-all records are reused |
| Security | unchanged | No credential, transport runtime or remote tunnel was added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `ef614ef`.
Audio-reactive output remains plan-only, live microphone trigger evidence is
not claimed, and physical-device stop/readback still requires separate user
authorization plus the four-evidence hardware protocol.

## 2026-08-08 GDDZ Latency Diagnostics Baseline

Base commit and rollback point: `35591c0` (`test: add DG-Lab replay player
backend`). Latest checkpoint risk: the roadmap now requires latency decisions
for AI, UI, model routing and device dispatch, but the repository still has no
P50/P95/P99 baseline. If optimization starts before measurement, we can trade
off model quality, local inference, cloud routing or protocol behavior based on
anecdotes instead of evidence.

### Before Action

- One step: add a backend latency tracing foundation with bounded in-memory
  samples and `/api/diagnostics/latency`, covering HTTP route timing and
  output/replay scheduler slices without storing request bodies or secrets.
- Ten steps: this becomes the evidence seam for UI input tracing, intent/model
  first-token metrics, tool-generation timing, device dispatch/readback timing,
  auto-stop timing, SillyTavern proxy timing and low-end performance gates.
- Hundred steps: if latency telemetry is not privacy-safe and bounded now, the
  future cloud/local/federated-learning plan could accumulate sensitive prompts,
  device identifiers or unbounded telemetry. The counterfactual is to wait for
  a full observability stack, but that delays every model-speed decision.

### Planned Falsification

- Diagnostics must produce stable P50/P95/P99, max, count and recent sample
  summaries from deterministic test timings.
- HTTP route tracing must record method, normalized route label and status class
  without query strings, dynamic session/device/playback identifiers, request
  bodies, Authorization headers or provider keys.
- Output/replay slices must record scheduler/replay duration without raw pulse
  frames, raw prompts, tokens, target identifiers or transport configuration.
- The buffer must be bounded and resettable for tests; malformed durations must
  not poison percentile math.
- This round must not claim UI input, model first-token, real device readback,
  fresh install or hardware latency evidence.

### Evidence

- `mock-tested`: the first focused run of
  `node --test backend/tests/features.test.js` failed as expected because
  `backend/services/latencyDiagnosticsService.js` did not exist. This proved
  the new service test exercised a missing diagnostics seam.
- `mock-tested`: the first focused run of
  `node --test backend/tests/routes.test.js` failed as expected because
  `/api/diagnostics/latency` returned 404. This proved the route test exercised
  a missing HTTP diagnostics endpoint.
- `implemented`: `backend/services/latencyDiagnosticsService.js` now keeps a
  bounded in-memory sample window, normalizes HTTP routes without query strings,
  ignores invalid durations, computes P50/P95/P99/max/count and returns recent
  samples without request bodies or secret-bearing fields.
- `implemented`: `backend/runtime.js`, `backend/app.js`,
  `backend/services/outputScheduler.js` and `backend/services/replayPlayer.js`
  now wire latency diagnostics into runtime state, `/api/diagnostics/latency`,
  HTTP route timing, scheduler start/stop and replay play/stop.
- `mock-tested`: `backend/tests/features.test.js` covers deterministic
  percentile math, bounded buffers, invalid-duration rejection, query/body/header
  privacy, and real DG-Lab replay/output slices appearing as
  `replay:player.play` and `output:scheduler.start` without pulse frame data.
- `mock-tested`: `backend/tests/routes.test.js` covers sanitized HTTP route
  metrics for `/api/health?token=...` and
  `/api/chat/history/:sessionId?token=...` through
  `/api/diagnostics/latency`, with no query value, token-shaped text or raw
  session id in the response.
- `mock-tested`: syntax checks for `backend/services/latencyDiagnosticsService.js`,
  `backend/runtime.js`, `backend/app.js`, `backend/services/outputScheduler.js`,
  `backend/services/replayPlayer.js`, `backend/tests/features.test.js` and
  `backend/tests/routes.test.js` returned no syntax errors.
- `mock-tested`: `node --test backend/tests/features.test.js` passed 20 tests.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 26 tests.
- `mock-tested`: `npm run test:backend` passed 152 backend tests.
- `mock-tested`: final `git diff --check` returned clean.
- `mock-tested`: the added-line boundary scan over changed backend/docs files
  produced only intentional test canaries and documentation prohibitions for
  token/secret terminology; a second product-source-only scan over the changed
  backend runtime/service files had no matches for BLE/WebSocket/MQTT,
  remote-tunnel, credential or secret-boundary patterns.
- `blocked`: UI input timing, intent classification timing, model first-token
  timing, real main-client dispatch/readback timing, fresh install, low-end
  device benchmark and hardware latency evidence remain unclaimed.

### Hostile Review

- The diagnostics service stores only sanitized labels, status class, finite
  durations, coarse capability/source/code and timestamps. It never receives
  request body content from the HTTP middleware and does not persist samples to
  `LocalStore`.
- HTTP route names prefer the matched Express route template after routing
  completes, so dynamic segments such as `:sessionId`, `:deviceId` and
  `:playbackId` are recorded as contract shapes instead of raw identifiers.
  The route regression proves both a token-shaped query value and a raw session
  id stay out of the diagnostics response.
- Output and replay tracing records stage labels and capability/source only; it
  does not record pulse frames, prompts, model messages, provider keys, device
  transport config or raw identifiers.
- The old Tavern passive-autonomy test initially failed because failed output
  attempts are now more observable in audit. The assertion was narrowed to
  successful output sources, preserving the original safety claim while keeping
  the new failure observability.
- Remaining weak points are intentionally unclaimed: this is not UI latency,
  first-token latency, real readback latency, a low-end performance report or a
  network/device benchmark.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | `/api/diagnostics/latency` exposes bounded P50/P95/P99 route/output/replay summaries |
| Safety | unchanged | No control permissions, output limits or emergency-stop behavior changed |
| Evidence integrity | improved | Red-first service/route failures plus full backend suite prove the baseline seam was missing and is now exercised |
| Installation | unchanged | No installer or package path changed |
| Compatibility | unchanged | Native/Tavern routes keep existing behavior; latency middleware is internal to `/api/*` |
| UX | unchanged | No visible UI changed |
| Performance | improved | Measurement foundation exists, but no optimization or low-end benchmark is claimed |
| Maintainability | improved | Future latency work can attach to one bounded diagnostics service instead of ad-hoc logs |
| Observability | improved | HTTP, scheduler and replay stages now produce summarized latency diagnostics |
| Security | unchanged | Diagnostics are in-memory, sanitized and do not store bodies, headers, prompts or token values |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `35591c0`. UI,
model, real main-client, fresh-install and hardware latency coverage remain
outside this first diagnostics slice unless separately implemented and
evidenced.

## 2026-08-08 GDDZ DG-Lab Replay Player Backend

Base commit and rollback point: `3237ac7` (`test: add DG-Lab pulse scheduler
playback`). Latest checkpoint risk: DG-Lab pulse frames can now be scheduled
safely, but the replay compiler still produces preview-only DG-Lab plans with
no confirmed playback API. If the next UI or Tavern HUD directly calls
`/api/output/start`, it could bypass preview confirmation, replay cancellation,
plan field filtering or active playback bookkeeping.

### Before Action

- One step: add only a backend DG-Lab replay player/API slice that consumes
  preview-confirmed pulse inputs, compiles them through the existing
  `ReplayCompiler`, maps `dglab.clear` to the scheduler-backed `dglab.pulse`
  stop path and preserves emergency/settings stop behavior.
- Ten steps: this becomes the seam for desktop DG-Lab replay UI, Tavern HUD DG
  controls, independent-main-client conformance, monitor readback, reconnect
  tests and later V4 slot routing without duplicating device writes.
- Hundred steps: if DG-Lab replay grows a separate execution runtime, YCY and
  DG-Lab will drift in safety, audit and cancellation semantics. The
  counterfactual is to wait for full UI, but that would leave route and player
  contracts untested until visual work increases the blast radius.

### Planned Falsification

- DG-Lab replay must reject playback without `previewConfirmed: true`, disabled
  `dglabEnabled`, unsupported request fields and malformed/secret-shaped pulse
  input before any output write.
- Confirmed playback must heartbeat before the first pulse append, write only
  `dglab.pulse` through `outputScheduler`, preserve channel keying, and finish
  with pulse frames cleared.
- Stopping a playback while a pulse append is still pending must compensate the
  late write back to zero.
- Emergency stop and settings reduction must cancel pending replay timers and
  clear active DG-Lab pulse frames.
- No route or test may introduce Web Bluetooth, WebSocket, MQTT, remote tunnels,
  persisted raw client/target identifiers, token strings or physical hardware
  claims.

### Evidence

- `mock-tested`: the first focused run of
  `node --test backend/tests/features.test.js` failed as expected because
  `runtime.replayPlayer.playDglabPulse` did not exist. This red-first failure
  proved the new service assertions exercised the missing DG-Lab player seam.
- `mock-tested`: the first focused run of
  `node --test backend/tests/routes.test.js` failed as expected because
  `/api/gddz/dglab/pulse/preview` fell through to the frontend HTML fallback.
  This proved the route test exercised a missing API route, not an existing
  happy path.
- `implemented`: `backend/services/replayPlayer.js` now supports
  `playDglabPulse()`, DG-Lab replay plan validation, explicit DG-Lab playback
  field allow-listing, and maps compiler `dglab.clear` actions back to the
  scheduler-backed `dglab.pulse` stop path.
- `implemented`: `backend/app.js` now exposes native and Tavern thin-proxy DG
  routes for pulse preview, confirmed play and playback stop. Tavern status
  also reports `dglabEnabled` so a HUD can reflect the real backend switch.
- `mock-tested`: `backend/tests/features.test.js` covers DG-Lab replay preview
  requirement, disabled `dglabEnabled`, unsupported client field rejection,
  confirmed pulse scheduling, heartbeat-before-append, all-zero completion and
  compensation of a delayed append that finishes after playback cancellation.
- `mock-tested`: `backend/tests/routes.test.js` covers native and Tavern DG-Lab
  pulse preview/play/stop seams, no-write preview, preview-required playback,
  rejected raw target identifier fields, scheduler dispatch and stop readback.
- `mock-tested`: syntax checks for `backend/services/replayPlayer.js`,
  `backend/app.js`, `backend/tests/features.test.js` and
  `backend/tests/routes.test.js` returned no syntax errors.
- `mock-tested`: `node --test backend/tests/features.test.js` passed 19 tests.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 25 tests.
- `mock-tested`: `npm run test:backend` passed 150 backend tests.
- `mock-tested`: `git diff --check` returned no errors.
- `mock-tested`: the added-line boundary scan over changed backend source and
  tests found no new Web Bluetooth, WebSocket, MQTT, remote tunnel, raw
  client-id, raw target-id, bearer/API-key, secret, token or password-shaped
  additions.
- `blocked`: this round did not add a desktop DG-Lab UI, SillyTavern HUD visual
  controls, real independent main-client execution, fresh install evidence or
  physical DG-Lab device readback.

### Hostile Review

- DG-Lab playback still enters output through `ReplayCompiler` and
  `outputScheduler`; no route accepts arbitrary compiled action envelopes from
  the browser, and unsupported fields such as `targetId` fail before any write.
- `dglab.clear` is not treated as a new scheduler output family. It is reduced
  to `dglab.pulse` stop with the active schedule generation when present, so
  stop, stale-stop and auto-stop semantics stay shared with the scheduler.
- Tavern exposure is only the existing loopback thin proxy namespace under
  `/api/tavern`; this round added no Web Bluetooth, WebSocket, MQTT, remote
  tunnel, transport runtime, token handling or physical-device driver.
- The delayed-write test specifically attacks the window where a playback is
  cancelled before a scheduled append finishes. The late append is compensated
  back to a channel stop, preventing cancelled playback from leaving pulse
  frames running.
- Remaining weak points are intentionally unclaimed: no UI matrix, no real
  SillyTavern runtime, no independent main-client implementation, no reconnect
  soak and no hardware evidence.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | DG-Lab pulse preview/play/stop now has backend and Tavern route seams |
| Safety | improved | Preview confirmation, disabled switch rejection, scheduler dispatch, stop generation and late-write compensation are covered |
| Evidence integrity | improved | Red-first service and route failures prove the added tests covered missing seams |
| Installation | unchanged | No installer, package or fresh install path changed |
| Compatibility | improved | Tavern loopback API now exposes the same DG-Lab replay player as native API |
| UX | unchanged | No visible UI or HUD controls changed |
| Performance | unknown | No replay latency, low-resource or soak benchmark was run |
| Maintainability | improved | DG-Lab replay shares YCY replay/player abstractions and scheduler safety instead of a separate runtime |
| Observability | improved | Replay audit events now include DG-Lab plan/play/stop outcomes through the existing player |
| Security | unchanged | Field allow-listing was added; no new secret-bearing transport or credential path was introduced |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `3237ac7`. UI/HUD
surfaces, real independent main-client execution, reconnect/soak, fresh install
and physical DG-Lab readback remain outside this backend slice unless separately
implemented and evidenced.

## 2026-08-08 GDDZ DG-Lab Pulse Scheduler Playback

Base commit and rollback point: `5aafe3d` (`test: add GDDZ monitor failure
fixtures`). Latest checkpoint risk: DG-Lab pulse frames are already normalized
by the capability contract and the cross-brand replay compiler, but the shared
`outputScheduler` still rejects `dglab.pulse`. If playback is added without a
small scheduler-gated slice, future UI or replay-player work could bypass
watchdog, duration, auto-clear or final-zero semantics.

### Before Action

- One step: add only `dglab.pulse` scheduler playback behind the existing
  `dglabEnabled` switch, watchdog lease, channel keying, duration clamp and
  automatic stop path.
- Ten steps: this becomes the execution seam for the future DG-Lab replay
  player, Tavern HUD exposure, desktop replay timeline, monitor-stream
  readback, live main-client conformance and settings-reduction cancellation.
- Hundred steps: if pulse playback is implemented as a special replay runtime
  instead of a scheduler capability, DG-Lab can drift away from YCY and legacy
  output safety. The counterfactual is to postpone pulse playback until a full
  DG-Lab UI exists, but that would leave the already compiled pulse plans with
  no safe execution contract.

### Planned Falsification

- Default settings must reject `dglab.pulse` before heartbeat or device writes,
  and invalid channels, invalid frames, unsupported versions and non-positive
  durations must fail closed.
- Enabled `dglab.pulse` must heartbeat before the first nonzero/pulse write,
  invoke only the virtual or isolated HTTP main-client capability, and
  auto-stop the same channel through `dglab.pulse` stop or equivalent clear.
- Same-channel cooldown must block overlapping pulse playback while the other
  channel remains independent.
- Watchdog unsafe, emergency stop, shutdown and settings reduction must clear
  active pulse frames back to inactive/empty.
- No test may introduce real BLE, MQTT, Web Bluetooth, remote tunnel,
  persisted token/client-id/target-id strings or physical hardware claims.

### Evidence

- `mock-tested`: the first focused run of
  `node --test backend/tests/deviceCapabilityContracts.test.js` failed as
  expected because `dglab.pulse` still returned `CAPABILITY_UNSUPPORTED`. This
  red-first failure proved the new assertions exercised the missing scheduler
  seam.
- `implemented`: `backend/services/outputScheduler.js` now accepts
  `dglab.pulse` as a DG-Lab output capability, normalizes channel, frames and
  pulse version, rejects all-zero pulse frames, routes playback through
  `append`, records frame count as the scheduled value and auto-stops the same
  channel through the existing stop path.
- `implemented`: `backend/app.js` now forwards only explicit scheduler-safe
  output fields needed by YCY/DG-Lab manual starts, including channel,
  speed/mode and pulse frame fields. It does not forward client identifiers,
  target identifiers, credentials or arbitrary token material.
- `implemented`: `backend/tests/isolatedHttpAcceptance.test.js` now gives the
  isolated main-client fixture a `dglab.pulse` append/stop handler using the
  shared DG-Lab validators.
- `mock-tested`: `backend/tests/deviceCapabilityContracts.test.js` covers
  default-disabled `dglab.pulse`, invalid channels, invalid frames, unsupported
  versions, zero duration, all-zero frames, watchdog-before-write, command
  ordering, auto-stop frame clearing, per-channel cooldown, independent channel
  playback and shutdown clearing.
- `mock-tested`: `backend/tests/isolatedHttpAcceptance.test.js` covers
  production-adapter `dglab.pulse` scheduling through
  `HttpControlPanelClient`, active pulse readback, auto-stop and final all-zero
  readback in the isolated HTTP fixture.
- `mock-tested`: `backend/tests/routes.test.js` covers the `/api/output/start`
  input boundary forwarding pulse fields and disabling `dglabEnabled` through
  `/api/settings` immediately clearing an active pulse output.
- `mock-tested`: focused syntax checks for `backend/app.js`,
  `backend/services/outputScheduler.js`, `backend/tests/routes.test.js`,
  `backend/tests/deviceCapabilityContracts.test.js` and
  `backend/tests/isolatedHttpAcceptance.test.js` returned no syntax errors.
- `mock-tested`: `node --test backend/tests/deviceCapabilityContracts.test.js`
  passed 22 tests.
- `mock-tested`: `node --test backend/tests/isolatedHttpAcceptance.test.js`
  passed eight tests.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 23 tests.
- `mock-tested`: `npm run test:backend` passed 145 backend tests.
- `mock-tested`: `git diff --check` returned no errors.
- `mock-tested`: the added-line boundary scan over changed backend source and
  tests found no new `navigator.bluetooth`, WebSocket, MQTT, remote tunnel,
  client-id, target-id, bearer/API-key or secret-shaped additions.
- `blocked`: this round did not add a DG-Lab user-facing replay player or HUD,
  did not run a real independent main-client process, did not fresh-install the
  product and did not perform physical DG-Lab hardware readback.

### Hostile Review

- The new `/api/output/start` forwarding is an explicit allow-list for scheduler
  fields; it does not pass browser headers, client IDs, target IDs, secrets or
  transport/runtime configuration into the scheduler.
- `dglab.pulse` still uses the same output scheduler path as strength, shock,
  YCY and DG-Lab intensity: settings permission, source permission, current
  device resolution, watchdog lease, serialized channel writes, cooldown,
  audit, auto-stop and emergency-stop shutdown.
- The pulse scheduler path does not expose `updateActive`; DG-Lab waveform
  updates remain forced through replay-compiled starts, avoiding ad-hoc live
  mutation of pulse frames.
- The settings-reduction route test proved that turning off DG-Lab while pulse
  frames are active triggers the existing safety stop and clears frames. This
  closes the largest fail-open risk in this slice.
- Remaining weak points are intentionally unclaimed: no real main-client driver
  has consumed these actions, no V4 client/slot routing was implemented, no UI
  import/playback surface exists for DG-Lab pulse plans and no hardware was
  authorized.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | `dglab.pulse` can now schedule virtual and isolated HTTP playback through the shared output scheduler |
| Safety | improved | Disabled settings, malformed frames, all-zero frames, cooldown, auto-stop, shutdown and settings reduction fail closed or clear frames |
| Evidence integrity | improved | Red-first scheduler failure plus focused and backend suites prove the new path was missing and is now exercised |
| Installation | unchanged | No installer or fresh-install path changed |
| Compatibility | improved | The production HTTP fixture now covers DG-Lab pulse append/stop shape behind `HttpControlPanelClient` |
| UX | unchanged | No user-facing UI changed in this round |
| Performance | unknown | No pulse soak, low-resource or latency benchmark was run |
| Maintainability | improved | DG-Lab pulse uses the same scheduler abstractions instead of a separate replay runtime |
| Observability | improved | Audit and tests now expose pulse action, frame count, stop and settings-reduction behavior |
| Security | unchanged | No transport runtime, remote tunnel or secret-bearing field was introduced |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `5aafe3d`. The next
device-side steps are a DG-Lab replay player/HUD surface that consumes
preview-confirmed pulse plans, live independent-main-client conformance,
reconnect/soak testing, V4 client/slot routing and separately authorized
hardware readback with the full four-item physical evidence protocol.

## 2026-08-08 GDDZ DG-Lab/YCY Monitor Failure Fixtures

Base commit and rollback point: `8bee685` (`test: add Tavern YCY HUD browser
matrix`). Latest checkpoint risk: YCY/Yokonex and DG-Lab virtual devices have
scheduler and production HTTP fixtures, but monitor-stream evidence is still
mostly generic. If brand-specific monitor updates and failure paths are not
tested now, later DG-Lab pulse playback or real main-client work could ship with
stale readback, reconnect loops that silently fail, or closed streams that still
emit device state.

### Before Action

- One step: add focused in-memory and isolated HTTP main-client tests for
  YCY/DG-Lab monitor-stream initial snapshots, update events, failure events
  and close behavior without adding new physical output.
- Ten steps: these fixtures become the readback contract for future DG-Lab
  pulse playback, Tavern HUD live state, desktop UI telemetry and main-client
  conformance tests.
- Hundred steps: if monitor readback is treated as generic transport plumbing,
  brand-specific fields such as YCY speeds/modes, DG-Lab strengths/pulses and
  websocket pairing presence can drift from UI and AI decisions. The
  counterfactual is to wait until real hardware, but then failure semantics
  would be discovered too late and harder to isolate.

### Planned Falsification

- In-memory monitor streams must emit an initial history/snapshot before any
  command-driven update and must stop emitting after `close()`.
- A forced in-memory monitor failure must call `onError` without mutating
  device output state or pretending the stream is still healthy.
- Isolated HTTP monitor fixtures must stream YCY and DG-Lab device state through
  the production `HttpControlPanelClient.openMonitorStream()` parser.
- A broken isolated HTTP stream must trigger `onError`, invalidate discovery and
  avoid replaying stale success evidence.
- No test may send real BLE/MQTT/WebSocket commands, persist token/clientId or
  targetId strings, or claim hardware readback.

### Evidence

- `implemented`: `backend/services/inMemoryControlPanelClient.js` now supports
  brand monitor-stream failure injection, initial `history` snapshots, update
  events, missing-device errors and idempotent `close()` listener cleanup.
- `mock-tested`: `backend/tests/deviceCapabilityContracts.test.js` now covers
  virtual YCY and DG-Lab monitor streams for initial history, command-driven
  updates, same-tick update-before-history ordering, no post-close events and
  forced monitor failures that report `onError` without mutating device output.
- `implemented`: `backend/tests/isolatedHttpAcceptance.test.js` now exposes an
  isolated main-client `/api/devices/:id/monitor-stream` SSE fixture with
  `history`/`update` events, per-device stream cleanup, failure injection and
  stream shutdown during fixture close.
- `mock-tested`: the isolated HTTP fixture proves
  `HttpControlPanelClient.openMonitorStream()` receives YCY speed/mode state
  and DG-Lab strength/pulse/websocket-pairing-shaped state through the
  production adapter.
- `mock-tested`: a forced isolated HTTP monitor failure calls `onError`, does
  not call `onOpen`, emits no stale `onData`, invalidates the discovery cache
  and leaves all virtual outputs at zero.
- `mock-tested`: `node --check backend/tests/isolatedHttpAcceptance.test.js`
  returned no syntax errors.
- `mock-tested`: `node --test backend/tests/deviceCapabilityContracts.test.js`
  passed 20 tests.
- `mock-tested`: `node --test backend/tests/isolatedHttpAcceptance.test.js`
  passed seven tests.
- `mock-tested`: `npm run test:backend` passed 141 backend tests.
- `mock-tested`: `git diff --check` returned no errors.
- `mock-tested`: the added-line source scan over
  `backend/services/inMemoryControlPanelClient.js` found no new
  BLE/WebSocket/MQTT/remote-tunnel/client-id/target-id/bearer/API-key/secret
  patterns; the broader code/test scan only matched `targetIdPresent` boolean
  assertions for DG-Lab pairing-shape readback, not a persisted identifier.
- `blocked`: this round did not implement DG-Lab pulse playback, did not run a
  real independent main-client process, did not run a reconnect/soak matrix and
  did not perform physical YCY/Yokonex or DG-Lab hardware readback.

### Hostile Review

- The in-memory failure path removes its listener before reporting `onError`,
  and the regression test proves later device updates do not leak into the
  failed stream. This guards a future UI from rendering stale success after a
  broken monitor channel.
- The isolated HTTP fixture uses only loopback HTTP/SSE routes in the test
  process. It adds no BLE, MQTT, WebSocket, firmware, token, client-id or
  target-id runtime to this repository.
- The production-adapter failure test starts from a populated discovery cache,
  forces the monitor route to fail, then asserts the cache is cleared. That
  specifically targets the stale-readback failure mode instead of only checking
  that an error callback fires.
- The positive SSE test checks brand-shaped payloads, not just generic
  sequences: YCY `speeds`, `speedPercents` and `modes`; DG-Lab `strengths`,
  `pulses` and websocket pairing presence. This keeps the future main-client
  contract from collapsing into an untyped message pipe.
- Remaining weak points are intentional: this is not a live main-client
  conformance run, not V4 client/slot routing, not DG-Lab pulse playback and
  not hardware evidence. Those stay in the unfinished list.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | YCY/DG-Lab monitor history, update, update-before-history, failure and close paths now have virtual and isolated HTTP coverage |
| Safety | unchanged | No new physical output path or nonzero hardware authorization was added |
| Evidence integrity | improved | Failure tests prove no stale monitor data or cached discovery success is reused after a broken stream |
| Installation | unchanged | No installer or fresh-install path changed |
| Compatibility | improved | `HttpControlPanelClient` is now exercised against brand-shaped SSE fixture payloads |
| UX | unchanged | No user-facing UI changed |
| Performance | unknown | No reconnect soak, latency budget or resource-pressure run was performed |
| Maintainability | improved | Shared monitor fixture semantics now exist before DG-Lab pulse playback and live HUD telemetry |
| Observability | improved | Tests expose history/update/error/close event ordering explicitly |
| Security | unchanged | Added-line scans found no new source transport or secret boundary drift; test-only `targetIdPresent` matches are pairing-shape booleans |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `8bee685`. Next
evidence steps are DG-Lab pulse playback through the scheduler, a live
independent main-client conformance run, longer reconnect/close soak, V4
client/slot routing and separately authorized hardware readback with the full
four-item physical evidence protocol.

## 2026-08-08 GDDZ Tavern YCY Browser Harness Matrix

Base commit and rollback point: `9845a43` (`docs: record Tavern YCY install
evidence`). Latest checkpoint risk: the current six-tab SillyTavern HUD now has
first-party/user-authorized YCY replay controls and fresh install-layout
evidence, but visual acceptance still belongs to source strings and file hashes
rather than a current rendered browser artifact. If this remains untested, long
YCY recording names, six compact tabs, small-width HUD controls or keyboard
focus could regress while the verification matrix still sounds stronger than
the evidence.

### Before Action

- One step: add a temporary browser harness that serves the canonical
  `integrations/sillytavern/ui/extension.js` and `style.css` with minimal
  SillyTavern import stubs, then inspect the YCY tab across the required width
  matrix without touching the user's existing `8001` listener.
- Ten steps: this becomes the fast visual safety net before a real running
  SillyTavern session, DG-Lab HUD exposure, story/role-card surfaces and the
  future full information-architecture redesign.
- Hundred steps: if GDDZ keeps relying on static HUD tests, the product can
  recreate the old `st-iot-bridge` drift problem where the repository says a
  feature exists but users see clipped, duplicated or unreachable controls. The
  counterfactual is to start a full SillyTavern runtime now, but the local
  `8001` port is already owned by another process and must not be overwritten
  for mock-level visual evidence.

### UI Skill Invocation

- Skill: `evidence-led-delivery` read from
  `/Users/apple/.codex/skills/evidence-led-delivery/SKILL.md`.
- Shared standard: `/Users/apple/.agent/DEVELOPMENT.md` read and
  `node /Users/apple/.agent/verify-entrypoints.js` passed.
- Project rules: `AGENTS.md`, `docs/plan/2026-08-08-gddz-long-term-action-plan.md`,
  `docs/plan/managed-delivery-ledger.md` and
  `docs/test/current-verification-matrix.md` were reread.
- Skill: `ui-ux-pro-max` read from
  `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`.
- References: `references/quick-reference.md` and `references/pro-rules.md`.
- Query:
  `SillyTavern companion HUD YCY replay real browser responsive clipping keyboard touch --domain ux`.
- Selected rules: touch-friendly targets, keyboard navigation, visible focus
  states, 8px touch spacing, no horizontal scroll, viewport meta, mobile-first
  breakpoints, dynamic text/long-content resistance and reduced-motion support.
- Rejected rules: a full visual redesign, density mode, font shrinking or
  using truncation to hide layout failure. This round preserves the existing HUD
  language and tests it honestly.
- Playwright skill: `/Users/apple/.codex/skills/playwright/SKILL.md` was read;
  `npx` is available (`10.9.8`). The milestone uses an automated browser test
  because repository CI needs repeatable visual assertions; screenshots go
  under `output/playwright/`.

### Planned Falsification

- The harness must import the current canonical extension and stylesheet rather
  than a copied fixture.
- Widths `320`, `375`, `768`, `1024`, `1440` and `1920` must render the open
  YCY panel with no document/HUD horizontal overflow.
- Critical labels, status badges, tabs, buttons, selects and compact values must
  have positive visible dimensions, avoid vertical writing, and not exceed their
  visible boxes except for body/explanatory copy that is allowed to wrap.
- Long device names, long recording names, recent imports, disabled/backend
  error state, imported/armed state and playing/stop state must all be exercised.
- Keyboard focus must reach the YCY tab, JSON editor, YCY device selector,
  import, confirm and stop controls with focus styling still detectable.
- The harness must not claim real SillyTavern runtime, live backend, physical
  YCY/Yokonex output or hardware readback.

### Evidence

- `mock-tested`: `node --check integrations/sillytavern/ui/extension.js` and
  `node --check integrations/sillytavern/tests/hudVisual.test.js` returned no
  syntax errors.
- `mock-tested`: the first `node --test
  integrations/sillytavern/tests/hudVisual.test.js` run failed before fixes.
  It caught the stale five-column override for a six-tab HUD, sub-44px mobile
  touch targets, horizontally clipped live runtime status and a Playwright
  textarea fill/blur race that could hide the real UI assertions.
- `implemented`: `integrations/sillytavern/ui/style.css` now keeps the tool
  tabs at six columns, gives phone-width and coarse-pointer HUD controls
  44px-minimum touch height, and widens the full-size runtime status chip.
- `implemented`: `integrations/sillytavern/ui/extension.js` now uses compact
  status labels such as `实时`, `待机` or `离线` at compact HUD widths while
  preserving the full live detail in the title text.
- `mock-tested`: `integrations/sillytavern/tests/hudVisual.test.js` serves the
  canonical `extension.js` and `style.css` with SillyTavern import stubs and
  mock plugin API routes. It covers online imported/armed/playing YCY replay at
  `320`, `375`, `768`, `1024`, `1440` and `1920` widths, plus offline light
  theme at `320` and `1024`.
- `mock-tested`: the browser assertions verify no document/HUD horizontal
  overflow, six visible tool tabs on one stable row, positive visible boxes, no
  vertical writing, no critical label/button/select/status clipping, 44px
  phone-width touch boxes for primary controls, keyboard focus reachability for
  YCY tab/editor/select/import/stop controls and screenshot capture.
- `mock-tested`: focused screenshots were captured under
  `output/playwright/tavern-ycy-hud/` for
  `online-playing-320/375/768/1024/1440/1920.png` and
  `offline-light-320/1024.png`. The `320px` online and offline screenshots
  were manually inspected after the passing run.
- `mock-tested`: `node --test integrations/sillytavern/tests/hudVisual.test.js`
  passed two browser-harness tests after fixes.
- `mock-tested`: `npm run test:plugin` passed 27 plugin tests, including the
  new browser matrix, existing proxy safety boundaries, HUD source guards and
  the updated CRLF-normalized CSS baseline SHA-256
  `C083A509DAA54E8CB9F0790314984D3EBCAD3803C8D8C9E6D89BC28CCD92A14F`.
- `mock-tested`: `npm run test:installer` passed seven installer tests and
  `git diff --check` returned no errors.
- `mock-tested`: the non-test source boundary scan matched only pre-existing
  `st-iot-hud-mqtt-pair*` CSS selectors. The added-line transport/secret scan
  over changed HUD source and tests returned no matches for BLE, new WebSocket,
  MQTT runtime, remote tunnels, `clientId`, `targetId`, bearer/API-key or
  secret-shaped additions.
- `blocked`: this is not a real running SillyTavern runtime attached to the
  user's existing `8001` process, not a browser zoom matrix, not a live backend
  acceptance run and not physical YCY/Yokonex hardware readback.

### Hostile Review

- The harness reads current source files directly from
  `integrations/sillytavern/ui/`; there is no copied fixture that can drift
  independently from the plugin shipped by the installer.
- The initial failing run proved the test can detect the exact UI regressions
  this milestone was meant to catch: stale CSS overrides, touch target
  regression and status clipping.
- The test advances YCY replay through mock Tavern plugin routes only. It does
  not introduce BLE, WebSocket, MQTT, token, remote tunnel or physical device
  runtime behavior into the SillyTavern HUD.
- A remaining weak point is zoom and real SillyTavern chrome. The harness
  proves browser-rendered HUD layout under controlled imports and API mocks,
  but not SillyTavern's full DOM, extension loader timing, user themes or live
  `8001` state.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | YCY HUD imported/armed/playing and offline states now have browser-harness coverage |
| Safety | unchanged | No device output path or physical output authorization changed |
| Evidence integrity | improved | Static HUD claims are now backed by failing-then-passing browser assertions |
| Installation | unchanged | Installer still passed; no new fresh install was performed this round |
| Compatibility | improved | Six-tab HUD no longer inherits a stale five-column CSS override |
| UX | improved | 320/375 touch controls meet 44px height and runtime status avoids silent clipping |
| Performance | unchanged | No runtime workload or model path changed |
| Maintainability | improved | Visual harness reuses canonical HUD files and guards future CSS drift |
| Observability | improved | Screenshots and layout issue strings expose future HUD regressions |
| Security | unchanged | No new secret or transport surface was introduced |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `9845a43`. The next
evidence step for this surface is a real running SillyTavern visual matrix with
the current six-tab HUD, browser zoom coverage, long-text user themes and the
same no-overflow/no-clipping/focus/touch assertions. Physical-device readback
still requires separate explicit user authorization.

## 2026-08-08 GDDZ Tavern YCY Fresh Install Layout

Base commit and rollback point: `a844576` (`feat: expose YCY replay in Tavern
HUD`). Latest checkpoint risk: the current six-tab SillyTavern HUD is
`mock-tested`, but the fresh-install evidence in the verification matrix still
belongs to the older five-tab HUD. If that stale evidence is left ambiguous, a
future release could claim the YCY HUD was installed and packaged when only the
source-level proxy tests had run.

### Before Action

- One step: install the current canonical plugin into an empty
  SillyTavern-shaped `1.18.0` directory, verify config mutation, copied server
  and UI file hashes, accepted CSS hash, YCY tab source, no duplicate plugin
  mirror and cleanup of the temporary install root.
- Ten steps: this becomes the installation baseline before a real running
  SillyTavern browser matrix, release packaging, Windows fresh install and
  future DG-Lab/YCY UI additions.
- Hundred steps: if the project treats source tests as install proof, duplicate
  delivery copies or stale packaged HUD assets can reappear. The counterfactual
  is to wait for a full browser run before recording anything, but a smaller
  install-layout proof is cheaper and catches copy/hash/config drift now.

### UI And Install Review Invocation

- Skill: `ui-ux-pro-max` read from
  `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`.
- References: `references/quick-reference.md` and `references/pro-rules.md`.
- Query:
  `SillyTavern companion HUD fresh install replay confirmation accessibility responsive --domain ux`.
- Selected rules: confirmation messages, confirmation before risky output,
  no horizontal scroll, mobile-first and breakpoint testing remain required for
  the later browser matrix; this install round can only prove assets and config.
- Rejected rules: claiming visual acceptance from file hashes. Hashes prove
  current files were copied, not that the HUD renders correctly.
- Playwright skill: `/Users/apple/.codex/skills/playwright/SKILL.md` was read
  and `npx` is available (`10.9.8`), but real browser automation is intentionally
  deferred to the next visual matrix milestone.

### Planned Falsification

- The installed server/UI hashes must equal the canonical source files.
- The target config must set port `8001` and `enableServerPlugins: true`.
- The installed UI must contain the `YCY` tab, preview-confirm controls and the
  plugin-only route seam, while still excluding direct BLE/WebSocket/MQTT/token
  runtime material.
- The install must not create a second plugin source or leave a transaction
  directory behind.
- The temporary SillyTavern-shaped install root must be removed after evidence
  capture.

### Evidence

- `fresh-install-tested`: before the run, `/tmp` had 27Gi available and no
  matching `xiaonian-st-install-*`, `xiaonian-st-gddz-*` or `st-iot-*`
  temporary roots were present.
- `fresh-install-tested`: a new empty SillyTavern-shaped `1.18.0` directory at
  `/var/folders/zv/vvwy1j0n1gbg9fmy32fv9bnw0000gn/T/xiaonian-st-gddz-R2CP7S`
  was created with `config.yaml` initially set to port `7777` and
  `enableServerPlugins: false`, then installed through
  `scripts/install-sillytavern-plugin.js`.
- `fresh-install-tested`: the installer wrote server files to
  `plugins/st-iot-bridge`, UI files to
  `public/scripts/extensions/third-party/st-iot-bridge`, changed config to port
  `8001` with `enableServerPlugins: true`, and produced server/UI hashes equal
  to the canonical `integrations/sillytavern` source hash sets.
- `fresh-install-tested`: the installed `extension.js` contains the `YCY` tab,
  `import-ycy-recording`, `play-ycy-replay` and the plugin-only
  `/api/plugins/st-iot-bridge` seam. It did not match direct
  `new WebSocket`, `navigator.bluetooth`, `clientId`, `targetId`, bearer,
  apiKey, token, ngrok or localhost-run runtime patterns.
- `fresh-install-tested`: the installed stylesheet CRLF-normalized SHA-256 is
  `A0AE1E6309E009BB534CEBEE8445D9B9975D62B61F356AA38B8B20AB3C4907C7`, matching
  the accepted current six-tab HUD CSS baseline.
- `fresh-install-tested`: the install root had no duplicate
  `integrations/sillytavern` mirror and no `.xiaonian-plugin-install-*`
  transaction directory after commit.
- `fresh-install-tested`: the temporary root was removed in `finally`, and the
  post-run temp inventory found no matching `xiaonian-st-install-*`,
  `xiaonian-st-gddz-*` or `st-iot-*` roots.
- `mock-tested`: `npm run test:installer` passed seven installer tests after
  the manual fresh-install layout proof, including canonical source copy, port
  pinning, CSRF identity probe, idempotent redeploy, non-SillyTavern rejection,
  linked-parent rejection and cleanup-failure preservation.
- `mock-tested`: `git diff --check` returned no errors, and a stale-text search
  found no remaining old gap wording for the current six-tab install layout.
- `blocked`: this still is not a running SillyTavern browser session. Current
  real HUD viewport/theme/zoom/long-text inspection remains unclaimed.

### Hostile Review

- The installation proof uses an empty SillyTavern-shaped directory, so it
  proves installer copy/config/hash behavior for the current six-tab HUD, not
  SillyTavern runtime compatibility under a real browser session.
- The installed source was scanned after copy rather than trusting repository
  source checks. That catches stale or duplicated install selections but cannot
  prove z-index, clipping, keyboard focus or responsive behavior.
- No real physical output was involved; all YCY replay behavior remains virtual
  or source/install evidence.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Current six-tab HUD installs into a fresh SillyTavern-shaped layout with YCY controls present |
| Safety | unchanged | No output path changed and no physical output was run |
| Evidence integrity | improved | Stale five-tab install evidence is now separated from current six-tab install-layout evidence |
| Installation | improved | Empty SillyTavern-shaped install, config mutation, hashes and cleanup were freshly verified |
| Compatibility | improved | Installer still accepts SillyTavern `1.18.0` and keeps canonical server/UI targets |
| UX | unchanged | No browser visual acceptance was performed in this round |
| Performance | unchanged | No runtime performance path changed |
| Maintainability | improved | Hash checks prove installer source selection matches the canonical plugin source |
| Observability | unchanged | No new telemetry or runtime logging was added |
| Security | improved | Installed source scan found no direct transport or secret-shaped runtime patterns |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `a844576`. The next
evidence step for this surface is a real running SillyTavern/browser HUD matrix
with the current six-tab UI at narrow and desktop widths, themes, zoom, long
recording text, disabled backend and YCY playback states. Physical-device
readback still requires separate explicit user authorization.

## 2026-08-08 GDDZ Tavern YCY Replay HUD

Base commit and rollback point: `077526c` (`feat: add GDDZ YCY replay
frontend`). Latest checkpoint risk: first-party YCY/Yokonex recording replay is
visible in the desktop `联动` tab, but SillyTavern users still see only the
legacy strength/shock HUD. If the Tavern HUD stays blind to the first-party YCY
replay seam, users may keep treating `st-iot-bridge` as the old bridge-only
architecture or hand-roll unsafe replay calls from prompts/tools.

### Before Action

- One step: expose a small `YCY` HUD tools panel that reads/imports first-party
  recordings through the plugin proxy, shows preview summary, requires a second
  click before playback, and stops only by backend playback id.
- Ten steps: this panel becomes the Tavern-side bridge between first-party
  `st-iot-bridge` UX history and `ycy-controller-public` feature migration,
  before later role-card/story/game/latency work reaches the Tavern surface.
- Hundred steps: if Tavern gets its own device/runtime logic, the product will
  recreate the old duplicate architecture. The counterfactual is no Tavern YCY
  UI until full hardware support exists, but that hides already mock-tested
  virtual replay and slows first-party feature-equivalence validation.

### UI Skill Invocation

- Skill: `ui-ux-pro-max` read from
  `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`.
- References: `references/quick-reference.md` and `references/pro-rules.md`.
- Queries:
  `SillyTavern companion HUD replay confirmation safety progressive disclosure --domain ux`;
  `animation accessibility z-index loading --domain ux`;
  `composition state accessibility async buttons forms --stack vue`.
- Selected rules: visible success/error feedback, confirmation before dangerous
  replay, disabled loading buttons to prevent duplicate submission, semantic
  `button/select/textarea`, dynamic ARIA state, no arbitrary new z-index layer,
  and reduced-motion-compatible existing HUD rhythm.
- Rejected rules: a new visual design system or a second full replay studio in
  the Tavern HUD. This round preserves the compact existing HUD hierarchy and
  keeps advanced editing in the desktop client.

### Planned Falsification

- The Tavern HUD must route only through `/api/plugins/st-iot-bridge/*`, never
  to XiaoNian backend, control panel, BLE, WebSocket, MQTT or remote tunnel URLs.
- The backend must expose Tavern YCY replay routes through the existing
  `/api/tavern/*` thin-proxy seam without opening generic GDDZ routes to Tavern.
- Playback must require an imported recording id, compatible online YCY device,
  `ycyEnabled`, global safety consent and `previewConfirmed: true`.
- Stop must send the server playback id to the server stop route; if no playback
  is active, the HUD must not invent a stop success.
- Text rendered from devices, recordings and backend errors must be escaped and
  cannot expose token/clientId/targetId material.

### Evidence

- `implemented`: `backend/app.js` now exposes narrow Tavern thin-proxy routes
  for `/api/tavern/gddz/ycy/mappings`,
  `/api/tavern/gddz/ycy/recording/import`,
  `/api/tavern/gddz/ycy/recording/play` and
  `/api/tavern/gddz/ycy/replay/:playbackId/stop`; Tavern status includes
  `ycyEnabled`, `ycySpeedRawMax` and `ycyModeMax` for HUD gating.
- `implemented`: `integrations/sillytavern/ui/extension.js` adds the compact
  `YCY` tools tab, sample first-party recording JSON, import-preview-confirm
  flow, YCY device selection, YCY channel pause/enable, backend playback stop,
  recent recording loading, onboarding step and YCY speed/mode metrics.
- `implemented`: `integrations/sillytavern/ui/style.css` adds scoped HUD styles
  for the YCY editor, preview, device selector and recent-import list; the
  stylesheet hash guard was renamed to the accepted HUD baseline and updated to
  CRLF-normalized SHA-256
  `A0AE1E6309E009BB534CEBEE8445D9B9975D62B61F356AA38B8B20AB3C4907C7`.
- `mock-tested`: `node --test integrations/sillytavern/tests/proxy.test.js`
  passed 25 tests. New coverage proves the HUD imports first-party YCY recording
  JSON through `/api/plugins/st-iot-bridge/*`, requires a first click to arm and
  a second click to play, sends only `{ recordingId, deviceId,
  previewConfirmed: true }`, stops by backend playback id, keeps text escaped
  and does not render token/clientId/targetId/WebSocket/MQTT/remote tunnel
  material.
- `mock-tested`: `npm run test:plugin` passed 25 proxy/HUD tests, including
  fixed loopback upstream, stripped browser auth/CSRF forwarding headers,
  encoded-path rejection, SSE timeout safety, plugin-exit stop behavior,
  current onboarding count, HUD hierarchy and the new YCY replay test.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 22 tests.
  New coverage proves Tavern can import a YCY recording, rejects playback
  without preview confirmation, enables the explicit `ycyEnabled` gate, plays a
  confirmed virtual YCY recording through the Tavern route and stops it by
  playback id back to zero.
- `mock-tested`: `npm run test:backend` passed 136 backend tests, including
  adjacent watchdog, scheduler, YCY/DG-Lab virtual contracts, HTTP main-client
  fixtures, replay player, settings-reduction cancellation and lifecycle
  coverage.
- `mock-tested`: `npm run test:frontend` passed 59 frontend tests and
  `npm run build` passed. This round did not change desktop frontend source,
  but rerunning those checks prevents the shared backend/status additions from
  silently breaking the existing desktop YCY replay seam.
- `mock-tested`: `node --check backend/app.js`,
  `node --check integrations/sillytavern/ui/extension.js`,
  `node --check integrations/sillytavern/tests/proxy.test.js`,
  `node --check backend/tests/routes.test.js` and `git diff --check` returned
  no errors.
- `mock-tested`: an intentionally broad secret scan first flagged expected
  negative controls in tests (`ApiKey: 'must-not-persist'` and
  `Bearer browser-session-marker`). A follow-up non-test changed-file scan
  returned clean across four paths; no first-party token/license material was
  persisted.
- `mock-tested`: an intentionally broad boundary scan first flagged existing
  fail-closed MQTT/provisioning strings and CSS class names. A follow-up
  added-line scan over changed executable/source seams returned clean: no new
  direct BLE, WebSocket, MQTT, remote tunnel, `clientId`, `targetId`, token or
  external device runtime was introduced.
- `blocked`: current six-tab SillyTavern HUD has not been installed into a fresh
  SillyTavern tree in this round and has not been inspected in a real browser
  viewport matrix. Physical YCY/Yokonex hardware output was not authorized and
  remains unclaimed.

### Hostile Review

- The Tavern HUD still calls the plugin path only; it does not learn XiaoNian
  backend origin, control-panel origin, BLE, WebSocket, MQTT, Python runtime,
  remote tunnel, target id, client id or token details.
- The backend routes are narrow YCY replay routes under `/api/tavern/gddz/ycy/*`
  rather than a generic GDDZ execution surface.
- Playback is still server-owned: the HUD imports recording JSON for backend
  preview, then playback references a stored `recordingId`; client-supplied
  arbitrary `actions` remain rejected by existing route/backend tests.
- Stop semantics are playback-id based. If the HUD has no active playback id,
  it throws a local error instead of inventing stop success.
- The remaining weak point is visual evidence, not transport safety: tests cover
  DOM strings and interaction state, but not a current real SillyTavern browser
  session with long recordings, narrow widths, zoom and themes.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | SillyTavern users now have an explicit first-party YCY recording import, preview, confirm-play and stop path |
| Safety | improved | YCY replay keeps preview confirmation, `ycyEnabled`, compatible-device checks, watchdog/backend scheduler routing and playback-id stop semantics |
| Evidence integrity | improved | Backend route, plugin interaction, frontend regression, build, syntax, diff, secret and boundary checks all ran freshly |
| Installation | unchanged | Current six-tab HUD was not fresh-installed in this round |
| Compatibility | improved | The plugin remains a loopback-only thin proxy and reuses the existing Tavern seam |
| UX | improved | Adds a compact YCY tab with visible status, disabled busy states, preview copy and no separate full replay studio |
| Performance | unchanged | No latency instrumentation or heavy runtime was added |
| Maintainability | improved | YCY HUD logic consumes backend-owned recordings/playbacks instead of copying device runtime logic |
| Observability | improved | Tavern status now exposes YCY gating fields and the HUD surfaces preview/playback states |
| Security | improved | Header stripping, fixed upstream, text escaping and non-test secret scan remain clean |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `077526c`. Remaining
GDDZ work for this slice is current six-tab SillyTavern fresh install, real
browser HUD viewport/theme/zoom/long-text matrix, full UI acceptance, production
main-client implementation and separately authorized physical-device readback.
The next device-facing implementation should not import BLE/Web
Bluetooth/Python runtime, copy third-party code, enable remote tunnel behavior or
store local token/license material in repository state.

## 2026-08-08 GDDZ Long-Form Traceability Correction

Base commit and rollback point: `e1ab3e2` (`feat: add ycy replay player`). This
documentation correction is part of the inherited YCY replay UI checkpoint. The
risk found during user review was not a code defect but an execution-memory
defect: the long GDDZ vision could still be interpreted as broad intent instead
of a row-by-row action matrix, and the user's first-party repositories could be
accidentally mixed with third-party prior-art risk.

### Before Action

- One step: add a traceability matrix to the long-term plan that maps each major
  user-stated goal to a GDDZ module, next concrete action and evidence level.
- Ten steps: later checkpoints should update the row they advance, so
  `st-iot-bridge`, `ycy-controller-public`, YCY/DG-Lab virtualization, UI/UX,
  latency, story, voice, screen, sensor, feedback and model work cannot silently
  disappear behind a generic roadmap.
- Hundred steps: if this traceability is not persisted, future work can drift
  into either feature fantasy without evidence or over-conservative third-party
  blocking that ignores the user's rights-holder authorization. The
  counterfactual is to keep the plan short and rely on active-goal memory, but
  repository documentation is the safer long-lived source of truth.

### Evidence

- `implemented`: `docs/plan/2026-08-08-gddz-long-term-action-plan.md` now has a
  user-long-form traceability matrix covering first-party source fusion, device
  virtualization, global pet, role-card, AI NPC, latency, story, learning-loop,
  model packaging, prompt optimization, abuse defense, feedback, config
  import/export, game, waveform, STT/TTS, screen, sensor, UI/UX and verification
  goals.
- `implemented`: `docs/plan/managed-delivery-ledger.md` now keeps that
  traceability matrix as a P0 unfinished governance item and records the
  correction in completed evidence.
- `implemented`: `docs/test/current-verification-matrix.md` now treats the
  traceability matrix as part of the GDDZ long-term plan evidence.
- `implemented`: `docs/research/2026-08-08-gddz-public-device-ecosystem-snapshot.md`
  no longer implies the YCY feature matrix has not started; it states that the
  first matrix/service/virtual/replay/UI slices exist while full parity remains
  unclaimed.
- `blocked`: this correction adds no new runtime, fresh-install or hardware
  evidence. It improves roadmap traceability only.

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `e1ab3e2`. Remaining
GDDZ execution still needs SillyTavern HUD exposure for YCY replay, fuller UI
matrix/fresh-install evidence, production main-client work, DG-Lab pulse and
monitor fixtures, and separately authorized hardware readback before any
physical capability claim.

## 2026-08-08 GDDZ YCY Replay Preview UI

Base commit and rollback point: `e1ab3e2` (`feat: add ycy replay player`). The
worktree was clean before this UI round. Latest checkpoint risk: first-party
YCY/Yokonex recordings can be imported, compiled and replayed through the
backend, but ordinary users still have no visible, guided import-preview-confirm
path. If the UI continues to hide this behind backend routes, future callers may
hand-roll playback buttons, skip preview confirmation, confuse first-party
source fusion with third-party bridge setup, or imply real hardware support
without the required readback evidence.

### Before Action

- One step: add a small YCY recording replay surface under the existing
  `联动` tab. It should accept JSON, submit to the XiaoNian backend import
  route, show a concise preview summary, require a second click before output,
  play only the stored recording id through the backend replay route, and stop
  the current replay.
- Ten steps: this surface becomes the product seam for first-party
  `ycy-controller-public` recording migration, SillyTavern HUD exposure, replay
  history, latency tracing, settings guidance, fresh install verification and
  hardware readback records.
- Hundred steps: if replay import, waveform import, third-party bridge setup
  and device transport setup collapse into one screen, the UI will inherit an
  unsafe mental model. The counterfactual is a generic multi-brand replay
  studio, but that would prematurely expose DG-Lab pulse playback before its
  scheduler semantics and UI copy are separately accepted.

### UI Skill Invocation

- Skill: `ui-ux-pro-max` read from
  `/Users/apple/.codex/skills/ui-ux-pro-max/SKILL.md`.
- References: `references/pro-rules.md` and `references/quick-reference.md`
  were read for accessibility, touch/interaction, performance, layout,
  progressive disclosure, feedback and navigation checks.
- Queries:
  `desktop companion control safety replay preview vue glass --design-system -p "XiaoNian GDDZ" --variance 5 --motion 3 --density 7`;
  `forms feedback progressive disclosure preview confirmation --domain ux`;
  `composition state vue accessibility async buttons --stack vue`.
- Selected rules: visible labels, explicit loading/success/error feedback,
  progressive disclosure, no horizontal scroll, visible focus states, keyboard
  reachable controls, text labels beside icons, reduced-motion compatibility
  and ARIA state synced to Vue state.
- Rejected rules: wholesale switch to generated `Modern Dark`, `Inter`, or
  marketplace/search-first recommendations. This round preserves XiaoNian's
  current liquid-glass product language and safety hierarchy.

### Planned Falsification

- Invalid JSON, unsupported fields, secret-shaped values, remote-tunnel text
  and oversized recordings must be rejected by the backend and surfaced as
  visible UI errors, not converted into optimistic previews.
- Playback must be impossible until an imported recording exists, a compatible
  YCY/Yokonex virtual device is selected, global control and `ycyEnabled` are
  enabled, safety consent is current, watchdog state is safe and the user has
  clicked once to preview.
- The frontend must call only relative XiaoNian `/api/gddz/ycy/*` routes; it
  must not learn BLE, WebSocket, MQTT, Python, target ids, client ids, tokens or
  first-party license material.
- Stopping playback must call the backend stop route by backend playback id and
  clear local UI state without claiming physical-device readback.
- The new subview must keep emergency stop and current control state outside
  this subview's responsibility; it cannot hide or demote global safety.

### Evidence

- `implemented`: added frontend YCY replay helpers in
  `frontend/src/ycyReplay.mjs`, relative `/api/gddz/ycy/*` client methods in
  `frontend/src/api/client.mjs`, runtime state/actions for importing,
  permission-checking, confirmed playback and stop, plus the
  `YcyReplayStudio` subview under the existing `联动` tab.
- `implemented`: added `frontend/src/styles/ycy-replay.css`, imported it from
  `frontend/src/styles.css`, and ignored local `output/` Playwright artifacts
  so focused screenshot evidence stays out of commits.
- `mock-tested`: `npm run test:frontend` passed 59 frontend tests. New coverage
  proves YCY replay API methods stay on relative XiaoNian backend routes,
  malformed local JSON previews fail before submission, runtime playback sends
  only `recordingId`, `deviceId` and `previewConfirmed: true`, disabled
  `ycyEnabled` blocks playback before an API call, and layout contracts keep
  import, preview, confirm, stop and transport-boundary copy visible.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 21 backend
  route tests, including the existing GDDZ YCY recording replay route,
  preview-confirmation gate, scheduler path and settings-reduction cancellation
  coverage.
- `mock-tested`: `npm run build` passed after the CSS adjustment; production
  artifacts were served through `node backend/index.js` on
  `http://127.0.0.1:5291` for the visual pass.
- `mock-tested`: Playwright Chromium opened the production-served app at
  375x812 and 1024x768 in both light and dark themes, navigated
  `小念 -> 联动 -> YCY 录制回放`, captured screenshots in
  `output/playwright/gddz-ycy-replay-*.png`, and measured no horizontal
  overflow plus positive, non-clipped critical title/button/select/metric
  dimensions. The first visual run caught a title `scrollHeight > clientHeight`
  issue; increasing the YCY replay title line-height fixed it and the rerun had
  no bad entries.
- `mock-tested`: `node --check frontend/src/runtime.mjs`,
  `node --check frontend/src/ycyReplay.mjs` and `git diff --check` returned no
  errors.
- `mock-tested`: secret-shaped regex scan returned no matches. Boundary scan
  found only expected documentation, tests, existing bridge/provisioning copy
  and the YCY subview statement that BLE/device discovery remain in the main
  client; no new token value, BLE runtime, WebSocket/MQTT runtime, Python
  runtime, `clientId`, `targetId`, remote tunnel or third-party source copy was
  added.
- `blocked`: this is still a frontend and virtual/backend workflow. It is not a
  fresh install, SillyTavern HUD exposure, complete 320/375/768/1024/1440/1920
  visual matrix, zoom matrix, long-text matrix, Electron matrix or physical
  YCY/Yokonex hardware readback.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Users now have a visible YCY recording import, preview, confirm-play and stop path |
| Safety | improved | Frontend permission explanations mirror backend `ycyEnabled`, device capability, watchdog and consent gates |
| Evidence integrity | improved | API/runtime/layout/helper tests plus production-served focused browser measurements cover the new seam |
| Installation | unchanged | No installer or package acceptance changed |
| Compatibility | improved | UI consumes existing backend routes without adding transport/runtime code |
| UX | improved | The subview uses visible labels, status copy, two-step confirmation and focused light/dark responsive evidence |
| Performance | unchanged | No latency instrumentation or heavy runtime was added |
| Maintainability | improved | Parsing/presentation helpers are isolated from the component and route client |
| Observability | unchanged | Backend replay audit already existed; frontend adds no new telemetry |
| Security | improved | Relative API routes and boundary tests prevent transport, token and action-envelope drift |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `e1ab3e2`. The
temporary backend used for browser inspection released port `5291` and left no
matching process, but its Ctrl-C shutdown printed `XiaoNian backend shutdown
completed with failures`; no active output was involved, and this shutdown
report anomaly should be investigated in a later lifecycle-focused round. Full
viewport/zoom/long-text/Electron visual acceptance, SillyTavern HUD exposure,
fresh install and physical-device readback remain `blocked`.

## 2026-08-08 GDDZ YCY Replay Player

Base commit and rollback point: `f51df31` (`feat: add cross-brand replay
compiler`). Latest checkpoint risk: the compiler can produce first-party
YCY/Yokonex `ycy.speed` and `ycy.mode` replay actions, but no backend component
owns confirmed playback, cancellation, timer cleanup or route exposure. If UI
or SillyTavern later schedule plan actions directly, they could duplicate
timers, bypass preview confirmation, fail to cancel future actions after an
emergency stop, or treat DG-Lab pulse previews as already playable.

### Before Action

- One step: add a small replay player that compiles or accepts server-produced
  first-party YCY recordings, requires explicit preview confirmation, schedules
  only `ycy.speed` and `ycy.mode` through `outputScheduler`, and records
  playback metadata without accepting raw device identifiers from imported
  recordings.
- Ten steps: this player should become the backend seam for UI import preview,
  SillyTavern HUD exposure, cancellation, audit, latency tracing, future
  scheduler playback, monitor-stream readback and fresh-install workflows.
- Hundred steps: if playback logic spreads into views, plugins and AI tools, the
  product inherits drift and fail-open risks. The counterfactual is a generic
  multi-brand timeline player, but implementing DG-Lab pulse playback now would
  expand the scheduler surface before `dglab.pulse` safety semantics are
  separately tested.

### Planned Falsification

- Playback without `previewConfirmed: true` must fail before watchdog heartbeat
  or device writes.
- YCY replay playback must still fail closed while `ycyEnabled` is false.
- Confirmed YCY playback must route all nonzero actions through
  `outputScheduler`, preserve watchdog-before-write, and end with virtual YCY
  speed/mode zero after automatic stops or explicit replay stop.
- Unsupported DG-Lab plans, arbitrary plan actions, raw `clientId`/`targetId`,
  remote tunnel text, executable text and action explosions must not become
  playable input.
- Emergency stop, settings reduction and replay stop must prevent pending
  replay timers from starting later actions.

### Evidence

- `implemented`: added `backend/services/replayPlayer.js` and wired
  `ReplayPlayer` into `backend/runtime.js` with emergency-stop and shutdown
  timer cancellation.
- `implemented`: added native backend routes
  `/api/gddz/ycy/recording/play` and
  `/api/gddz/ycy/replay/:playbackId/stop`; `YcyFeatureMapper` can now resolve
  stored recordings by `recordingId`.
- `implemented`: GDDZ safety reductions now include `ycyEnabled`,
  `dglabEnabled`, `ycySpeedRawMax`, `ycyModeMax` and `dglabIntensityMax`, and
  settings reductions cancel pending replay timers before stop-all.
- `mock-tested`: `node --test backend/tests/features.test.js` passed 16 tests.
  New coverage proves missing preview confirmation, disabled YCY output and
  unsupported playback envelope fields fail before watchdog heartbeat or device
  writes; confirmed playback routes through watchdog and `outputScheduler`;
  virtual YCY speed/mode return to zero; emergency stop cancels pending replay
  actions before they can restart output; stopping while a later YCY write is
  in flight compensates the late completion back to zero.
- `mock-tested`: `node --test backend/tests/routes.test.js` passed 21 tests.
  New HTTP coverage imports a first-party YCY recording, rejects route playback
  without preview confirmation, plays by `recordingId` after confirmation,
  rejects client-supplied `actions`, and proves disabling `ycyEnabled` during
  playback stops active output and prevents future scheduled channel starts.
- `mock-tested`: `npm run test:backend` passed 135 backend tests, including
  adjacent watchdog, scheduler, DG-Lab, HTTP adapter, route, voice, persona,
  game and waveform coverage.
- `mock-tested`: `node --check backend/services/replayPlayer.js`,
  `node --check backend/app.js`, `node --check backend/runtime.js` and
  `git diff --check` returned no errors. The secret-shaped regex scan over the
  worktree returned no matches; the changed-code boundary scan found existing
  HTTP test helpers, rejection regexes and adversarial `clientId`/`actions`
  sentinels, not new BLE, WebSocket, MQTT, Python, token or external playback
  identifier material.
- `blocked`: this is still virtual YCY/Yokonex playback only. DG-Lab
  `dglab.pulse` playback, frontend import preview, SillyTavern HUD exposure,
  fresh install and physical-device readback remain unclaimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | First-party YCY recordings can now be confirmed and played through the backend |
| Safety | improved | Preview, `ycyEnabled`, watchdog, auto-stop, emergency cancellation and settings reductions are enforced |
| Evidence integrity | improved | Service and HTTP tests prove no-preview, disabled, hostile-envelope and pending-timer cases |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Playback consumes the same YCY capability contract and scheduler path as other virtual outputs |
| UX | unchanged | No UI changed; frontend preview remains `blocked` |
| Performance | unchanged | Timed playback is not yet latency-instrumented |
| Maintainability | improved | Playback ownership is centralized in `ReplayPlayer` instead of views or plugins |
| Observability | improved | Audit records playback start, stop, failure and cancel-all events |
| Security | improved | Client-supplied arbitrary actions and playback IDs are rejected |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `f51df31`. DG-Lab
`dglab.pulse` replay playback, UI import preview, SillyTavern HUD exposure,
fresh install and physical-device readback remain `blocked` until their own
rounds.

## 2026-08-08 GDDZ Cross-Brand Replay Compiler

Base commit and rollback point: `182b8a5` (`test: verify DG-Lab production HTTP
fixture`). The worktree was clean before this code round. Latest checkpoint
risk: first-party YCY/Yokonex recordings are stored as `replay-plan-only`, and
DG-Lab `.pulse` imports become preview waveforms, but there is no shared
compiler that turns either source into auditable, scheduler-compatible atomic
action plans. If this gap remains, later UI or gameplay work could either
duplicate brand-specific replay logic or accidentally send DG-Lab pulse frames
through the live scheduler without preview, consent and duration controls.

### Before Action

- One step: add a pure replay compiler service that accepts YCY recording
  events and DG-Lab pulse frames/waveforms, normalizes them into sorted
  `plan-only` atomic actions, and never calls `outputScheduler`.
- Ten steps: the compiler must feed UI import previews, SillyTavern HUD
  exposure, cross-brand pattern conversion, latency instrumentation, scheduler
  playback, monitor-stream readback and failure fixtures without copying BLE,
  WebSocket, MQTT or Python runtime.
- Hundred steps: if one compiler grows brand-specific branches forever, the
  counterfactual is a declarative replay intermediate representation with
  brand adapters generated from capability contracts.

### Planned Falsification

- YCY recordings must compile speed and mode events by channel, clamp through
  the existing YCY normalizers, sort by time and split simultaneous events into
  deterministic actions.
- Replay plans must infer a total duration that covers every action end time,
  including the final nonzero action duration, so previews and later schedulers
  cannot end early.
- DG-Lab frames must compile into `dglab.pulse` preview actions with frequency
  10-240, intensity 0-100, bounded duration and explicit
  `requiresUserPreview`.
- Hostile inputs with secret-shaped values, remote tunnels, executable script
  text, too many actions, invalid times, invalid channels, unsupported brands or
  raw device/client identifiers must fail before persistence or device writes.
- No compiled replay may call `outputScheduler`, `updateActive`, BLE,
  WebSocket, MQTT, Python or third-party copied code in this slice.

### Evidence

- `implemented`: added `backend/services/replayCompiler.js` and wired
  `ReplayCompiler` into `backend/runtime.js`.
- `implemented`: `YcyFeatureMapper.importRecording` now attaches a compiled
  first-party YCY/Yokonex replay plan while keeping the saved recording as
  `replay-plan-only`.
- `mock-tested`: `node --test backend/tests/features.test.js` passed 12 tests.
  New coverage proves YCY recordings compile into deterministic `ycy.speed` and
  `ycy.mode` plan-only actions, DG-Lab pulse frames compile into `dglab.pulse`
  append plus `dglab.clear` stop preview actions, both plans require user
  preview and neither path writes a device command.
- `mock-tested`: hostile replay inputs with raw `clientId`, remote tunnel text,
  executable script text, invalid DG-Lab frequency and action explosions over
  the 1024-action limit fail before persistence or device writes.
- `mock-tested`: YCY plan duration now covers every compiled action's end time
  and remains at least 500ms.
- `mock-tested`: `npm run test:backend` passed 129 backend tests, including
  adjacent YCY mapping, DG-Lab contract, HTTP fixture, scheduler, watchdog,
  route, voice, persona, game and waveform coverage.
- `mock-tested`: `node --check backend/services/replayCompiler.js` and
  `git diff --check` returned no errors; the secret-shaped regex scan over the
  worktree returned no matches. The changed-code boundary scan found only
  rejection regexes and adversarial test sentinels (`clientId`, `local-token`),
  not real BLE, WebSocket, MQTT, Python, token or target identifier material.
- `blocked`: this is not a replay player. UI import preview, SillyTavern HUD
  exposure, scheduler playback, monitor-stream readback, fresh install and
  physical-device readback remain unclaimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | First-party YCY recordings and DG-Lab pulse frames now share a replay-plan IR |
| Safety | improved | Compiled plans are preview-only and cannot call the scheduler in this slice |
| Evidence integrity | improved | Tests prove hostile inputs fail and `client.commands` remains empty |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | YCY and DG-Lab replay sources now map to one plan shape without moving transports |
| UX | unchanged | No UI changed |
| Performance | unchanged | No runtime playback or latency behavior changed |
| Maintainability | improved | Replay normalization is centralized instead of duplicating brand logic in future UI |
| Observability | improved | Plans expose action count, source, dispatch and safety metadata |
| Security | improved | Secret-shaped values, raw identifiers, remote tunnels and executable text are rejected |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `182b8a5`. The next
safe step is a UI import-preview surface or a replay player that consumes this
IR through `outputScheduler` only after preview confirmation, plus DG-Lab
monitor-stream/failure fixtures. Real hardware remains `blocked`.

## 2026-08-08 GDDZ DG-Lab Production HTTP Fixture

Base commit and rollback point: `cc6b7e3` (`feat: route DG-Lab intensity
through scheduler`). The worktree was clean before this code round. Latest
checkpoint risk: DG-Lab `dglab.intensity` now works through the shared
scheduler in the in-memory fixture, but the production `HttpControlPanelClient`
seam has no DG-Lab coverage. Without an isolated HTTP main-client fixture, the
tested shape could drift from the independent main-client contract or silently
depend on in-memory-only behavior.

### Before Action

- One step: extend the existing isolated HTTP main-client fixture with a
  DG-Lab/Coyote virtual device and prove `dglab.intensity` schedules through
  `HttpControlPanelClient`.
- Ten steps: this fixture should later support DG-Lab monitor-stream readback,
  V4 client/slot routing, replay compiler pulse frames, stop-all failure,
  stale cache/reconnect, UI controls and SillyTavern HUD exposure.
- Hundred steps: if per-brand HTTP fixtures keep duplicating logic, the
  counterfactual is a shared main-client conformance fixture generated from
  capability contracts and run by both XiaoNian and the independent main
  client.

### Planned Falsification

- The fixture must use `HttpControlPanelClient`, not the in-memory adapter.
- DG-Lab output must remain default-disabled until `dglabEnabled` is saved.
- Enabled `dglab.intensity` must heartbeat before the first nonzero write,
  clamp to `dglabIntensityMax`, auto-stop the same channel through HTTP and
  end with explicit all-zero readback.
- Invalid DG-Lab channel/value and unsupported `dglab.pulse` must fail before
  any HTTP capability write.
- `stop-all` and final readback must include strength, shock, YCY and DG-Lab
  state; no BLE, WebSocket relay, Python runtime, token, targetId/clientId or
  third-party source copy should enter this repository.

### Evidence

- `implemented`: extended `backend/tests/isolatedHttpAcceptance.test.js` with a
  DG-Lab/Coyote virtual device exposed through the isolated HTTP main-client
  fixture and `HttpControlPanelClient`.
- `mock-tested`: the disabled-DG-Lab case rejects `dglab.intensity` with
  `DGLAB_DISABLED` and rejects unsupported `dglab.pulse` before any HTTP
  capability write; all strength, shock, YCY and DG-Lab state remains zero,
  DG-Lab pulse frames remain empty and no target identifier is present.
- `mock-tested`: enabled `dglab.intensity` heartbeats before the first nonzero
  HTTP write, clamps `120` to `dglabIntensityMax=80`, writes and auto-stops
  channel A, writes and auto-stops channel B, then performs an explicit
  `stop-all` and final all-zero readback with empty pulse frames and no target
  identifier.
- `mock-tested`: `npm run test:backend` passed 127 backend tests, including the
  new isolated HTTP DG-Lab seam tests plus adjacent watchdog, scheduler, route,
  YCY, voice, persona, game and waveform coverage.
- `mock-tested`: `git diff --check` returned no whitespace errors; the
  secret-shaped regex scan over the worktree returned no matches; the transport
  scan found only existing HTTP fetch clients and the public
  `dglab-kit-python` research URL, while the changed diff contained no new BLE,
  WebSocket, MQTT or Python runtime and only the `targetIdPresent` boolean
  safety assertion plus the fixed test `clientId: 'xiaonian-client'` string.
- `blocked`: monitor-stream DG-Lab readback, V4 client/slot routing, replay
  compiler pulse frames, UI/HUD exposure, fresh install and physical-device
  readback remain unclaimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | DG-Lab `dglab.intensity` now has an HTTP main-client conformance fixture |
| Safety | improved | Disabled DG-Lab fails before heartbeat/write; enabled output is clamped, auto-stopped and final-zero checked |
| Evidence integrity | improved | Production-adapter shape is tested instead of relying on the in-memory fixture only |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | YCY and DG-Lab now share the isolated HTTP seam pattern |
| UX | unchanged | No UI changed |
| Performance | unchanged | No latency behavior changed |
| Maintainability | improved | Fixture now centralizes stop-all/readback checks across strength, shock, YCY and DG-Lab |
| Observability | improved | HTTP fixture events prove heartbeat-before-command and channel stop behavior |
| Security | improved | No BLE, WebSocket, MQTT, Python runtime, token, targetId/clientId secret or third-party source copy was added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `cc6b7e3`. The next
safe step is either a cross-brand replay compiler for first-party YCY recordings
and DG-Lab pulse frames, DG-Lab monitor-stream/failure fixtures, or a UI import
preview after invoking the UI gate. Real DG-Lab hardware remains `blocked`.

## 2026-08-08 GDDZ DG-Lab Scheduler Mapper

Base commit and rollback point: `5b5fa63` (`feat: add DG-Lab virtual device
contract`). The worktree was clean before this code round. Latest checkpoint
risk: DG-Lab now has a virtual contract and in-memory fixture, but
`outputScheduler` still rejects `dglab.*`. Leaving all DG-Lab output blocked
preserves safety but prevents cross-brand parity; naively enabling all
`dglab.*` would let pulse frames or pairing status bypass the replay compiler
and future main-client readback seam.

### Before Action

- One step: add only `dglab.intensity` to the shared scheduler behind explicit
  local settings, using the existing watchdog, duration, cooldown,
  serialization, auto-stop and audit path.
- Ten steps: the same mapper must later feed DG-Lab UI controls, cross-brand
  replay compiler, game visual adapters, SillyTavern HUD actions, V4
  client/slot selection and production HTTP fixture tests without granting
  direct scheduler access to waveform or pairing status.
- Hundred steps: if YCY and DG-Lab mappers diverge, the counterfactual is a
  shared e-stim output strategy interface that normalizes brand-specific ranges
  while keeping identical permission, readback, auto-stop and failure semantics.

### Planned Falsification

- Default settings must reject `dglab.intensity` before heartbeat or command.
- Explicit enablement must heartbeat before the first nonzero write, clamp to
  `dglabIntensityMax`, key cooldowns by channel, and auto-stop the same
  channel to zero.
- Invalid channel, boolean/non-finite value, out-of-range value, non-positive
  output, unsupported `dglab.pulse` and unsupported `dglab.websocketPairing`
  must fail before a device command.
- Shutdown, emergency stop and stop-all must still zero DG-Lab virtual output.
- No BLE, Web Bluetooth, WebSocket relay, Python runtime, token, targetId,
  clientId or third-party implementation code should enter this repository.

### Evidence

- `implemented`: added `dglabEnabled` and `dglabIntensityMax` to
  `backend/services/settingsService.js`, defaulting DG-Lab output to disabled.
- `implemented`: extended `backend/services/outputScheduler.js` with
  `dglab.intensity` normalization, explicit permission checks, channel-keyed
  scheduling, clamp-to-local-limit behavior, stop input and a guard that keeps
  DG-Lab waveform `updateActive` blocked until a replay compiler exists.
- `mock-tested`: `node --test backend/tests/deviceCapabilityContracts.test.js`
  passed 17 tests. New scheduler coverage proves default-disabled
  `dglab.intensity` fails before command, enabled output heartbeats before the
  first nonzero write, clamps to `dglabIntensityMax`, writes only the target
  channel, auto-stops that channel to zero, keeps A/B cooldowns independent,
  rejects invalid channel/boolean/non-positive values, rejects `dglab.pulse`
  and `updateActive` without command writes, and shutdown stops all virtual
  DG-Lab output.
- `mock-tested`: `npm run test:backend` passed 125 backend tests, including
  adjacent YCY scheduler/HTTP fixture, watchdog safety, routes, persona, games,
  voice and waveform services.
- `blocked`: no DG-Lab production HTTP seam, replay compiler, UI, fresh
  install or physical-device readback is claimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | DG-Lab virtual intensity can now use the shared scheduler path |
| Safety | improved | DG-Lab remains default-disabled and uses watchdog, duration, cooldown and auto-stop |
| Evidence integrity | improved | Tests prove pulse/replay remains blocked instead of silently enabled |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | DG-Lab and YCY now share scheduler semantics for their first safe output slice |
| UX | unchanged | No UI changed |
| Performance | unchanged | No latency behavior changed |
| Maintainability | improved | Brand-specific output normalization remains centralized in scheduler helpers |
| Observability | improved | DG-Lab scheduler actions reuse existing audit output records |
| Security | improved | No transport runtime, pairing identifiers, token or third-party source was added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `5b5fa63`. The next
safe step is a production HTTP fixture for DG-Lab `dglab.intensity`, followed by
cross-brand replay compilation for YCY recordings and DG-Lab pulse frames. Real
DG-Lab hardware remains `blocked`.

## 2026-08-08 GDDZ DG-Lab Virtual Device Contract

Base commit and rollback point: `7c9a483` (`docs: refresh GDDZ source
discovery`). The worktree was clean before this code round. Latest checkpoint
risk: the refreshed source inventory identifies current DG-Lab official toolkit
and relay repositories, but XiaoNian still has no DG-Lab virtual-device
contract. Without a local mock contract, future UI, AI tools or game adapters
could either silently special-case DG-Lab, copy low-level BLE/WebSocket runtime
into this repository, or claim cross-brand support from untested protocol
notes.

### Before Action

- One step: add a pure DG-Lab/Coyote virtual capability contract and in-memory
  fixture using only protocol facts from public official docs: A/B channels,
  intensity range 0-200, waveform frequency range 10-240, waveform intensity
  range 0-100, V3/V4 socket pairing status and all-zero initial output.
- Ten steps: the contract must later feed the shared device abstraction, UI
  import preview, waveform compiler, game visual adapters, Buttplug/T-Code
  bridge ideas, main-client driver conformance and cross-brand stop-all without
  turning this repository into a BLE/WebSocket driver.
- Hundred steps: if direct `dglab.*` capability names become too brand-specific,
  the counterfactual experiment is a generic e-stim output contract with DG-Lab
  and YCY/Yokonex adapters behind the same scheduler, permission and readback
  semantics.

### Planned Falsification

- DG-Lab virtual devices must start with A/B output at zero and reject any
  nonzero initial output state.
- Invalid channel, intensity, delta, waveform frequency, waveform intensity,
  waveform frame shape, protocol version and read-only battery writes must fail
  closed without mutating device state or recording a successful command.
- `stopAll`, channel stop and clear operations must bring strengths and pulse
  state to zero/inactive.
- `outputScheduler` must still reject `dglab.*` in this slice; scheduler
  enablement requires a later explicit permission and mapping round.
- No BLE, Web Bluetooth, WebSocket relay, Python runtime, GPL source copy,
  token, targetId/clientId value or raw third-party implementation should enter
  this repository.

### Evidence

- `implemented`: extended `backend/services/deviceCapabilityContracts.js` with
  a DG-Lab/Coyote virtual capability contract, official public-reference source
  metadata, A/B channels, intensity range 0-200, waveform frequency range
  10-240, waveform intensity range 0-100, V3/V4 protocol status, all-zero
  initial data and normalization helpers.
- `implemented`: extended `backend/services/inMemoryControlPanelClient.js` so
  virtual DG-Lab devices can simulate `dglab.intensity`, `dglab.pulse`,
  `dglab.clear`, `dglab.stopAll` and `dglab.websocketPairing` without BLE,
  WebSocket, Web Bluetooth, Python runtime or third-party source copies.
- `mock-tested`: `node --test backend/tests/deviceCapabilityContracts.test.js`
  passed 15 tests. New DG-Lab coverage proves source metadata stays
  protocol-facts-only, initial nonzero strength and active pulse state are
  rejected, virtual intensity/pulse/pairing updates stay in the simulator,
  target/client identifiers are not persisted, invalid channel/range/frame/
  duration/protocol version/client-count/protocol/battery writes fail closed
  without commands, stop-all returns A/B strength and pulse state to
  zero/inactive, and `outputScheduler` still rejects `dglab.*` until a
  dedicated mapper exists. A hostile test caught an initial temp-intensity
  bug where strength was mutated before invalid duration was rejected; the
  implementation now validates duration before writing state.
- `mock-tested`: `npm run test:backend` passed 123 backend tests, including
  adjacent YCY virtual/scheduler/HTTP fixture paths, watchdog safety, routes,
  persona, games, voice and waveform services.
- `blocked`: no production main-client DG-Lab driver, no scheduler mapper, no
  UI, no fresh install and no physical-device readback are claimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | DG-Lab now has a virtual capability contract and in-memory fixture |
| Safety | improved | Initial nonzero output is rejected and stop-all zeros all virtual DG-Lab output state |
| Evidence integrity | improved | Tests prove scheduler support remains blocked instead of implied |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Contract records V3/V4, A/B channels and official current toolkit references |
| UX | unchanged | No UI changed |
| Performance | unchanged | No runtime latency behavior changed |
| Maintainability | improved | Cross-brand virtual-device work now shares the contract and in-memory fixture layer |
| Observability | unchanged | No runtime observability changed beyond fixture state |
| Security | improved | Pairing identifiers are reduced to presence flags; no transport URLs, tokens or third-party source copies were added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `7c9a483`. The next
safe step is a DG-Lab scheduler mapper with explicit settings, watchdog,
duration, cooldown, auto-stop and final-zero evidence, or a cross-brand replay
compiler that emits only scheduler-gated atomic actions. Real DG-Lab hardware,
official WebSocket relay integration and BLE driver work remain `blocked`.

## 2026-08-08 GDDZ Public Repository Discovery Refresh

Base commit and rollback point: `2be7650` (`feat: map YCY first-party service
features`). The worktree was clean before this documentation round. Latest
checkpoint risk: GDDZ now has first-party YCY service mappings, but the public
ecosystem snapshot could go stale and keep pointing future DG-Lab work at older
or incomplete repositories, especially after the DG-Lab organization added new
toolkit and relay repositories.

### Before Action

- One step: refresh the public GitHub discovery snapshot for DG-Lab,
  YCY/Yokonex, cross-brand adapters and the user-supplied repositories, while
  preserving first-party versus third-party ownership boundaries.
- Ten steps: this snapshot must guide DG-Lab virtual-device parity, YCY replay
  compilation, UI import preview, game adapters, MCP/tool boundaries and future
  main-client driver work without accidentally copying GPL code or treating
  private/404 repositories as nonexistent.
- Hundred steps: if GitHub search becomes the only discovery mechanism, the
  counterfactual is a periodically repeated source registry with query
  provenance, user-authenticated private-source review, license scanner output
  and implementation-specific read notes before any code borrowing.

### Planned Falsification

- Do not claim that the search is exhaustive; public GitHub search can miss
  private, deleted, rate-limited, renamed and low-ranked repositories.
- Do not treat `MrLing1202/st-iot-bridge` as third-party merely because the
  unauthenticated GitHub API returns 404; user context marks it as first-party.
- Do not automatically extend first-party authorization from
  `MrLing1202/st-iot-bridge` and `MrLing1202/ycy-controller-public` to other
  same-account or adjacent repositories without an explicit user statement.
- Distinguish official/current DG-Lab toolkit repositories from archived older
  examples before choosing implementation references.
- Record license and maintenance signals as source-selection evidence, not as
  permission to copy code.

### Evidence

- `implemented`: refreshed
  `docs/research/2026-08-08-gddz-public-device-ecosystem-snapshot.md` with a
  GitHub API/web search refresh covering `dungeonlab-open`, `YCY-YOKONEX`,
  DG-Lab WebSocket/BLE/Coyote, YCY/Yokonex controller queries,
  Buttplug/Intiface, and the user-supplied reference repositories.
- `implemented`: recorded that `MrLing1202/st-iot-bridge` and
  `MrLing1202/ycy-controller-public` are first-party/user-authored or
  user-authorized sources for this GDDZ task, while
  `MrLing1202/astrbot_plugin_YCY_YoKonex` and other same-account candidates
  remain unconfirmed until the user separately authorizes them.
- `implemented`: recorded the 2026-08-08 discovery that
  `dungeonlab-open/dglab-kit`, `dungeonlab-open/dglab-kit-python` and
  `dungeonlab-open/dglab-websocket-server` are current public official DG-Lab
  toolkit/relay candidates, while `dglab-websocket-simple` is archived.
- `blocked`: no private repository contents were read; no third-party source
  code was copied; no DG-Lab implementation behavior was changed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged | Documentation-only discovery refresh |
| Safety | improved | Future DG-Lab/YCY work now starts from explicit source and license boundaries |
| Evidence integrity | improved | Search limitations and 404/private ambiguity are recorded instead of treated as absence |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Current DG-Lab official toolkit candidates are identified before virtual-device work |
| UX | unchanged | No UI changed |
| Performance | unchanged | No runtime behavior changed |
| Maintainability | improved | Source registry reduces drift and duplicate prior-art searches |
| Observability | unchanged | No runtime observability changed |
| Security | improved | Same-account authorization does not auto-propagate; token/license material remains non-persistent |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `2be7650`. Next
implementation work must either read the selected DG-Lab official toolkit and
write a DG-Lab virtual-device contract, or continue first-party YCY replay/UI
integration. User-authenticated private repositories remain `blocked` until the
user opens them in an authenticated context.

## 2026-08-08 GDDZ YCY Service-Level Mapper

Base commit and rollback point: `b39166c` (`test: verify YCY production HTTP
fixture`). The worktree was clean before this code round. Latest checkpoint
risk: YCY/Yokonex speed and mode now have virtual and HTTP seam evidence, but
the first-party `ycy-controller-public` feature clusters still live mostly in
documents. Without a service-level mapper, personality, pattern, recording,
feedback, voice-climax and audio-reactive behavior could later be copied into
random services or accidentally bypass the shared output scheduler.

### Before Action

- One step: add a pure XiaoNian mapper service plus local API routes that turn
  first-party YCY/Yokonex personality, pattern, recording/replay, feedback,
  voice-climax and audio-reactive inputs into existing XiaoNian persona,
  waveform, feedback and sensor-plan structures.
- Ten steps: the mapper must later feed UI import previews, role cards,
  gameplay presets, SillyTavern HUD actions, YCY scheduler output, monitor
  streams and DG-Lab sibling abstractions without importing BLE/Web Bluetooth,
  Python runtime, `.pyc`, remote tunnels or credentials.
- Hundred steps: if this mapper becomes a brand-specific dumping ground, the
  counterfactual experiment is a generic device-family feature mapper interface
  with YCY and DG-Lab implementations behind identical safety contracts.

### Planned Falsification

- Secret-like fields, token-shaped values, API keys and remote tunnel settings
  must be rejected and never written to the store, audit log, fixtures or route
  responses.
- Oversized arrays, oversized strings, over-wide objects and overly deep input
  must fail before persistence, so first-party import cannot become a local
  resource-exhaustion path.
- Pattern `script` support must accept only declarative steps; executable
  string scripts or unknown fields fail closed.
- Voice-climax and audio-reactive mapping must not call `outputScheduler`,
  `invokeCapability`, BLE, Web Bluetooth, MQTT or a remote tunnel.
- Generated pattern/recording waveforms must remain preview/import artifacts;
  playback still requires the existing waveform preview confirmation and shared
  scheduler.
- Routes must not let callers forge source, device ownership or hardware
  evidence.

### Evidence

- `implemented`: added `backend/services/ycyFeatureMapper.js` and wired it into
  `backend/runtime.js` as `runtime.ycyFeatures`.
- `implemented`: added local-only `/api/gddz/ycy/*` routes for mapping
  first-party personality, pattern, recording/replay, feedback, voice-climax,
  audio-reactive inputs and reading the current mapping state.
- `mock-tested`: `node --test backend/tests/features.test.js backend/tests/routes.test.js`
  passed 29 tests. New coverage proves YCY personality import updates the
  XiaoNian persona, pattern and recording imports create preview-required
  waveforms/replay plans, feedback flows into local preference state, voice
  climax produces a stop-all plan, audio-reactive produces a scheduler-required
  suggestion and none of these mapper calls writes a device command.
- `mock-tested`: adversarial mapper and HTTP route tests reject secret fields,
  token-shaped values, remote tunnel strings, executable script text and
  invalid channels without persisting the rejected value; oversized arrays,
  oversized strings and over-wide objects are rejected before deep scanning can
  skip hidden tail entries or consume unbounded local resources.
- `mock-tested`: `npm run test:backend` passed 118 backend tests, including
  adjacent chat, persona, waveform, game, watchdog, YCY virtual contract and
  production HTTP fixture paths.
- `blocked`: UI import preview, SillyTavern HUD exposure, YCY replay compiler,
  DG-Lab sibling mapper, fresh install and physical-device readback remain
  unclaimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | First-party YCY personality, pattern, recording, feedback, voice and audio features now have executable XiaoNian service mappings |
| Safety | improved | Mapper outputs are plan/import/sensor artifacts and never bypass `outputScheduler` |
| Evidence integrity | improved | Tests prove no device command is written and hardware evidence remains separate |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Mapping uses existing persona, waveform, store and local API surfaces |
| UX | unchanged | No UI changed; API routes are backend-only for now |
| Performance | unchanged | No latency instrumentation changed |
| Maintainability | improved | Brand-specific first-party translation is centralized instead of scattered across services |
| Observability | improved | Mapper writes bounded audit entries and listing state |
| Security | improved | Secret, token, remote tunnel and executable script inputs fail closed |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `b39166c`. The next
safe step is either a UI import-preview surface for these mappings, a YCY replay
compiler that still emits only scheduler-gated atomic actions, or a DG-Lab
feature mapper for sibling abstraction comparison. Fresh install, SillyTavern
HUD exposure and real hardware remain `blocked`.

## 2026-08-08 GDDZ YCY Production HTTP Fixture

Base commit and rollback point: `fb38362` (`docs: define YCY main-client driver
contract`). The worktree was clean before this code round. Latest checkpoint
risk: the driver contract exists only as documentation. Without an executable
fixture using `HttpControlPanelClient`, the production seam could still drift
from the virtual in-memory behavior and the scheduler tests.

### Before Action

- One step: extend the isolated HTTP main-client fixture with a YCY/Yokonex
  device and prove XiaoNian can schedule `ycy.speed` and `ycy.mode` through the
  production HTTP adapter.
- Ten steps: the same fixture should later cover monitor-stream readback,
  stop-all failure, stale device caches, reconnect, role-card-driven patterns
  and DG-Lab sibling devices.
- Hundred steps: if HTTP fixture behavior diverges from a real main client, the
  contract must move into a shared conformance test package that both
  repositories run.

### Planned Falsification

- The fixture must use `HttpControlPanelClient`, not the in-memory adapter.
- YCY output must remain default-disabled until `ycyEnabled` is saved.
- The first nonzero YCY write must follow a watchdog heartbeat.
- Auto-stop must return the YCY channel to zero through HTTP, not by local state
  mutation.
- Final explicit stop-all must leave strength, shock and YCY outputs all zero.

### Evidence

- `implemented`: extended `backend/tests/isolatedHttpAcceptance.test.js` so the
  isolated HTTP main-client fixture exposes a first-party YCY/Yokonex device,
  YCY capability list and all-zero YCY readback shape.
- `mock-tested`: `node --test backend/tests/isolatedHttpAcceptance.test.js`
  passed 3 tests. The new YCY-disabled case proves local settings fail closed
  before heartbeat, capability write or stop-all reaches the HTTP fixture. The
  enabled case proves `HttpControlPanelClient` schedules `ycy.speed` and
  `ycy.mode` through the production adapter, records heartbeat before the first
  nonzero write, auto-stops the channel and ends with explicit all-zero
  readback.
- `mock-tested`: `npm run test:backend` passed 115 backend tests, covering the
  adjacent scheduler, watchdog, lifecycle, routes, persona/game, voice,
  waveform and control-panel adapter paths.
- `blocked`: independent main-client implementation, YCY monitor-stream events,
  fresh install and physical-device readback remain unclaimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | XiaoNian now has executable HTTP seam evidence for first-party YCY speed/mode scheduling |
| Safety | improved | Disabled YCY output does not reach the main client; enabled output still requires watchdog and auto-stop |
| Evidence integrity | improved | The test distinguishes production adapter mock evidence from hardware evidence |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | The fixture uses the same HTTP path the independent main client must satisfy |
| UX | unchanged | No UI changed |
| Performance | unchanged | No latency instrumentation changed |
| Maintainability | improved | Future driver work can regress against a concrete HTTP contract test |
| Observability | improved | Fixture responses carry readback data for speed, percent and mode channels |
| Security | improved | No token, credential, BLE runtime, Python runtime or remote tunnel was added |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `fb38362`. The next
safe step is service-level mapping for first-party personality, pattern,
recording/replay, feedback, voice-climax and audio-reactive behavior, plus YCY
monitor-stream failure/reconnect fixtures. DG-Lab and real hardware remain
`blocked`.

## 2026-08-08 GDDZ YCY Main-Client Driver Contract

Base commit and rollback point: `597b59c` (`test: harden YCY scheduler
ambiguity handling`). The worktree was clean before this documentation round.
Latest checkpoint risk: XiaoNian can now safely schedule virtual YCY speed/mode
outputs, but the independent main client still has no written production driver
contract. Without an explicit seam, a later implementation could either copy
BLE/Python runtime back into this repository or expose a shape that the tested
XiaoNian scheduler cannot safely consume.

### Before Action

- One step: write a main-client driver contract that names device rows,
  capability config, HTTP actions, monitor/readback shape, watchdog behavior,
  stop semantics, error codes and hardware acceptance evidence.
- Ten steps: the contract must support future XiaoNian UI controls, AI tools,
  patterns, recordings, voice-climax stops, audio-reactive gameplay, SillyTavern
  HUD display and cross-brand DG-Lab abstraction.
- Hundred steps: the contract must leave room for protocol changes, mobile and
  embedded companions, firmware evolution, privacy review, audit evidence,
  community adapters and hardware lab reproducibility. Counterfactual: if the
  main-client seam cannot express YCY-specific state cleanly, the next
  experiment is a typed capability schema endpoint rather than custom routes.

### Planned Falsification

- The document must not require XiaoNian to import BLE, Web Bluetooth, Python
  bytecode, remote tunnels, credentials or device registry code.
- Every nonzero command must have a matching readback field, automatic stop
  expectation and final-zero acceptance requirement.
- Sensor/status fields such as battery must not be writable through the same
  route as output fields.
- Physical acceptance must remain `blocked` until command, target readback,
  auto-stop readback and final all-zero readback are captured from one run.

### Evidence

- `implemented`: added
  `docs/plan/2026-08-08-ycy-yokonex-main-client-driver-contract.md`.
- `implemented`: the contract defines the production main-client seam for
  YCY/Yokonex device rows, device type config, `ycy.speed`, `ycy.mode`,
  `ycy.stopAll`, readback data, monitor-data, monitor-stream, watchdog,
  stop-all, structured errors, forbidden runtime imports and acceptance levels.
- `implemented`: the contract keeps first-party authorization separate from
  hardware evidence and token handling; no token value or local license secret
  is persisted.
- `blocked`: no main-client code, HTTP fixture, fresh install or hardware
  readback was performed in this documentation round.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Production YCY/Yokonex driver requirements now match the tested XiaoNian scheduler seam |
| Safety | improved | Every nonzero command requires readback, auto-stop and final-zero acceptance |
| Evidence integrity | improved | HTTP 2xx and command dispatch are explicitly rejected as physical proof |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Driver contract preserves the independent main-client boundary |
| UX | unchanged | No UI changed |
| Performance | unchanged | No latency path changed |
| Maintainability | improved | Future driver work has one written contract instead of tribal memory |
| Observability | improved | Monitor-data, SSE event names and readback fields are specified |
| Security | improved | Token, remote tunnel and runtime-copy exclusions are explicit |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `597b59c`. The next
safe step is either a production HTTP fixture test for this contract in
`xiaonian-client` or the service-level mappings for personality, pattern,
recording/replay, feedback, voice-climax and audio-reactive behavior. Real
hardware remains `blocked`.

## 2026-08-08 GDDZ YCY Scheduler Mapper

Base commit and rollback point: `a566e7d` (`feat: add GDDZ YCY virtual device
contract`). The worktree was clean before this round. Latest checkpoint risk:
the YCY virtual contract exists, but `outputScheduler` still rejects `ycy.*`.
Leaving it there would preserve safety but block real feature parity; naively
opening all `ycy.*` would let AI/game code bypass capability-specific channel,
duration and stop semantics.

### Before Action

- One step: add a mapper only for `ycy.speed` and `ycy.mode`, default disabled
  behind a new explicit local setting, and prove it with virtual stop/readback
  tests.
- Ten steps: this mapper must later feed role cards, patterns, recordings,
  waveform translation, voice-climax stop and frontend controls without
  inventing a second device-control path.
- Hundred steps: the mapper must survive cross-brand abstraction with DG-Lab,
  future YCY protocol changes, mobile companions, hardware readback evidence,
  and privacy/safety review. Counterfactual: if scheduler-level mapping becomes
  too brand-specific, the next experiment is a device-family strategy object
  behind the same safety lease and audit API.

### Planned Falsification

- Default settings must reject YCY output with no device command.
- Enabled YCY speed and mode must heartbeat before the first nonzero write and
  auto-stop to zero on the exact virtual channel.
- Out-of-range channel, speed, mode, duration and ambiguous raw/percent input
  must fail before a device command.
- Concurrent writes on the same YCY channel must serialize and obey cooldown;
  different channels must not be accidentally keyed as the same output.
- Shutdown and emergency stop must still issue safe stop-all rather than
  trusting local timer state.

### Evidence

- `implemented`: added default-off `ycyEnabled`, `ycySpeedRawMax` and
  `ycyModeMax` settings so YCY output cannot be enabled by the older generic
  `enabled` switch alone.
- `implemented`: extended `OutputScheduler` to normalize only `ycy.speed` and
  `ycy.mode`, require channel A/B/C, preserve raw/percent speed conflict
  rejection, use channel-keyed scheduling, pass through watchdog lease,
  duration, cooldown, audit and shutdown stop handling, and reject other
  `ycy.*` scheduler paths.
- `implemented`: changed the in-memory YCY adapter so channel stop can zero
  only the requested speed/mode channel while `ycy.stopAll`, operation stop,
  voice-climax trigger and emergency paths still force all-zero output.
- `mock-tested`: `node --test backend/tests/deviceCapabilityContracts.test.js`
  passed 10 tests covering default-disabled YCY output, scheduler writes,
  watchdog ordering, scheduler-level raw/percent conflict rejection before any
  device command, channel cooldown independence and auto-stop readback.
- `mock-tested`: `npm run test:backend` passed 113 backend tests, including
  adjacent scheduler, lifecycle, route, game, persona, voice, waveform and
  control-panel adapter paths.
- `blocked`: no production YCY driver, fresh install, UI control, service-level
  personality/pattern/recording mapping, DG-Lab fixture or hardware readback is
  claimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Virtual YCY speed/mode can now be scheduled through the shared output path |
| Safety | improved | YCY output is default-disabled and still requires watchdog, consent, duration, cooldown and auto-stop |
| Evidence integrity | improved | Tests distinguish virtual scheduler evidence from physical output evidence |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Scheduler uses the existing control-panel seam instead of embedding a YCY runtime |
| UX | unchanged | No UI changed; no user-facing YCY toggle is accepted yet |
| Performance | unchanged | No latency instrumentation changed |
| Maintainability | improved | Channel-keyed scheduler state avoids ad-hoc YCY output bookkeeping |
| Observability | improved | Audit results include YCY capability and channel |
| Security | improved | Default-off setting reduces accidental exposure of a new output family |

### Residual And Rollback

Rollback by reverting the next checkpoint or returning to `a566e7d`. The next
safe step is to write the independent main-client YCY/Yokonex driver contract
and map first-party personality, pattern, recording/replay, feedback,
voice-climax and audio-reactive behavior into XiaoNian services. Hardware
remains `blocked` until the user authorizes a named physical device and the
four-part readback protocol is satisfied.

## 2026-08-08 GDDZ YCY Virtual Capability Contract

Base commit and rollback point: `e3daab7` (`docs: separate first-party and
third-party sources`). This code slice intentionally continues the same
first-party YCY round after the feature matrix work, so the worktree already
contained uncommitted feature-matrix documentation. Global entrypoints passed
via `node /Users/apple/.agent/verify-entrypoints.js`; repository rules,
roadmap, verification matrix, migration plan, SillyTavern README, managed
ledger and this ledger were reread before editing.

### Latest Commit Risk Review

- The previous checkpoint established source ownership but still had no code
  shape that future YCY features could target. That could force later work to
  either copy runtime code from the first-party controller or invent ad-hoc
  device fields.
- The first-party source has UI percent speed and raw device speed conventions.
  Accepting both without conflict detection could silently command a different
  output than the caller intended.
- Treating sensor/status capabilities such as battery as writable would let
  future AI or gameplay code mutate readback evidence instead of receiving it
  from the driver.
- A broad `ycy.*` scheduler path would be unsafe before YCY-specific duration,
  watchdog, channel, mode and final-zero semantics exist.

### One/Ten/Hundred-Step Analysis

- One step: add a pure data contract and in-memory virtual YCY fixture with
  fail-closed validation. Rollback is reverting this checkpoint to `e3daab7`.
- Ten steps: the same contract must support scheduler mapping, AI tool schemas,
  pattern playback, voice-climax stop, recording/replay, frontend controls and
  independent main-client driver requirements without duplicating BLE/Web
  Bluetooth/Python runtime in this repository.
- Hundred steps: the contract must remain extensible for DG-Lab, future
  YCY/Yokonex protocol changes, mobile/embedded companions, cloud opt-in labs,
  privacy review, licensing review and hardware-readback evidence. If this
  abstraction is wrong, the cheapest counterfactual experiment is to implement
  a second DG-Lab fixture and compare whether the same stop/readback/error
  semantics still hold.

### Falsification Tests

- Duplicate capability ids and nonzero initial outputs must be rejected before
  a virtual device can be created.
- Invalid channel, invalid mode, out-of-range speed, conflicting raw/percent
  speed, unsupported action and battery writes must fail without recording a
  capability command.
- Pattern, voice and audio-reactive sensor/gameplay inputs must reject hostile
  shapes rather than storing arbitrary strings or unknown fields.
- `stop-all`, operation `stop` and voice-climax trigger must force every YCY
  output channel to zero in readback.
- `outputScheduler` must still reject `ycy.*` nonzero output until an explicit
  safe mapper exists.

### Evidence

- `implemented`: added `backend/services/deviceCapabilityContracts.js` with
  first-party source metadata, channel/range/action/pattern/voice validation,
  all-zero defaults and virtual device construction.
- `implemented`: extended `backend/services/inMemoryControlPanelClient.js` to
  expose contract-backed device type config and YCY virtual behavior without
  importing BLE, Web Bluetooth, Python server code, `.pyc` runtime, remote
  tunnels or secrets.
- `mock-tested`: `node --test backend/tests/deviceCapabilityContracts.test.js`
  passed 8 tests covering source-token boundary, unsafe defaults, virtual
  speed/mode/readback, hostile input rejection, voice-climax stop and scheduler
  fail-closed behavior.
- `mock-tested`: `npm run test:backend` passed 111 backend tests after the
  contract change, covering the adjacent safety scheduler, lifecycle, routes,
  persona/game, voice, waveform and control-panel adapter paths.
- `blocked`: production YCY scheduler mapper, independent main-client driver,
  fresh install and physical-device readback are not claimed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | YCY/Yokonex has the first executable virtual contract slice |
| Safety | improved | Unsafe defaults, hostile input and unsupported scheduler output fail closed |
| Evidence integrity | improved | Readback mutation via battery writes is rejected; mock versus hardware evidence is separated |
| Installation | unchanged | No installer behavior changed |
| Compatibility | improved | Contract avoids embedding first-party BLE/Web Bluetooth/Python runtime in this repo |
| UX | unchanged | No UI changed |
| Performance | unchanged | No latency path changed |
| Maintainability | improved | Future YCY features target a named contract instead of ad-hoc fields |
| Observability | improved | Readback fields for speeds, percents, modes, pattern, voice and audio-reactive state are explicit |
| Security | improved | Contract metadata records token non-persistence and tests scan for token-shaped strings |

### Residual And Rollback

Rollback by reverting this checkpoint or returning to `e3daab7`. The next
safe step is an explicit `outputScheduler` YCY mapper plus tests for duration
limits, watchdog failure, automatic stop, concurrent starts, stale commands and
final all-zero readback. DG-Lab remains unimplemented. No physical-device
claim can be made until the user separately authorizes a named device and the
four-part hardware evidence protocol is satisfied.

## 2026-08-08 GDDZ ycy-controller-public Feature Matrix

Base commit and rollback point: `e3daab7` (`docs: separate first-party and
third-party sources`). The worktree was clean and on local branch `GDDZ`
before this round. Global entrypoints passed via
`node /Users/apple/.agent/verify-entrypoints.js`.

### Latest Commit Risk Review

- The latest checkpoint fixed source ownership boundaries but still left the
  most important first-party source as an unexecuted P0 item. If the next step
  skipped the feature matrix and jumped straight to code, GDDZ could silently
  miss ycy-controller-public capabilities.
- The source contains `.pyc` and obfuscated/minified frontend artifacts. User
  authorship removes third-party copyright blockers, but not secret leakage,
  binary provenance, runtime safety, maintainability or platform risk.
- `xiaonian-client` must not regress into the old `st-iot-bridge` architecture
  by importing BLE, Web Bluetooth, remote tunnels or Python server runtime into
  this repo. Real device drivers remain an independent main-client concern.
- Source evidence can describe features, routes and contracts, but cannot prove
  physical output, AI quality, audio-classification accuracy or low latency.

### Baseline Evidence

- Read repository rules, product roadmap, current verification matrix,
  migration plan, SillyTavern README, GDDZ long-term action plan, public device
  ecosystem snapshot, managed delivery ledger and this quality ledger.
- Confirmed the branch is `GDDZ` and the base checkpoint is `e3daab7`.
- Created a temporary read-only clone of
  `https://github.com/MrLing1202/ycy-controller-public` at
  `main@d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f`.

### Audit And Falsification Plan

- Extract README feature clusters and compare them against HTML controls and
  `.pyc` code object names so a README-only claim cannot hide missing runtime
  entry points.
- Extract Flask routes, command events, config names, pattern names, voice
  fields and device/protocol methods without copying protected implementation
  source into this repository.
- Run secret-oriented scans that redact values and treat `flask-socketio` as a
  known false positive for naive `sk-` matching.
- Record feature parity as `implemented` documentation only. Keep virtual
  fixture, output scheduler integration and physical devices unclaimed.

### Evidence

- `implemented`: added
  `docs/research/2026-08-08-ycy-controller-public-feature-equivalence.md`.
- `implemented`: the matrix separates first-party authorization from runtime
  safety and maps AI, personality, feedback, voice climax, audio reactive,
  manual A/B/C speed, mode 0-7, stop-all, random/pattern/script, BLE/Web
  Bluetooth, battery and remote tunnel behavior into GDDZ targets.
- `implemented`: strict secret scan found no OpenAI/GitHub/JWT/private-key
  shaped secrets. A coarse `sk-` scan produced a false positive on
  `flask-socketio`, recorded as a negative-control risk.
- `blocked`: no virtual capability contract, no in-memory YCY fixture, no
  output scheduler change, no fresh install and no physical hardware readback
  were performed in this documentation round.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | First ycy-controller-public feature-equivalence matrix now exists |
| Safety | improved | Nonzero YCY output is explicitly forced through future watchdog/scheduler contracts |
| Evidence integrity | improved | Source audit, feature matrix and unproved runtime claims are separated |
| Installation | unchanged | No installer or dependency behavior changed |
| Compatibility | improved | BLE/Web Bluetooth/Python runtime are routed away from this repo boundary |
| UX | unchanged | No UI changed |
| Performance | unknown | No latency benchmark was run |
| Maintainability | improved | Future GDDZ capability work has a concrete feature inventory |
| Observability | improved | Required readback fields and status events are named for the next contract |
| Security | improved | Token persistence, remote tunnel and binary/obfuscated artifact risks are explicit |

### Residual And Rollback

Rollback this documentation round by reverting its checkpoint commit or
returning to `e3daab7`. Next concrete step is a pure JS capability contract and
virtual YCY fixture with adversarial tests for invalid channels, dual range
ambiguity, unsupported modes, duration limits, stop-all and final all-zero
readback.

## 2026-08-08 GDDZ Source Ownership And Token Boundary

Base commit and rollback point: `ed3daa5` (`docs: record ycy controller source
authorization`). The worktree was clean and on local branch `GDDZ` before this
round. Global entrypoints passed via
`node /Users/apple/.agent/verify-entrypoints.js`.

### Latest Commit Risk Review

- The previous checkpoint correctly recorded user-author authorization for
  `ycy-controller-public`, but did not make the first-party versus third-party
  distinction strong enough. Future agents could still over-apply that
  authorization to unrelated repositories.
- User clarified that some reference repositories are not authored by them and
  should retain normal third-party risk. Treating all YCY/DG-Lab references as
  first-party would create license, copyright and provenance defects.
- User also clarified that local token/license authorization exists for the
  first-party source. The token itself is secret material and must never appear
  in code, docs, logs, screenshots, fixtures, commits or release artifacts.

### Evidence And Correction

- `implemented`: updated the GDDZ research snapshot with a source trust model:
  first-party/user-authorized, third-party public reference and unconfirmed
  same-ecosystem candidates.
- `implemented`: updated the action plan, managed ledger and verification
  matrix to keep `ycy-controller-public` first-party authorized while preserving
  third-party review for non-user-authored repositories.
- `implemented`: recorded that local token/license proof may be used only as a
  local authorization/access boundary and cannot be persisted as evidence.

### Adversarial Checks For This Round

- Do not ask the user to paste the token.
- Do not scan for or print local token values as part of documentation evidence.
- Do not auto-classify `MrLing1202/astrbot_plugin_YCY_YoKonex` or other
  related repositories as first-party without explicit user confirmation.
- Keep feature parity unclaimed until the actual source audit, feature matrix,
  tests and safety gates exist.

### Evidence

- `implemented`: documentation and ledger state updated only.
- Runtime tests were not run because no product code changed.
- `git diff --check` passed before the checkpoint commit.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged | No runtime code changed |
| Safety | improved | First-party integration is separated from physical-output authorization |
| Evidence integrity | improved | Authorship authorization is not over-applied to third-party repositories |
| Installation | unchanged | No installer or dependency behavior changed |
| Compatibility | unchanged | No platform behavior changed |
| UX | unchanged | No UI changed |
| Performance | unchanged | No runtime path changed |
| Maintainability | improved | Future source reviews have a clear trust taxonomy |
| Observability | unchanged | No diagnostics changed |
| Security | improved | Local token/license proof is explicitly non-persistent secret material |

### Residual And Rollback

Rollback this documentation correction by reverting the next checkpoint commit
or returning to `ed3daa5`. The next implementation step is still the
`ycy-controller-public` feature-equivalence matrix plus secret/dependency/binary
audit, without exposing the local token/license.

## 2026-08-08 GDDZ `ycy-controller-public` Source Correction

Base commit and rollback point: `a0be876` (`docs: establish GDDZ long-term
action plan`). The worktree was clean and on local branch `GDDZ` before this
round. Global entrypoints passed via
`node /Users/apple/.agent/verify-entrypoints.js`.

### Latest Commit Risk Review

- The latest commit created the GDDZ long-term plan but incorrectly recorded
  `ycy-controller-public` as not publicly found. That false blocked state could
  cause the P0 YCY/Yokonex path to drift away from the user's intended source.
- Simply flipping the state to "available" would be another quality error. The
  repository is publicly reachable and the user stated they are the author and
  authorize GDDZ integration, but feature parity still requires an auditable
  inventory and tests.
- The repository contains compiled `.pyc` artifacts. Because the user is the
  author, ownership is not the blocker; the remaining risks are secret leakage,
  opaque behavior, dependency integrity, maintainability and safe recovery.

### Evidence And Correction

- `implemented`: confirmed
  `https://github.com/MrLing1202/ycy-controller-public` via
  `git ls-remote`, with `main` at
  `d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f` and an additional
  `test/audio-reactive-controller` branch.
- `implemented`: confirmed via GitHub API that the repository is public,
  default branch is `main`, API `license` is `null`, and the root contains
  README, startup scripts, requirements, static/template directories and
  compiled Python artifacts.
- `implemented`: corrected the GDDZ action plan, public research snapshot,
  managed ledger and verification matrix to make this repository an explicit
  P0 source, then recorded the user-author's task-level authorization and moved
  the remaining gate to feature-equivalence, binary/dependency/secret audit,
  architecture split and tests.

### Adversarial Checks For This Round

- Do not erase the user-supplied repository from the active GDDZ source list.
- Do not claim feature parity, source integration or hardware support from a
  metadata-only correction.
- Do not treat author authorization as proof that `.pyc` artifacts are safe,
  source-equivalent, dependency-clean or ready to ship.
- Keep the next safe step as a feature matrix plus an independent capability
  contract based on user-owned requirements, audited source/resources and
  official protocol facts.

### Evidence

- `implemented`: documentation and ledger state updated only.
- Runtime tests were not run because no product code changed.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged | No runtime code changed |
| Safety | unchanged | No device behavior changed |
| Evidence integrity | improved | A false repository-visibility blocker was corrected, author authorization was recorded, and remaining unproved claims were narrowed to audit/test evidence |
| Installation | unchanged | No installer or package files changed |
| Compatibility | unchanged | No platform behavior changed |
| UX | unchanged | No UI changed |
| Performance | unchanged | No runtime path changed |
| Maintainability | improved | The P0 source list now names the exact repository, branch and HEAD |
| Observability | unchanged | No telemetry or diagnostics changed |
| Security | improved | Compiled artifact, dependency, secret and safety risks are explicit before integration work |

### Residual And Rollback

Rollback this documentation correction by reverting the next checkpoint commit
or returning to `a0be876`. `ycy-controller-public` is now visible and
user-author authorized for this task. Feature parity remains unclaimed until
the GDDZ branch has a feature-equivalence matrix, audit evidence, capability
contract, virtual-device tests and separately authorized hardware readback if
physical output is tested.

## 2026-08-08 GDDZ Long-Term Action Planning

Base commit and rollback point: `140f87c` (`feat: restore reachable legacy
xiaonian ui`). The worktree was clean and on local branch `GDDZ` before this
round. Global entrypoints passed via
`node /Users/apple/.agent/verify-entrypoints.js`.

### Latest Commit Risk Review

- The latest commit restores reachable legacy UI and preserves the split
  repository boundary. It does not prove that YCY/Yokonex, DG-Lab, game visual
  plugins, local STT/TTS, latency tracing, cloud learning or award-level UI
  polish exist.
- A long-term plan could accidentally reintroduce the old failure mode by
  placing BLE/MQTT/device runtime code back into `xiaonian-client`. The plan
  must keep physical drivers in the independent main client and limit this repo
  to contracts, virtual devices, orchestration and UI.
- User-provided latency and model-quality numbers are useful hypotheses, not
  evidence. Without local benchmark instrumentation they must remain blocked.
- This round incorrectly recorded `ycy-controller-public` as not publicly
  visible and not present under `/Users/apple/projects`; the correction entry
  above supersedes that state after the user supplied the exact URL and stated
  they are the author.
- Open-source repository review creates license and copyright risk. The plan
  must record prior art, license, behavior and test ideas without copying
  implementation.
- The plugin CSS hash test assumed CRLF checkout bytes. On this macOS worktree
  the committed stylesheet reads as LF, so the test produced a false negative
  even though normalizing the same content to CRLF matches the recorded source
  hash.

### Research And Skill Evidence

- Read repository `AGENTS.md`, `README.md`, product roadmap, verification
  matrix, migration plan, SillyTavern README, managed ledger and this quality
  ledger.
- Used `evidence-led-delivery` for the documentation/change-control round.
- Used `ui-ux-pro-max` because the user request changes long-term UI/UX
  direction. Commands run:
  `search.py "AI desktop companion device control minimal intuitive safety" --design-system`,
  `search.py "safety critical device control progressive disclosure least astonishment" --domain ux`,
  `search.py "desktop companion realtime dashboard performance accessibility" --stack vue`,
  and `search.py "animation accessibility z-index loading" --domain ux`.
- Selected UI rules: semantic buttons/nav/main, dynamic ARIA, lazy heavy
  components, visible loading for waits over 300ms, 44px touch targets, visible
  focus, no horizontal scroll, reduced motion, stable z-index scale and
  150-300ms meaningful micro-interactions.
- Rejected generated visual direction: the returned dark cinematic/glass style
  and Inter typography are not accepted as product direction because the
  existing XiaoNian pet/HUD language and repository UI rules take priority.
- Public research used GitHub Search API queries for DG-Lab, Yokonex,
  YCY-YOKONEX and Chinese device terms, plus official/reference pages for ONNX
  Runtime quantization/mobile, TensorRT-LLM benchmarking, whisper.cpp,
  sherpa-onnx, Piper, Flower and TensorFlow Federated.

### Adversarial Checks For This Round

- Ensure the plan does not move BLE, MQTT, firmware, provisioning or registry
  responsibilities into this repository.
- Do not silently replace the user-intended `ycy-controller-public` source with
  unrelated public YCY repositories; this historical readability blocker is
  superseded by the correction entry above.
- Ensure every future physical-device claim requires command, target readback,
  auto-stop readback and final zero readback.
- Ensure latency claims are stated as benchmark targets until project P50/P95/P99
  evidence exists.
- Ensure open-source references remain a research index and license review
  input, not copied implementation.

### Evidence

- `implemented`: added
  `docs/plan/2026-08-08-gddz-long-term-action-plan.md`.
- `implemented`: added
  `docs/research/2026-08-08-gddz-public-device-ecosystem-snapshot.md`.
- `implemented`: updated roadmap, verification matrix, managed ledger and README
  with GDDZ scope, blocked items and evidence levels.
- `mock-tested`: updated the SillyTavern stylesheet hash guard to normalize
  checkout line endings before comparing to the recorded original-source hash;
  no stylesheet content changed.
- First `npm test` failed because `express` was absent. `npm ci` then failed on
  Electron binary download with `socket hang up`. `npm ci --ignore-scripts`
  installed JS dependencies with zero reported vulnerabilities, and
  `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js`
  completed the Electron binary install.
- `mock-tested`: `npm run test:plugin` passed 24 tests.
- `mock-tested`: final `npm test` passed 223 tests: backend 103, frontend 51,
  SillyTavern 24, installer 7, Electron 23 and delivery 15.
- Product runtime behavior is unchanged; no new feature, virtual-device or
  hardware claim is made by this documentation round.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unchanged | No product runtime code changed |
| Safety | improved | Long-term plan preserves driver boundary and physical evidence rules |
| Evidence integrity | improved | Hypotheses, blocked repos, unproved latency claims and checkout-line-ending hash behavior are separated from facts |
| Installation | unchanged | No installer or package files changed |
| Compatibility | improved | Future YCY/DG-Lab work is constrained to capability contracts and main-client interfaces |
| UX | improved | UI/UX gates and skill-derived rules are recorded for future rounds |
| Performance | unknown | No benchmark instrumentation exists yet |
| Maintainability | improved | GDDZ milestones now have ownership, evidence and rollback expectations |
| Observability | improved | Latency tracing is a P0 action before optimization claims |
| Security | improved | License, privacy, secret and cloud-learning risks are explicit blockers |

### Residual And Rollback

Rollback this documentation round to `140f87c` or by reverting its checkpoint
commit. The original `ycy-controller-public` readability blocker is superseded
by the correction entry above: the repository is publicly reachable and the
user-author has authorized this GDDZ task. Public GitHub search is still a
snapshot, not an exhaustive proof. No physical-device testing was requested or
performed.

## 2026-08-05 Independent Repository Extraction

Base commit and rollback point: `05584ed`, with annotated migration tag
`xiaonian-client-migration-base-20260805`.

### Baseline Evidence

- Source worktree was clean when cloned.
- Local source history was ahead 3 and behind 16 relative to the old remote;
  no remote history was rewritten.
- The source contains duplicate root and `integrations/sillytavern` plugin
  trees plus an embedded `integrations/control-panel` copy.
- Existing DeepSeek selection clears `baseUrl` and falls through to the OpenAI
  endpoint, so the current chat path cannot validate an official DeepSeek key.

### Adversarial Tests To Add

- Reject a generic HTTP 200 site during control-panel discovery.
- Clear discovery cache on timeout, identity mismatch and connection refusal.
- Reject output before heartbeat and after two refresh failures.
- Prove an old output timer cannot stop a newer output on the same channel.
- Clamp malformed, negative, non-finite and over-limit model tool arguments.
- Prove the plugin source and installed copy match and contain no direct
  control-panel URL.
- Prove Electron waits for bounded stop-all and packaged files contain neither
  the embedded control panel nor credentials.
- Run secret scans with a negative-control fixture that is outside the final
  repository history.

### Quality Dimensions Before Change

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unknown | Existing source works only with its embedded control panel |
| Safety | unknown | Short stops exist, but the new main-client watchdog is not consumed |
| Evidence integrity | improved | Rollback tag and explicit blocked matrix created |
| Installation | unknown | Existing installer bundles the control panel and must be replaced |
| Compatibility | unknown | Old plugin paths are broad and duplicated |
| UX | unknown | Existing XiaoNian UI is a 2600-line mixed-responsibility file |
| Performance | unknown | Independent backend/Electron has not run |
| Maintainability | degraded | Device and product responsibilities are mixed across duplicate trees |
| Observability | unknown | No independent runtime health contract exists |
| Security | unknown | Test key handling and new local process exposure are not yet verified |

### Rollback

Delete the unaccepted new working copy only after its exact path is verified;
the source repository and annotated migration tag remain intact. Do not alter
the old remote while this ledger entry is unfinished.

## 2026-08-05 P1-P7 Implementation Round

Base commit and rollback point: `146b56e` (`docs: establish xiaonian delivery
baseline`). The worktree was clean before this round.

### Latest Commit Risk Review

- The latest commit changes only repository memory. It does not prove that the
  planned backend, adapters, plugin proxy or Electron lifecycle exist.
- The acceptance matrix is intentionally blocked; a green legacy plugin suite
  would still be misleading because it exercises the embedded control panel.
- Old `st-iot-bridge` backend and Vite processes are running on this machine.
  Integration must use explicit isolated ports and may not treat their cached
  state as evidence for this branch.
- The proposed control-panel seam has two real adapters (HTTP and in-memory).
  Tests will cross the shared interface instead of reaching through either
  implementation.

### Adversarial Checks For This Round

- Contract parity, wrong-site discovery, timeout/cache invalidation and
  structured upstream failures.
- Heartbeat-before-output, two-failure lockout, stale timer isolation, bounded
  shutdown and provisioning fail-closed behavior.
- Plugin direct-port scan, unique-source install identity and backend-offline
  failure behavior.
- Electron isolation, single-instance behavior, nonblank responsive renders,
  package-content exclusions and process-only secret handling.
- Isolated virtual-device output, automatic stop, watchdog expiry and normal
  exit stop-all, followed by an explicit final zero-state read.

### Rollback

Return to commit `146b56e` or the migration tag. Do not alter or remove the
source repository until a new hosted remote and rollback release exist.

### P1-P2 Backend Checkpoint Evidence

- Four backend suites, 18 tests passed with HTTP fixtures and the in-memory
  adapter. Evidence level is `mock-tested` because Express was resolved from an
  existing local installation after both npm registries timed out.
- Removing `await this.watchdog.ensureLease()` made the focused ordering test
  fail, then restoring it made the test pass.
- Settings reject provider-key fields, and the DeepSeek test confirms the
  process key is absent from every local-store value.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Independent backend interfaces and product routes now exist |
| Safety | improved | Heartbeat, failure lockout, clamp, cooldown and generation-safe stop tests |
| Evidence integrity | improved | Negative control and explicit non-fresh-install label |
| Installation | unknown | Registry timeout; no valid new lockfile yet |
| Compatibility | improved | Tavern route shapes share the backend implementation |
| UX | unchanged | Independent frontend has not been implemented |
| Performance | unknown | No packaged runtime or sustained SSE test yet |
| Maintainability | improved | Device transport knowledge is localized in one HTTP adapter |
| Observability | improved | Structured health, watchdog status and audit routes |
| Security | improved | Provider secrets are process-only and rejected by settings storage |

### P3 SillyTavern Proxy Checkpoint Evidence

- The server plugin accepts only loopback HTTP XiaoNian backend URLs and has no
  direct `5278`/`3000`, device-spirit, controller-hub, reporting-lease or
  provisioning runtime path.
- Eleven proxy/HUD tests passed, including continuous SSE forwarding, timeout
  bypass rejection, upstream abort/close cleanup, strict exit-stop responses,
  fixed AI provenance, unsafe device-metadata escaping and rejection instead
  of silently switching away from an explicit target. Five transactional
  installer tests passed and verified canonical-source hashes, idempotency,
  junction rejection, cleanup-failure preservation and port `8001`.
- Evidence remains `mock-tested`: dependencies came from an existing local
  installation, and a fresh SillyTavern run is still blocked by registry
  availability.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Existing Tavern routes, tools, HUD status and stops now proxy to the shared backend |
| Safety | improved | Plugin exit requests stop-all; all nonzero output is handled by the backend scheduler |
| Evidence integrity | improved | Direct-port scan plus SSE close and canonical-copy assertions |
| Installation | improved | Transactional, idempotent copy tests preserve the configured Tavern port |
| Compatibility | improved | Existing `/api/plugins/st-iot-bridge/*` surface remains stable |
| UX | improved | HUD retains device status, settings and emergency controls without provisioning UI |
| Performance | unknown | No sustained Tavern/browser stream run yet |
| Maintainability | improved | One plugin source and one small proxy replace duplicated device logic |
| Observability | unchanged | Backend status and audit are proxied; no new plugin-local state |
| Security | improved | Backend targets are loopback-only; proxy paths, AI provenance, response aborts and installer links fail closed |

## 2026-08-05 Backend Lifecycle Hardening

Base commit and rollback point: `71df904` (`feat: replace SillyTavern bridge
with thin proxy`). The worktree was clean before this round.

### Latest Commit Risk Review

- Backend, proxy and installer suites are `mock-tested`, but Electron has not
  yet exercised the backend lifecycle.
- `backend.close()` bounds runtime shutdown but not HTTP server close, so an
  active SSE response can keep Electron alive indefinitely.
- A heartbeat already in flight can currently reactivate the watchdog after
  stop or shutdown; recover can also re-enable output during shutdown.
- A listen failure creates a runtime but does not close it, and close results
  do not tell Electron whether stop-all or server shutdown timed out.
- A nonzero device request racing shutdown must settle before the final
  stop-all; otherwise an output could land after the safety stop.

### Adversarial Checks For This Round

- Deferred heartbeat completion after stop/shutdown cannot restart refresh or
  change the terminal state.
- Recover after or during shutdown fails closed and cannot restore output.
- Listen failure invokes runtime shutdown exactly once.
- Active SSE cannot exceed the close deadline; the result identifies forced
  connection cleanup instead of silently returning `undefined`.
- A deferred nonzero write completes before channel stop and final stop-all,
  with no write accepted after shutdown begins.

### Rollback

Return to `71df904`. No Electron implementation should depend on the hardened
lifecycle until these tests pass.

### Lifecycle Checkpoint Evidence

- Five backend suites and 32 tests are `mock-tested`; twelve of those tests use
  deferred operations, occupied ports and a live SSE connection to exercise
  lifecycle boundaries.
- Backend close is idempotent, bounds both runtime and HTTP shutdown, forcibly
  closes lingering connections after the deadline and returns structured
  shutdown/server outcomes to Electron.
- Stop and shutdown invalidate older heartbeat generations. Emergency stop and
  shutdown fence both pre-write and in-flight output, compensate a write that
  completes late, then issue final stop-all.
- In isolated copies, removing the heartbeat generation guard made three
  lifecycle tests fail, and removing output generation checks made two fail.
  Both mutation copies were removed after their runs.
- Periodic heartbeat, proactive-turn, automatic-stop and waveform timer
  failures are now explicitly contained; automatic-stop failure is audited.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Electron receives one idempotent close result and listen failure cleans its runtime |
| Safety | improved | Old heartbeats and racing output cannot reactivate or land after final stop without compensation |
| Evidence integrity | improved | Deferred-race tests, live SSE deadline and mutation negative control |
| Installation | unchanged | No dependency or package behavior changed |
| Compatibility | improved | Existing backend start interface remains; close now returns additional structured data |
| UX | unchanged | No visible frontend exists yet |
| Performance | unchanged | New tracking is bounded to active writes/connections and only waits during stop |
| Maintainability | improved | Watchdog and output lifecycle states are explicit and idempotent |
| Observability | improved | Timeout, forced close and stop-all failures are returned instead of swallowed |
| Security | improved | Shutdown/recover and emergency-stop races fail closed |

## 2026-08-05 Frontend And Electron Delivery Round

Base commit and rollback point: `1b060f6` (`fix: harden backend shutdown
lifecycle`). The worktree was clean before this round.

### Latest Commit Risk Review

- The backend lifecycle is `mock-tested`, but no renderer or Electron process
  consumes its start/close contract yet. A build-only check could therefore
  miss a blank window, an unbounded quit or a shutdown result that is ignored.
- The frontend must keep device output unavailable while the control panel or
  watchdog is offline. Cached device rows and optimistic controls may otherwise
  present stale state as controllable.
- Browser speech, proactive SSE and waveform previews introduce independent
  lifecycles. Reconnect, navigation and window close must release them without
  creating duplicate listeners or output timers.
- The package configuration currently includes the SillyTavern source in both
  the application archive and `extraResources`; the embedded control-panel and
  legacy root client still exist and would violate the product boundary if a
  release were built now.
- Electron file selection and plugin installation cross a filesystem trust
  boundary. Renderer-controlled paths, navigation, permissions or new windows
  must fail closed.

### Adversarial Checks For This Round

- Render chat, empty history, long text, control-panel offline, watchdog unsafe,
  no-device and API-error states without exposing a nonzero output action.
- Exercise light/dark themes and widths 320, 375, 768, 1024, 1440 and 1920 for
  overflow, overlap, clipped labels, hidden emergency stop and nested scrolling.
- Prove single-instance behavior, fixed loopback backend binding, isolated
  preload, rejected navigation/new windows/permissions and bounded idempotent
  quit even when backend close reports a timeout.
- Prove plugin installation IPC accepts only a main-process directory choice
  and returns cloneable error data without exposing filesystem primitives.
- Build unpacked and NSIS artifacts, then scan them for the embedded control
  panel, device transports, duplicate plugin source and credential-shaped data.
- Run isolated live integration only against explicitly created virtual
  `TD01` and `DIANJI` devices, ending with an explicit all-zero output read.

### Rollback

Return to `1b060f6`. Do not delete the source repository or its embedded
control-panel copy until the new Electron package and rollback materials have
been produced and inspected.

### Post-checkpoint Review At `2b62b21`

- An independent hostile review found that `active` watchdog state was treated
  as safe even when `valid=false`; output permission must distinguish the
  pre-output `idle` state from an expired active lease.
- The development launcher bypassed `frontend/vite.config.mjs`, so Electron
  could receive the wrong document, and its readiness probe accepted 404 or a
  generic service. The launcher must use the canonical config and verify the
  XiaoNian document identity.
- Responsive CSS hid refresh and active-turn labels at narrow widths. These
  controls remain visible instead of removing functionality or accessible
  names at a breakpoint.
- Explicit `CONTROL_PANEL_URL` remains the sole candidate by design. Falling
  back from isolated `5300` to existing `5278/3000` services would violate the
  current integration boundary, despite the older migration-plan wording.
- Rollback point for these corrections is `2b62b21`; tests must falsify the
  expired-active lease, wrong Vite document, 404 readiness and hidden-control
  regressions before another checkpoint.

## 2026-08-05 Delivery Closeout After `2b62b21`

### Review And Corrections

- The independent hostile review reported nine findings. Safety, renderer,
  development-launcher, packaging and evidence findings were corrected; the
  explicit-target behavior was retained as a deliberate isolation rule and the
  migration plan now states the same rule.
- Automatic-stop failure now escalates to control-panel all-stop and keeps new
  output locked. Revoking consent, disabling a channel or lowering an active
  limit immediately stops all output.
- The delivery verifier scans actual `build.files` and `extraResources`, fails
  closed on source/artifact symlinks, scans files regardless of size, rejects
  `.pem`/`.key`, and inspects unpacked ASAR and external resources. Fourteen
  adversarial tests include corrupt-ASAR, duplicate-plugin and false-positive
  controls.
- No high-severity review finding remains open in the reviewed working diff.
  Dependency audit availability and runtime acceptance gaps below remain
  release evidence blockers, not hidden passes.

### Final Evidence

- 100 automated tests passed: backend 38, frontend 13, plugin 11, installer 5,
  Electron 19 and delivery 14.
- Vite production build, Windows unpacked package and NSIS package completed.
  The unpacked resources and 92-entry installer listing had no forbidden
  control-panel/device path, credential match or duplicate plugin.
- The unpacked executable launched its real renderer and backend, displayed the
  emergency stop without horizontal overflow while the control panel was
  offline, and closed without leaving a process or `5280` listener.
- Isolated virtual integration used only `xiaonian-e2e-td01` and
  `xiaonian-e2e-dianji`. Strength and shock reached their target readbacks and
  auto-stopped. Killing XiaoNian with TD01 at `power=9` led to watchdog expiry
  and an all-zero readback. A separate normal close started at `power=8`,
  returned a fulfilled close, and also ended all-zero.
- The final installer is 94,235,016 bytes with SHA-256
  `F740202DA027FFCD404F4267F44963D9A37CFD0FF80D9E48AE765C1582666A4A`.
- All isolated listeners were stopped and ignored test artifacts were emptied.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Independent backend, frontend, Tavern proxy and Electron package pass their focused suites |
| Safety | improved | Short stop, failed-stop escalation, settings reduction, watchdog expiry and normal close end at zero |
| Evidence integrity | improved | Exact test counts, artifact hash and blocked items are recorded without hardware claims |
| Installation | improved, blocked | Unpacked and NSIS artifacts build and inspect cleanly; clean-machine install remains missing |
| Compatibility | improved | Tavern routes remain compatible and explicit/default control-panel discovery rules are tested and documented |
| UX | improved, blocked | Wide light/dark and long-text captures pass; the full requested viewport matrix remains missing |
| Performance | unchanged | Frontend build is small, but no sustained runtime or startup benchmark was run |
| Maintainability | improved | Device implementation and duplicate plugin/install trees are removed; one adapter and one plugin source remain |
| Observability | improved | Watchdog, audit, shutdown outcome and artifact diagnostics expose failures instead of swallowing them |
| Security | improved, blocked | Process-only secret boundary and source/artifact scans pass; registry vulnerability audit returned no result |

### Residual And Rollback

- `npm audit --omit=dev` is blocked: public endpoints timed out and the local
  endpoint did not implement the audit request. Do not interpret this as zero
  vulnerabilities.
- Clean NSIS install/launch/uninstall, the full responsive browser matrix,
  browser speech, a fresh SillyTavern run and a real model response remain
  unverified.
- No physical-device test was authorized. Simulator evidence is `mock-tested`.
- Return to `2b62b21` for this correction round or to the annotated migration
  tag for the whole extraction. Do not retire the old remote before a hosted
  new release and rollback bundle exist.

## 2026-08-06 Final Migration And Runtime Closeout

Base commit and rollback point: `725f836` (`checkpoint: finalize xiaonian
desktop extraction`). This round was kept uncommitted until live browser,
fresh-install and final artifact evidence completed.

### Findings And Corrections

- The initial game migration allowed completed flows to tick again, checked
  some deadlines after missing sensors, punished the first hold sample and
  accepted unsafe duration shapes. Completion is now absorbing, deadlines run
  before sensor/success checks, the first weight sample establishes only a
  baseline, program time freezes without required readings, and numeric/event
  validation fails closed.
- Persona configuration and normalized control-panel sensor context are now
  backend-owned. Proactive turns receive a fresh internal system context,
  external chat requests cannot forge `source` or `systemContext`, and active
  games take precedence over proactive turns.
- A real Edge run found that storing native `fetch` and invoking it as
  `this.fetch()` used the wrong browser receiver. The client now binds fetch to
  `globalThis`, with a receiver-sensitive regression test. The same Edge flow
  then produced a 200 voice request and a real `speechSynthesis.speak()` call.
- Reliability closeout added invalid JSON/timeout/structured upstream tests,
  cancellable SSE reconnects, one-loop watchdog refresh evidence, signal
  shutdown all-stop, and bounded Electron exit after backend startup failure.
- The first extracted renderer had drifted from the source product. The desktop
  view now uses the original pet-window composition and labels, while the
  SillyTavern extension restores the original `st-iot-hud-*` DOM and CSS. The
  CSS is byte-identical to its source copy with SHA-256
  `EE4F99F2FC721A78989D2F097D4168EF0D8E235D780074636A53746D53667FDC`.
  Provisioning remains disabled and no control-ownership UI was introduced.
- Recording transcription and single-frame/continuous screen context now use
  the existing original controls. Media requests are size/type bounded,
  credentials remain process-only, delayed recorder finalization cannot consume
  a later session, and stop/dispose paths release every media track and timer.
- Fresh SillyTavern acceptance exposed a quiet SSE response whose headers were
  not sent until data arrived. The backend now flushes stream headers
  immediately, with a route regression test covering the idle-stream case.
- The reply-reading switch now reaches the runtime and cancels a pending
  utterance when disabled. The Tavern HUD clears stale monitor data after SSE
  failure, escalates an offline fixed-device channel stop to all-stop, and
  makes the original outer total-control button stop all devices whenever any
  channel is enabled; no visible DOM or CSS structure changed.
- Proxy security assertions now execute real HTTP behavior: request data cannot
  redirect the fixed loopback upstream, browser authentication/CSRF headers do
  not leave SillyTavern, encoded path escapes are rejected before the backend,
  and the SillyTavern CSRF gate runs before proxying.

### Final Evidence

- 202 automated tests passed: backend 102, frontend 35, plugin 24, installer 7,
  Electron 19 and delivery 15.
- The official production lockfile audit returned zero vulnerabilities through
  the process-only `127.0.0.1:7990` proxy. The direct request timed out over
  IPv6 and a non-lockfile request returned npm's `Invalid package tree` 400;
  neither failed attempt is treated as a vulnerability result.
- Dual-theme 320/375/768/1024/1440/1920 browser renders, browser speech, a
  fresh SillyTavern `1.18.0` HUD run and a live official DeepSeek response
  passed without exposing the provider key or issuing device output.
- The Fresh SillyTavern run used a clean `1.18.0` tree, matched installed plugin
  hashes to the canonical source and returned 200 for all four plugin GET
  routes. The stable observation window had no plugin POST, plugin HTTP error,
  page error, console error or failed plugin request.
- A later nine-stage joint E2E used Fresh SillyTavern `1.18.0`, the rebuilt
  unpacked Electron through CDP `9222`, and an isolated virtual main client.
  Both consumers saw the same devices; strength reached `12` and auto-stopped;
  Tavern reached `shock=1, voltage=5` and auto-stopped; forced Electron exit
  triggered lease-expiry all-stop; restart restored both paths; final explicit
  stop and graceful exit left all output fields at zero.
- `npm run verify:delivery:full` rebuilt and scanned both Windows artifacts.
  The final NSIS installer is 96,082,826 bytes with SHA-256
  `CFCC0FB91E4F7538ED3EE0E0365074A1DC463339429ACFAC17130FF2208DACB0`.
- The final NSIS artifact installed into an empty path, launched its real
  Electron renderer/backend against an explicitly unreachable target, exposed
  a healthy offline UI and visible emergency stop, and was inspected through
  CDP `9222` using the main-client Electron debug procedure. Its original
  compact/roomy layouts measured `364/390px`; the final state had no overflow,
  clipping or control overlap. It exited normally and uninstalled without
  leaving its process, listener, registry entries, shortcuts, install path or
  APPDATA.
- Independent specification, repository-standards and UI-parity rechecks found
  the delayed recorder-finalization race and stale top-level screen/VIEW state;
  both were corrected and retested. The final credential scan, package-boundary
  verifier, JavaScript syntax pass and staged/unstaged diff checks found no
  remaining high-severity issue.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Persona/context, eight games, recording, screen context and original VIEW behavior are covered by focused tests |
| Safety | improved | In-flight output fencing, stop escalation, watchdog expiry and final virtual-device readback all end at zero |
| Evidence integrity | improved | Exact counts, hashes, expected offline errors and unclaimed live-provider/hardware gaps are recorded separately |
| Installation | improved | Current-hash NSIS passed empty-path install, CDP inspection, graceful quit and clean uninstall |
| Compatibility | improved | Main-client HTTP/SSE seam and SillyTavern `1.18.0` routes/HUD remain compatible |
| UX | unchanged | Original pet/HUD structure, labels, dimensions and stylesheet are retained; restored controls reuse those surfaces |
| Performance | unknown | Media sizes and intervals are bounded, but no long-duration continuous-screen soak was run |
| Maintainability | improved | Device transport remains behind one client and plugin delivery has one canonical source |
| Observability | improved | Structured provider, watchdog, stop and proxy failures are exposed without secret values |
| Security | improved | Process-only keys, local-origin checks, permission restrictions, proxy header filtering and artifact scans pass |

### Residual And Rollback

No new hosted remote or release authorization exists, so P8 and deletion of the
old repository remain blocked. Provisioning stays deferred to the independent
control-panel interface. Live Groq transcription/vision, the interactive system
capture picker and a long-running screen-observation soak are not claimed; no
Groq process key was available in final acceptance. No physical-device claim is
made. Roll back this round to `725f836`; the repository-wide migration rollback
remains the annotated `xiaonian-client-migration-base-20260805` tag.

## 2026-08-06 Electron White-Screen Recovery Checkpoint

Base commit and rollback point: `316a52f` (`feat: complete xiaonian client
migration`). The existing runtime listeners on `8001`, `5278` and `3000` were
left untouched.

### Findings And Changes

- Electron can own `electron/main.js` without Node setting `require.main` to
  that module. Startup now also recognizes the Electron browser process.
- Development debugging flags are forwarded before the application path, so
  the documented remote-debugging port reaches Electron instead of being
  interpreted as an application argument.
- The desktop window is shown after its document loads and opens the original
  XiaoNian panel in the compact desktop dimensions.

### Evidence And Risk

- `mock-tested`: 21 Electron tests and 35 frontend tests passed, including the
  Electron bootstrap predicate, debug argument ordering, delayed window show,
  compact dimensions and original pet-layout contract.
- No physical-device output was requested or performed.
- Runtime screenshot acceptance is intentionally deferred to the next UI
  restoration round; this checkpoint protects the diagnosed startup fix from
  the broader page migration.

Rollback this checkpoint to `316a52f`.

## 2026-08-06 Reachable Legacy UI Restoration Round

Base commit and rollback point: `12568ba` (`checkpoint: fix electron startup
and inventory legacy ui`). The worktree was clean before this round.

### Latest Commit Risk Review

- The compact desktop window proves the pet panel can render, but it cannot
  contain the old full-width setup cockpit and control HUD.
- Copying `SetupAssistantView.vue` wholesale would reintroduce device,
  provisioning, installer and control-panel responsibilities that the new
  repository explicitly removed.
- Recreating visual controls without a working backend action could imply a
  device operation exists. Unsupported provisioning must remain explicit and
  disabled, while supported device/game controls use only relative XiaoNian
  APIs.
- The original pet and Tavern HUD already have acceptance evidence. New shell
  styles must not change their DOM, labels, dimensions or independent display
  preferences.

### Adversarial Checks For This Round

- Source inventory proves every currently reachable legacy view is represented
  and every permanently hidden/developer-only surface is intentionally excluded.
- First-run consent cannot be bypassed by the restored welcome flow; emergency
  stop remains visible from every product view.
- Offline, stale-device, unsafe-watchdog and unavailable-provision states never
  expose an enabled nonzero action.
- Game adjustments use bounded values, stop is always available while running,
  and no restored control calls a control-panel URL directly.
- Electron and browser checks cover both themes, empty/error/long-text states,
  widths 320/375/768/1024/1440/1920, console errors, failed requests, overflow,
  clipping and overlap.

### Quality Dimensions Before Change

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | degraded | Most active legacy desktop views are absent from the new renderer |
| Safety | unchanged | Existing backend and STOP path remain authoritative |
| Evidence integrity | improved | A source-level 41-item embedded UI inventory and 26-item product inventory exist |
| Installation | unchanged | No package boundary change is planned |
| Compatibility | unchanged | Existing relative backend and Tavern route shapes remain |
| UX | degraded | Only the compact pet surface is currently reachable in Electron |
| Performance | unknown | The larger desktop shell has not been measured |
| Maintainability | improved | Restoration will use smaller components instead of the 13,850-line mixed source view |
| Observability | unchanged | Existing health, watchdog, audit and game state routes remain available |
| Security | unchanged | Renderer retains the relative API and isolated preload boundaries |

### Result And Evidence

- Restored all user-reachable interfaces listed in the source inventory while
  leaving permanently hidden duplicates, static orphan pages and the Gateway
  development console out of product navigation.
- The old setup welcome was run from `5278` and compared directly against the
  new Electron renderer. Desktop and `320px` now retain its double frame,
  atelier spacing, medallion/status object, editorial ribbon and full safety
  acknowledgement instead of a visual reinterpretation.
- Device Spirit, the six-region cockpit, four-step provisioning handoff,
  realtime HUD, three pressure plays, global pet and third-party bridge handoff
  are all reachable. Unsupported bridge/provision actions remain visibly
  disabled and do not emulate a device transport.
- Every frontend request remains relative `/api/*`; no BLE, BLUFI, MQTT broker,
  firmware, device registry, controller ownership or embedded control-panel
  source was added.
- `mock-tested`: `npm test` passed all 223 tests and `npm run build` passed.
  Electron CDP `9224` exercised both themes and widths
  `320/375/768/1024/1440/1920` with no horizontal overflow, console error or
  page exception. Reload-aborted requests were separated from application
  failures.
- The Electron shell now opens at `1180x800` and exposes only a fixed local
  Tavern launch IPC for `http://127.0.0.1:8001`; renderer input cannot redirect
  it. Existing services on `8001`, `5278` and `3000` remained running.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Every included legacy surface is reachable and backed by focused contracts |
| Safety | unchanged | Nonzero output still passes the scheduler, watchdog, explicit device and configured limits |
| Evidence integrity | improved | Source inventory, old/new screenshots, exact test counts and unclaimed hardware/install gaps are recorded |
| Installation | unchanged | Development Electron passed; a new NSIS fresh-install run is deferred to release packaging |
| Compatibility | improved | Relative XiaoNian APIs serve audit, game and provisioning-handoff state without changing the main client |
| UX | improved | Source hierarchy, copy, pet dimensions and welcome composition are restored across the required widths |
| Performance | unknown | Production build passes, but no long-duration desktop soak was run |
| Maintainability | improved | The 13,850-line mixed view is split into bounded product components |
| Observability | improved | Native audit and game state are visible in the cockpit and HUD |
| Security | unchanged | Isolated preload, fixed loopback launcher and device-transport boundary remain intact |

### Residual And Rollback

Provisioning and third-party real-device bridges still require main-client
interfaces. A new Windows artifact must pass the fresh-install gate before
release, and no physical-device claim is made. Roll back this round to
`12568ba`.

## 2026-08-10 Transparent Waveform Template Round

Base commit and rollback point: `6051a21` (`checkpoint: refine waveform
workbench mobile flow`). Current branch is `GDDZ`; inherited worktree state is
clean except untracked `tmp/`, which is ignored for this UI slice.

### Before Action

User-provided reference text reframes waveform presets as NLE-style transparent
engineering templates, not black-box play buttons and not a separate beginner
mode. The current workbench already has concrete device/time-window/channel
cards, direct current-value controls and per-track overrides, but
`arrangementPresets` still only changes device quantities. That silently
preserves the old false assumption that a "preset" is merely a device grouping
instead of a full timeline lesson containing device bindings, materials, starts,
loop durations, loop counts, countdown ownership and the selected editing
focus.

Baseline evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed; `node --test tests/frontend/waveformProjectDraft.test.mjs` passed 17
tests; `node --test tests/frontend/layout-contract.test.mjs` passed 31 tests.
No hardware output is authorized or attempted.

Design invocation evidence: `ui-ux-pro-max` `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md` were reread in
this round. Queries run: `desktop creative waveform timeline device workspace
glass direct manipulation` with design dials variance 8, motion 7, density 7;
`direct manipulation progressive disclosure current value timeline empty state
touch keyboard` in UX; and `computed v-for class binding accessible buttons
forms` for Vue. Selected rules are direct manipulation, progressive disclosure
without separate beginner/pro files, active state, helpful empty/template
states, visible focus, keyboard reachability, 44px touch targets, input labels
and Vue `computed` for derived state. Rejected rules are marketing-only single
CTA hero, hover-only primary disclosure, decorative animation, horizontal
gesture dependence, and raw professional parameters as the default surface.

Aceternity reference evidence: `npm run design:aceternity:list` showed 276
registry items. This round inspected `@aceternity/timeline`, `bento-grid`,
`file-upload`, `focus-cards`, `stateful-button` and `draggable-card`; prior
local evidence also notes an initial `shadcn search` invocation failed because
the query needed `-q`, and `empty-state-with-cards` was unauthorized. Adopted
principles are a task-bearing timeline/progress spine, bento-like density and
weight, material intake as a real shelf/drop zone concept, focus-card hierarchy
without hover-only dependence, stateful action feedback, and direct
drag/resize affordance with keyboard/button alternatives. Rejected are
React/Next/Tailwind/Motion imports, hover-only focus cards, 3D decorative
dragging, physics glare, component-gallery decoration and any control-center or
terminal-shaped duplication.

One-step horizon: add a small set of transparent project templates into the
existing waveform workbench, apply them to the authoritative `engineering`,
`fleet`, `linked`, `targets` and `trackCellOverrides` state, and prove the
generated `scene-project.v2` draft changes real concrete channel tracks.
Rollback is `git reset` forbidden; recover by reverting this checkpoint commit
or applying an inverse patch from `6051a21`.

Ten-step horizon: these templates become the bridge to combined material/file
intake, waveform thumbnails, output-free hold preview, undo/history, project
sharing, Tavern editor retirement and later physical binding. The risk is
creating yet another preset shelf that looks polished but bypasses the real
timeline or hides capability loss.

Hundred-step horizon: if templates become a separate schema or simplified file,
future cross-brand projects, migrations, user learning, marketplace sharing and
hardware safety evidence will fork. Keep one project truth source and treat
templates as state-writing examples, not a second product.

Counterfactual: if applying a template proves too aggressive and surprises
users by changing many fields at once, the design needs a preview/undo layer.
For this slice the mitigation is to keep templates output-free, visible,
descriptive, editable immediately after application and covered by tests that
inspect the resulting tracks rather than trusting labels.

Planned falsification tests: unit-level scene tests must prove a template-like
track edit alters DG-Lab and YCY EMS A/B channels independently without device
identifiers; layout contracts must reject device-only presets and require
transparent template wording/classes; browser verification must click a
template and observe changed material, countdown, selected track and virtual
preview state. Responsive visual acceptance remains blocked until the browser
matrix is rerun on the current production bundle.

### Result And Evidence

- `implemented`: replaced device-only `arrangementPresets` with transparent
  `projectTemplates` that write real fleet, engineering, linked device, target
  and per-track override state.
- `implemented`: `三设备错峰`, `灌肠 + 双主机` and `杯体 + 电击` now carry learning
  copy, waveform thumbnails, affected track chips, engineering defaults,
  concrete edits and selected-track focus.
- `implemented`: CUNZHI01 vibration uses the `M` channel label in visible
  timeline/template output instead of being confused with electrical `A/B`.
- `implemented`: the mobile timeline orders material shelf, ruler and first
  concrete lanes before the template shelf, keeping transparent templates
  available without pushing the first real channel below the STOP bar.
- `implemented`: mid-width CSS now stacks linked device editor bodies below
  `820px` and gives the safety-mode pill enough width, fixing the browser-
  found `520px` CUNZHI `+0.25s` off-screen and `640px` `不会启动设备` clipping
  regressions.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  31 tests and rejects old device-only arrangement classes/patterns.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed 18 tests, including transparent template edits becoming concrete
  DG-Lab, YCY EMS and CUNZHI tracks without physical identifiers.
- `implemented`: `npm run build` passed after the CSS/test updates.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed the
  production-browser matrix for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, `125%` zoom, keyboard order,
  transparent template application, JSON intake, CUNZHI fail-closed, candidate
  blocked state, output-free virtual preview start/stop and screenshot capture.
- `implemented`: `git diff --check` passed.

### Hostile Review

The first browser run caught a template-induced `320px` first-lane regression:
the template shelf pushed the first concrete channel below the mobile STOP bar.
The fix did not remove templates; it changed narrow-screen order so the first
real lane has priority. The second browser run caught a stale expectation:
DG-Lab V4 #1 has a `19.5 秒` window after the template because B starts at
`1.5s` and loops `3s x6`; the test was corrected to the real state. Later
continuous-resize passes caught `520px` CUNZHI stepper overflow and `640px`
safety-mode clipping, both fixed with targeted responsive CSS rather than
loosening the checker.

This is still focused UI/workflow evidence, not final product acceptance.
Templates are state-writing examples, but they do not yet provide preview,
undo, versioning, sharing, migration, waveform thumbnails with real data,
output-free hold preview, sortable material management, richer multi-clip
editing, drift/readback recovery, packaged native evidence, low-end
performance, real-user acceptance or physical hardware binding. No hardware
output was authorized or touched; hardware evidence remains `blocked`.

Quality dimension assessment: functionality `improved` for transparent
template fill and same-source editing; safety `unchanged` because all flows are
output-free preview; evidence integrity `improved` because static, model and
browser tests now falsify stale labels, stale counts, mobile first-viewport
regressions and responsive clipping; installation `unchanged`; compatibility
`unchanged`; UX `improved` for this slice but final user acceptance remains
`blocked`; performance `unknown` beyond browser matrix and CSS-only responsive
checks; maintainability `improved` by removing device-only preset drift;
observability `improved` through browser evidence output; security `unchanged`.
## 2026-08-10 Timeline Direct-Manipulation Correction Round

Base commit and rollback point: `f066dbf` (`checkpoint: add direct material
reorder`). Current branch is `GDDZ`; inherited worktree is clean except the
unrelated untracked `tmp/` directory, which is not part of this UI slice.

### Before Action

User review identified another instance of the same UI failure class: a
timeline/space operation was still exposed as manual forward/backward-style
buttons. The current production workbench already supports dragging the
selected clip body to move start time and dragging visible start/end handles to
resize duration, but the selected clip detail still shows `片段动作` with
`提前 0.5s`, `后移 0.5s`, `缩短 0.5s` and `拉长 0.5s`. Even though that drawer is
described as auxiliary, it visually trains the user to operate the timeline by
button nudging rather than by direct manipulation plus current-value editing.

Latest-commit risk review: `f066dbf` correctly removed `前移`/`后移` from
material-card ordering and replaced it with direct drag reorder, but its
adjacent lesson was not generalized to selected timeline clips. The remaining
clip action drawer can silently recreate the rejected backend/control-panel
mental model inside the workbench. Tests currently require those button labels,
so green checks can preserve the defect unless the contract is rewritten.

Baseline evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed. `git status --short --branch` reports `## GDDZ` and only `?? tmp/`.
No hardware output is authorized or attempted; this change remains output-free
UI/workflow work.

Design invocation evidence: `ui-ux-pro-max` `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md` were reread in
this round. Queries run: `visual direct manipulation timeline drag reorder
current-value controls` in UX, `drag keyboard alternative accessibility
timeline` in UX, `animation accessibility z-index loading` in UX,
`creative tool timeline waveform direct manipulation dashboard` with design
dials variance 8, motion 7, density 7, and `vue direct manipulation drag
keyboard responsive` for the Vue stack. Selected rules are direct manipulation
as primary interaction, visible focus, keyboard alternatives, no hover-only
functionality, current page/section state, current-value inputs with labels,
reduced motion and 150-300ms cause-effect motion. Rejected rules are marketing
single-CTA hero, decorative parallax/marquee, hover-only disclosure, raw
professional parameter tables, and button-only nudges as the ordinary timeline
workflow.

Aceternity reference evidence: `npm run design:aceternity:list -- --offset 0`,
`--offset 100` and `--offset 200` again showed the 276-item registry breadth.
Focused references viewed in this round: `@aceternity/draggable-card`,
`@aceternity/timeline` and `@aceternity/stateful-button`. Adopted principles are
visible drag affordance, spatial continuity, timeline progress spine and
stateful feedback. Adapted principles are light signal feedback and focus
emphasis translated into existing Vue/CSS. Rejected parts are React/Tailwind/
Motion imports, 3D glare, physics card flicking, scroll-driven marketing
timeline, infinite loader motion and any component-gallery or hover-only
interaction.

One-step horizon: remove the visible `片段动作` nudge palette from the selected
clip detail, rename that area to a true start preset library, keep direct
typing/micro-adjustment on the outer `当前起点` control, and preserve drag/resize
handles plus keyboard-accessible inputs. Rollback uses the `f066dbf` checkpoint
or an inverse patch; destructive rollback is not allowed.

Ten-step horizon: this prevents the next wave of fixes from adding more
detached buttons for duration, loop, countdown and channel assignment. It also
keeps future undo/history and multi-clip editing anchored to one visual
timeline instead of scattered controls.

Hundred-step horizon: if button-nudge UI remains accepted, later brand adapters,
scene templates, touch devices and packaged native surfaces will inherit a
non-visual editing model that scales poorly to many devices/channels. Direct
timeline manipulation must become the durable workbench language, while
keyboard and exact numeric input stay as accessibility and precision paths.

Counterfactual: some users may still need small deterministic adjustments. The
preferred design could be wrong if removing all visible nudge affordance makes
precision editing undiscoverable. Mitigation for this slice is not to remove
precision editing: the outer current-value controls still support direct typing
and micro-adjust buttons, and the preset drawer keeps selectable/addable/
removable start values without presenting move/resize buttons as the mental
model.

Planned falsification tests: static layout contracts must reject `片段动作`,
`提前 0.5s`, `后移 0.5s`, `缩短 0.5s` and `拉长 0.5s`; require a start preset
library instead; and continue requiring visible clip body drag plus start/end
handles. Browser verification must select a real YCY EMS B clip, edit start by
direct input, open the start preset library, verify the rejected button labels
are absent, add/remove the current start preset, and still prove clip body drag
and end-handle resize update the same selected-track editor. Visual acceptance
remains focused `mock-tested`, not final real-user acceptance.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` removes the selected-clip `片段动作`
  drawer and its `提前 0.5s` / `后移 0.5s` / `缩短 0.5s` / `拉长 0.5s`
  button palette from the ordinary timeline workflow.
- `implemented`: the selected clip detail is now a `片段起点当前值控件` with
  direct typing, `+/-0.25s` precision adjustment and explicit copy telling the
  user to drag the clip body for start time and drag the two visible handles for
  duration.
- `implemented`: the drawer that remains is renamed to `起点档位库`; it stores,
  selects and removes common start values only, so it no longer disguises
  movement and resize as command buttons.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  31 tests and now rejects the old action drawer class, the four rejected
  labels and the old fixed quad button grid while requiring the start preset
  drawer and direct-manipulation wording.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed 18 tests, proving the UI wording/contract change did not remove the
  underlying scene v2, per-device or per-channel draft semantics.
- `implemented`: `npm run build` passed for the current production frontend.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed on the
  current production bundle for widths `320/375/768/1024/1440/1920`, light and
  dark themes, `library/dglab/ycy` sources, continuous `320..1920` resize,
  `125%` zoom, keyboard order, JSON intake, CUNZHI fail-closed control,
  candidate blocked state, device/channel visualization, transparent project
  templates and screenshots. It specifically selects a YCY EMS B clip, edits
  the start by direct input, opens `起点档位库`, verifies the rejected button
  labels are absent, adds the current start to the preset cloud, then proves
  clip body drag and end-handle resize update the same selected-track editor.
- `implemented`: `git diff --check` passed before the ledger closeout and was
  rerun after this documentation update before checkpoint.

### Hostile Review

The direct-manipulation defect is broader than the exact labels removed here.
This slice closes the visible selected-clip nudge palette, and earlier focused
tests already reject material-card `前移` / `后移` order buttons. The remaining
accepted precision paths are intentionally different: the outer current-value
input and `+/-0.25s` buttons edit the numeric value in place, while the visual
track remains the primary model. That tradeoff is acceptable for this slice
because it preserves keyboard/precision access without teaching users that time
is mainly edited through detached movement commands.

Residual risk remains: the current workbench still needs richer multi-clip
drag/resize/copy, undo/history, persistent material records, better
waveform-thumbnail data, real hold/hover preview, packaged native evidence,
low-end performance evidence and real-user approval. No physical device output
was authorized or touched, so all hardware dispatch, readback, drift,
disconnect and final-zero evidence remains `blocked`.

Quality dimension assessment: functionality `improved` for timeline editing
because visible clip movement now matches the spatial model; safety
`unchanged` because this is output-free UI and preview evidence only; evidence
integrity `improved` because static and browser tests now fail if the rejected
nudge palette returns; installation `unchanged`; compatibility `unchanged`; UX
`improved` for this defect class but overall product acceptance remains
`blocked`; performance `unchanged` beyond the browser matrix; maintainability
`improved` by removing a duplicate action drawer class and stale quad-grid
contract; observability `improved` through browser screenshots and explicit
matrix output; security `unchanged`.

## 2026-08-10 Scrubbable Current-Value Controls Round

Base commit and rollback point: `71c4303` (`checkpoint: remove timeline nudge
palette`). Current branch is `GDDZ`; inherited worktree is clean except the
unrelated untracked `tmp/` directory, which remains outside this slice.

### Before Action

User review identified that removing literal `前移` / `后移` / `片段动作` labels
was not enough. The production workbench still presents many visible
`-0.25s` / `+0.25s`, `-5` / `+5`, `-1` / `+1` and `-5s` / `+5s` buttons in
time, loop, countdown and actuator current-value controls. These buttons are
technically micro-adjustment paths, but visually they still teach a remote-
control model for time and space: the user presses forward/back-style buttons
instead of dragging a visible value, clip, handle or track.

Latest-commit risk review: `71c4303` correctly removed the selected-clip nudge
palette and preserved direct clip drag/resize plus exact input. Its residual
risk is that the same mental model survived one layer down inside `value-
stepper` and `lane-stepper` controls. Existing tests even require button-shaped
steppers, so a green suite can preserve the UX defect unless the contract is
changed.

Baseline evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed. `git status --short --branch` reports `## GDDZ` and only `?? tmp/`.
No physical device output is authorized or attempted; this is output-free UI
and workflow evidence.

Design invocation evidence: `ui-ux-pro-max` `SKILL.md`,
`references/quick-reference.md` and `references/pro-rules.md` were reread.
Queries run this round: `direct manipulation timeline drag resize current value
keyboard alternatives` in UX, `creative waveform scene editor direct
manipulation workspace` with design dials variance 8 / motion 7 / density 7,
and `vue drag resize accessible keyboard timeline` for the Vue stack. Selected
rules are direct manipulation first, visible focus, keyboard alternatives,
current value labels, no hover-only primary paths, no horizontal gesture
conflicts, 150-300ms cause-effect motion and reduced-motion support. Rejected
rules are marketing single-CTA layout, purple/cyber default skin, decorative
parallax/marquee, hover-only discovery and raw numeric/button panels as the
ordinary workflow.

Aceternity reference evidence: `@aceternity/timeline`, `@aceternity/draggable-card`
and `@aceternity/resizable-navbar` were viewed in this round. Adopted
principles are progress spines, spatial continuity, visible drag affordance
and sticky/current-state feedback. Adapted principles are signal-line emphasis
and soft focus treatment translated into Vue/CSS. Rejected parts are React,
Tailwind, Motion imports, scroll-driven marketing timeline, 3D glare, physics
flicking, min-width navbar assumptions and hover-only nav state. Two attempted
`shadcn search @aceternity timeline/drag` invocations failed because the CLI
interpreted the query as a registry namespace; those failures are recorded as
tooling evidence, not treated as successful library research.

One-step horizon: replace visible plus/minus stepper buttons in the workbench's
time/loop/current-value controls with scrubbable value rails (`range`) plus the
existing direct numeric input. Keep preset drawers as libraries for selecting,
adding and removing common values. Rollback is the `71c4303` checkpoint or an
inverse patch; destructive rollback is forbidden.

Ten-step horizon: if this works, future device/channel, material, waveform and
countdown editing can use one vocabulary: drag the object, scrub the visible
value rail, type exact numbers, then optionally use a preset library. If this
is not corrected, later multi-clip, undo/history and cross-brand adapters will
inherit button piles and the "water more/add flour" cycle.

Hundred-step horizon: mature waveform/scenes, native desktop, touch surfaces,
assistive keyboard paths and future mobile/embedded clients all need one
portable interaction grammar. A button-nudge grammar scales poorly to dozens
of devices and channels; a direct/scrubbable grammar can be adapted to mouse,
touch, keyboard and accessibility APIs.

Counterfactual: the preferred design could be wrong if removing visible
micro-adjust buttons makes precision editing less discoverable. The mitigation
is to keep direct numeric input always visible, keep `step` attributes for
keyboard arrow adjustment inside the input, keep preset libraries visible on
demand, and keep clip drag/resize as the primary spatial model. This slice
does not remove keyboard precision; it removes the button-remote presentation.

Planned falsification tests: static contracts must reject ordinary
`scene-project__value-stepper` / `scene-project__lane-stepper` buttons and
require `input type="range"` inside those controls. Browser verification must
drag or set the range for strength, speed, selected track duration/start,
inline lane duration/start, loop and countdown, then observe the same state
summary and selected-track editor update. The old rejected labels remain
forbidden. Visual acceptance remains focused `mock-tested`, not final real-user
approval.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` removes visible plus/minus button
  steppers from ordinary current-value controls. Timeline lane duration, loop
  count and start; selected-track duration, loop and start; global strength,
  speed, loop, loop duration and countdown; YCY cup duration and A/B/C motors;
  YCY enema duration; and CUNZHI01 vibration strength/duration now expose a
  scrubbable `range` plus the always-visible direct numeric input. Preset
  drawers still contain command buttons for adding/removing/selecting common
  values, because those are discrete library-management actions rather than
  spatial/time movement.
- `implemented`: stale adjustment helpers including `adjustTimelineCell`,
  `adjustTrackCellMilliseconds`, `adjustTrackCellLoopCount`,
  `adjustEngineeringMilliseconds`, `adjustEngineeringCount`,
  `adjustEngineeringPercent`, `adjustLinkedDurationMilliseconds`,
  `adjustCupChannelPercent` and `adjustCunzhiMotionPercent` were removed so
  the template cannot silently reintroduce the button-remote model through old
  functions.
- `implemented`: `workspace.css` now styles value/lane controls as a two-part
  scrubbable rail plus numeric-current-value input, keeps visible focus rings
  on range controls and removes stepper-button styling from those containers.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  with static contracts requiring `.scene-project__value-range` and
  `.scene-project__lane-range`, rejecting buttons inside
  `.scene-project__value-stepper` / `.scene-project__lane-stepper`, rejecting
  delayed `change`-only submission and preserving preset drawers as libraries.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed, preserving the output-free `xiaonian.scene-project.v2` draft model.
- `implemented`: `npm run build` passed with the current Vue/Electron frontend
  bundle.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed on the
  current production build for `320/375/768/1024/1440/1920`, light/dark,
  `library/dglab/ycy`, continuous `320..1920`, 125% zoom, keyboard order,
  material drag reorder, device bus/channel visualization, direct clip
  drag/resize, range-driven global strength, inline lane duration/loop/start,
  YCY cup motor value, direct number editing, preset libraries, JSON intake,
  CUNZHI fail-closed state, blocked candidate generation and output-free
  virtual preview. The first two browser reruns caught test expectation drift:
  the UI correctly preserved exact `2.75 秒` and `0.75 秒` values instead of
  rounding them to coarser labels, so the verifier was corrected to protect
  exact current-value display.

### Hostile Review

This fixes the reported defect class for ordinary current-value controls, but
it is not final acceptance of the whole waveform workbench. Range controls are
still a transition layer; richer direct timeline drawing, multi-clip
selection/copy, full material-library persistence, undo/history, native
packaged evidence, low-resource evidence and real-user review remain
`blocked`. This slice deliberately leaves command buttons in preset drawers,
material management, device add/remove, play/stop and safety flows because
those are discrete actions. If a future surface uses visible plus/minus buttons
as the primary way to move, resize or tune time/space/continuous values, it
regresses this acceptance gate.

Quality dimension assessment: functionality `improved` for continuous
time/value editing without feature reduction; safety `unchanged` because the
work is output-free UI and uses no device transport; evidence integrity
`improved` because static and browser tests now fail if button-remote steppers
return; installation `unchanged`; compatibility `unchanged`; UX `improved` for
the reported interaction grammar but final product taste remains `blocked`;
performance `unchanged` beyond production browser checks; maintainability
`improved` by deleting stale adjustment functions; observability `improved`
through current-browser screenshots and matrix output; security `unchanged`.

## 2026-08-11 Compact Waveform Pool Default Round

Base commit and rollback point: `8f44fb2` (`checkpoint: replace value nudge
buttons with scrubbable controls`). Current branch is `GDDZ`; inherited
worktree is clean except unrelated untracked `tmp/`, which remains outside this
slice.

### Before Action

User review clarified a new defect in the visible waveform workspace: the
default material area still behaves like a large management surface, while a
collapsed summary that only shows a count would be equally wrong. In the user's
model, "素材" is not a separate product object; it is the waveform pool. Before
the user explicitly expands it, it should appear as a compact visual strip of
mini waveform cards, each retaining concrete useful parameters: thumbnail,
name, source, body-feel, duration/sample quality and current-track assignment.
Full import/record/preview/reorder/hide/restore management belongs behind an
intentional expansion, not in the default main canvas.

Latest-commit risk review: `8f44fb2` correctly removed ordinary button-nudge
value editing, but the screenshot after that commit still shows the waveform
pool occupying too much task space by default. Existing tests require
production material cards and can pass even when the default screen gives the
resource pool too much visual priority. A green browser matrix therefore does
not prove the user-facing information hierarchy is right.

Baseline evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed. `git status --short --branch` reports `## GDDZ` and only `?? tmp/`.
`npm run build && npm run verify:waveform-workspace:browser` passed before this
round and regenerated current screenshots, revealing the hierarchy problem.
No physical device output is authorized or attempted.

Design invocation evidence: `ui-ux-pro-max` `SKILL.md` and
`references/quick-reference.md` were reread. The query `waveform library
collapsible resource rail direct manipulation workspace` returned 0 results,
so it is not treated as evidence. A broader query
`progressive disclosure cards focus states responsive accessibility` returned
focus-state, hover/active-state, loading/empty-state and horizontal-scroll
rules. A design-system query for `desktop tool material library timeline
workbench dense progressive disclosure` returned a funnel/progressive-
disclosure direction but also mismatched parallax, pink/purple dark marketing
and Roboto suggestions. Selected rules are progressive disclosure, visual
cards, focus states, no horizontal scroll, no hover-only primary path,
responsive content priority and preserving current values on the visible
surface. Rejected rules are marketing funnel flow as product IA, parallax,
purple/pink cyber palette, Roboto reset and large narrative hero displacement.

Aceternity reference evidence: `shadcn list @aceternity --offset 0` confirmed
276 items; this round viewed `@aceternity/file-upload`,
`@aceternity/timeline`, `@aceternity/focus-cards`,
`@aceternity/draggable-card`, `@aceternity/stateful-button`,
`@aceternity/tabs` and `@aceternity/background-lines`. Adopted principles are
friendly file intake, compact cards that reveal metadata, active/focused card
emphasis, timeline continuity, visible drag handles, stateful command feedback
and subtle signal ambience. Adapted principles are translated into Vue/CSS mini
waveform cards and an explicit details expansion. Rejected parts are React,
Tailwind, Motion, Radix, react-dropzone, hover-only reveal, 3D glare, fling
physics, infinite animated background lines, tab stacking as hidden navigation
and component-gallery surfaces.

One-step horizon: make the default waveform pool a compact mini-card strip and
move full material management into a default-closed details layer. Rollback is
the `8f44fb2` checkpoint or an inverse patch; destructive rollback is
forbidden.

Ten-step horizon: if this works, imported/generated/favorited records can join
the same compact strip without taking over the timeline, while full library
management remains reachable at the point of action. If not corrected, later
multi-clip editing will keep fighting the waveform pool for primary space.

Hundred-step horizon: future mobile, embedded and native clients need a
portable way to show many waveforms without creating a management page or
reducing capability. A mini-card filmstrip can scale across devices; a large
default management board cannot.

Counterfactual: the preferred design could be wrong if hiding management
controls makes users think import/record/sort are missing. The mitigation is
that default mini cards still show concrete parameters and the expansion is a
visible labeled control (`展开波形池`) next to the cards, with source-adapter
actions inside the same surface rather than in another page.

Planned falsification tests: static contracts must require the default
`.scene-project__material-mini-rail`, `.scene-project__material-mini-card` and
default-closed `.scene-project__material-drawer`; reject a default-open
material drawer and reject hiding all non-selected mini cards on phone. Browser
verification must prove multiple mini cards are visible before expansion,
their text contains body-feel/duration/quality/current-track semantics, the
expanded drawer then exposes drag reorder, preview lock, hide/restore and
source adapters, and mobile keeps mini cards plus the first concrete timeline
lane visible. Visual acceptance remains focused `mock-tested`, not final user
approval.

### Result And Evidence

- `implemented`: `SceneProjectPanel.vue` changes the default material region
  from a large management board to a compact `波形池` mini-card strip. Each mini
  card keeps a waveform thumbnail, title, current assignment action and a short
  parameter line such as body-feel, duration and sample density. The full card
  rail, drag reorder, preview lock, hide and restore controls now live inside a
  default-closed `展开波形池` details layer.
- `implemented`: the copy now treats DG-Lab Pulse as `导入文件`, YCY as
  `录制动作`, and the visible side editor changes the generic `素材` legend into
  track-aware labels such as `电刺激波形`, `杯体动作`, `泵体动作` and `震动曲线`.
  This prevents YCY cup/enema and CUNZHI non-electrical tracks from pretending
  to use the same electrical waveform material model.
- `implemented`: the production template set adds `多主机同台`, modeling two
  DG-Lab hosts, one YCY EMS, one YCY cup and one CUNZHI01 on one timeline. The
  text explicitly separates brand, category, instance and channel layers and
  records CUNZHI01 as an independent brand.
- `implemented`: `WorkspaceView.vue`, `LinkTab.vue`, `runtime.mjs`,
  `waveformProjectDraft.mjs`, focused CSS, browser verification and layout/
  runtime tests were updated so `预演` wording becomes output-free `编排检查`
  rather than implying real-device rehearsal.
- `implemented`: mobile waveform-pool controls keep 44px click/touch targets
  for `展开波形池` and `波形库/导入文件/录制动作` without sacrificing first-lane
  visibility. A first attempt restored 44px heights but the browser verifier
  caught `320px light library first timeline lane must be visible`; the final
  CSS places the drawer summary and source adapters on the same mobile control
  row instead of shrinking hit targets.
- `mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
  31 tests, including static guards for the default mini rail, mini cards,
  closed drawer, no `Pulse/JSON` source wording, no visible button-operated
  timeline/value steppers and no old standalone matrix/control-center returns.
- `mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs`
  passed 18 tests, preserving the scene v2 schema, typed actuator tracks,
  concrete channel edits, transparent templates and fail-closed missing-source
  behavior.
- `mock-tested`: `node --test tests/frontend/runtime.test.mjs` passed 22 tests,
  including scene project preview ownership, stale preview cleanup and sibling
  replay blocking under the renamed `编排检查` flow.
- `implemented`: `npm run build` passed for the current production bundle, and
  `git diff --check` passed before documentation closeout.
- `mock-tested`: `npm run verify:waveform-workspace:browser` passed on the
  freshly built production bundle for widths `320/375/768/1024/1440/1920`,
  light/dark themes, `library/dglab/ycy` sources, continuous `320..1920` resize,
  `125%` zoom, keyboard order, plan-only compilation, JSON intake, CUNZHI
  fail-closed, candidate generation blocked, device bus/channel visualization,
  transparent templates, compact mini-card default, expanded material drawer,
  44px mobile pool/source controls, drag reorder, preview lock, hide/restore
  and output-free virtual start/stop/final-zero checks.
- `implemented`: global sibling scan covered `DesktopShell.vue`,
  `WorkspaceView.vue`, `SettingsView.vue`, `DeviceControlCenter.vue`, `LinkTab`,
  `WaveformStudio`, `DglabPulseReplayStudio`, `YcyReplayStudio`, project
  roadmaps, verification matrix and design-system master using `rg` for
  `控制中心`, `图库`, `Pulse/JSON`, `Pulse 文件`, `片段动作`, `前移`, `后移`,
  `缩短`, `拉长`, `高级判断` and related wording. The scan found no active
  top-level control-center route or `图库`/`Pulse/JSON` production label, but
  it did identify next-round design risks listed below.

### Hostile Review

The compact `波形池` is an improvement, not final visual acceptance. It reduces
the default management-board weight and keeps useful parameters visible, but it
does not complete persistent imported/generated/favorited records, true
hold/hover output-free preview behavior, full multi-clip timeline drawing,
timeline copy/undo/history, richer per-device/per-channel material assignment,
native packaged evidence, low-resource evidence, real-user approval or physical
binding. No hardware output was authorized or touched.

The global scan found adjacent design debt rather than a release blocker for
this slice. `DeviceControlCenter.vue` is correctly limited to Settings and
Diagnostics, but its diagnostic sampling still exposes raw millisecond presets
instead of a user-facing active-low-latency/idle-power strategy. `WorkspaceView`
still contains source adapter panels for `WaveformStudio`,
`DglabPulseReplayStudio` and `YcyReplayStudio`; they are acceptable only as
input adapters and remain a regression risk if they grow back into duplicate
playback studios. The 768px dark screenshot shows the global advanced-judgment
strip becoming visually heavy with `链路` and `记录` rows; it needs a later
global-strip layout audit so status stays available without consuming the task
canvas. The 320px screenshot is improved but still dense; it proves the current
slice can keep touch targets and first-lane visibility together, not that the
mobile workbench is final. The pet, conversation, gameplay, role, voice, screen
and feedback surfaces were not visually revalidated in this round, so their
product-depth review remains `blocked`.

Quality dimension assessment: functionality `improved` for waveform-pool
default hierarchy, track-aware material wording and multi-host template
coverage; safety `unchanged` because the slice remains output-free and touches
no scheduler or physical transport; evidence integrity `improved` because
production-browser verification and sibling scans guard against stale dist and
source-shaped duplicate labels; installation `unchanged`; compatibility
`unchanged`; UX `improved` for the specific default-shelf problem while final
one-page product taste remains `blocked`; performance `unknown` beyond focused
browser checks; maintainability `improved` through localized CSS/contracts;
observability `improved` through current screenshots and explicit matrix
output; security `unchanged`.

## 2026-08-11 Global Strip And Sampling Policy Round

Base commit and rollback point: `8c79c5b` (`checkpoint: compact waveform pool
and global UI audit`). Current branch is `GDDZ`; inherited worktree is clean
except unrelated untracked `tmp/`, which remains outside this slice.

### Before Action

User asked whether the design work should read global files and proactively
find other places that need redesign instead of waiting for another screenshot.
The global audit confirmed two adjacent P0/P1 UI debt items already named in
durable docs: the `全局高级判断与快捷控制` strip gets too thick around tablet
widths, and `设置 / 高级诊断` still exposes raw `250/500/1000/2000ms` sampling
buttons as ordinary UX. The false assumption is that status availability can be
preserved by giving every status equal tile weight, and that diagnostic power
means showing protocol numbers as first-class buttons. Both conflict with the
user-approved rule that ordinary surfaces express intent while keeping
professional values as translation/evidence.

Latest-commit risk review: `8c79c5b` improved the waveform pool but explicitly
left global-strip density and diagnostic sampling policy as next-round debt.
Its green browser matrix proves the waveform rail and phone status rail, but
can still pass when `768px` status projection consumes too much vertical space
or diagnostics ask users to choose unexplained millisecond presets.

Baseline evidence for this round: `node /Users/apple/.agent/verify-entrypoints.js`
passed. `git status --short --branch` reports `## GDDZ` and only `?? tmp/`.
No physical device output is authorized or attempted.

Design invocation evidence: `ui-ux-pro-max` `SKILL.md`,
`references/pro-rules.md` and `references/quick-reference.md` were reread. The
design-system query `desktop companion waveform workbench status strip
contextual controls` with high variance/density returned a real-time operations
landing/Bento direction plus mismatched red/blue palette, Orbitron/JetBrains
cyber typography and landing-page CTA framing. Selected rules are Bento-style
parent/child hierarchy, visible system status, horizontal-scroll avoidance,
breakpoint testing, touch-friendly controls, focus states, concise stateful
command feedback and 150-300ms motion. Rejected rules are marketing landing
sections, cyber typography as product default, raw color replacement, parallax
and any layout that hides STOP/status/repair.

Aceternity reference evidence: `shadcn list @aceternity --offset 0/100/200`
confirmed 276 items. Focused views succeeded for `@aceternity/stateful-button`,
`@aceternity/bento-grid`, `@aceternity/tabs`, `@aceternity/floating-dock`,
`@aceternity/sticky-banner` and `@aceternity/resizable-navbar`; views for
`@aceternity/dynamic-island` and `@aceternity/uptime-status-illustration`
required registry authorization and are therefore recorded only as list-level
reference names, not source evidence. Adopted principles are compact status
capsules, stateful button feedback, Bento hierarchy and sticky but not bulky
status projection. Adapted principles become Vue/CSS grid and intent buttons.
Rejected parts are React/Tailwind/Motion/Radix code, hover-only dock labels,
scroll-hide status bars, fixed `minWidth:800px`, marketing nav behavior,
terminal blocks, marquees, shaders and any login/landing components.

One-step horizon: convert diagnostic sampling from raw millisecond buttons to
intent policies and tighten the tablet global strip without hiding STOP,
device, output, safety, model, chain or command-record state. Rollback is an
inverse patch or the `8c79c5b` checkpoint; no destructive rollback.

Ten-step horizon: if this works, later Settings and Workspace surfaces can use
the same pattern: user intent first, numeric protocol translation second. If it
does not, future modules will keep cycling between too many buttons and hidden
expert drawers.

Hundred-step horizon: desktop, mobile and embedded clients need a portable
status/repair grammar that remains compact while preserving safety truth.
Keeping equal-weight raw status tiles would not scale to more devices,
providers, models and permissions.

Counterfactual: the preferred design could be wrong if compacting the strip
hides contextual repair or if intent labels make diagnostics feel less precise.
The mitigation is to keep every critical status button visible in the strip,
keep the exact `ms` value as secondary diagnostic translation, and keep
diagnostic policy controls inside `高级诊断` rather than ordinary task surfaces.

Planned falsification tests: static contracts must reject the old raw
`v-for="preset in [250, 500, 1000, 2000]"` sampling buttons and require
intent-labeled sampling policies. CSS/static tests must require the tablet
global strip to use a compact one-row projection and preserve `链路`/`记录` as
visible actions above phone widths. Browser verification must measure `768px`
global strip height and continue checking text fit, phone compactness and first
timeline lane visibility. Visual acceptance remains focused `mock-tested`, not
final real-user approval.

## 2026-08-11 Global Object-First Rule Reflection

Base commit and rollback point: `8c79c5b` (`checkpoint: compact waveform pool
and global UI audit`). Current branch is `GDDZ`. The worktree already contains
uncommitted UI and documentation changes from the active design round; this
reflection slice does not touch physical transport, scheduler output, secrets,
credentials or the untracked `tmp/` directory.

### Before Action

User correction: the problem is not only that one XiaoNian surface looks bad;
the deeper failure class is that the agent can still flatten rich user objects
into implementation rows, call the wrong thing by the wrong noun, collapse
controls into count-only summaries, expand into huge detached boards, and wait
for the user to identify the next sibling case. This must be repaired in
global rules and reusable templates, not only in the current Vue component.

Latest-commit risk review: `8c79c5b` and the inherited follow-up work improved
the compact waveform pool and adjacent UI contracts, but a future agent could
still reproduce the same mistake in another project because the global files
did not yet explicitly say that complex workspaces must preserve parent
objects, child capabilities, multiple instances, variants/generations,
current-value controls and adapter boundaries. A production UI test can catch
one surface; it does not teach the next project unless the rule is global.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed.
Read `/Users/apple/.agent/DEVELOPMENT.md`, `/Users/apple/.codex/AGENTS.md`,
`/Users/apple/AGENTS.md`, `/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md`,
project `AGENTS.md`, the GDDZ complete requirements charter, managed ledger,
quality ledger and verification matrix.

One-step horizon: persist the missing object-first and collapsed-control rules
in global and project documents without editing production output paths.
Rollback is an inverse patch to the documentation files; no destructive
rollback is used.

Ten-step horizon: later XiaoNian UI slices should begin from object hierarchy
and capability matrices rather than adding more detached buttons or hiding
controls. The same principle should prevent other projects from repeating
the "support page became product", "source module became navigation" and
"collapsed state lost recognition" traps.

Hundred-step horizon: reusable agent behavior must survive across repositories,
modalities, devices and collaborators. If the rule remains project-only, a
future migration, hardware integration, data tool or design-system experiment
can repeat the same failure under a different name.

Counterfactual: a very strict object-first rule could over-constrain small
utilities. Mitigation: the rule applies when a surface has parent/child
capabilities, multiple instances, variants, providers, safety gates or repeated
workflow stages; simple single-object forms can stay simple as long as they do
not delete capability, misname objects or split state across pages.

### Result And Evidence

`implemented`: `/Users/apple/.agent/DEVELOPMENT.md` now states that complex
workspaces must preserve the user's object model, use correct user nouns,
build capability matrices before simplifying, treat capability deletion as a
regression, keep collapsed controls useful, and make expanded controls grow in
place rather than become detached management boards.

`implemented`: `/Users/apple/.codex/AGENTS.md`, `/Users/apple/AGENTS.md` and
`/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md` now carry the same
cross-project object-first, collapsed-control and current-value-control rules
so a future Active or project setup does not depend on this chat history.

`implemented`: project `AGENTS.md`, the GDDZ requirements charter, managed
ledger and verification matrix now restate the XiaoNian-specific consequence:
device instances are parent modules, channels/typed endpoints are child lanes,
waveform/material wording is reserved for clips/recordings/imported files, and
failure to keep device/channel/material/current-value/loop/blocker state in one
task context is an information-architecture defect.

### Hostile Review

This reflection improves process durability, not the final product surface.
The current visible one-page workspace, global strip, diagnostic sampling
policy, pet presentation, native packaged matrix, low-resource evidence,
real-user acceptance and hardware readback remain `blocked` until production
components and current browser/Electron evidence prove them. Quality dimension
assessment: functionality `unchanged` for runtime behavior; safety
`unchanged`; evidence integrity `improved` through durable rule persistence;
installation `unchanged`; compatibility `unchanged`; UX `improved` as process
guard only; performance `unchanged`; maintainability `improved`; observability
`improved`; security `unchanged`.

## 2026-08-11 Waveform Space-Budget And Inspector Round

Base commit and rollback point: `8c79c5b` (`checkpoint: compact waveform pool
and global UI audit`). Current branch is `GDDZ`. The worktree contains inherited
uncommitted UI/documentation changes from the active waveform redesign round;
`tmp/` remains untracked and outside this slice. This round does not authorize
or touch physical-device output, transports, secrets or schedulers.

### Before Action

User correction: the `波形池` still wastes space and the right-side layout has
poor utilization. The defect class is broader than card size. The false
assumption is that a pool can use responsive `1fr` cards and a right sticky
column can host selected-track editing, device-family management, global rhythm
controls, compile preview and compatibility summaries at equal priority. That
turns the right side into a second workbench and squeezes the actual waveform
timeline; when few cards exist the pool stretches into empty blocks, and when
many cards exist the primary visualization still receives too little space.

Latest-commit risk review: `8c79c5b` added a compact mini-card pool and global
UI audit, but the current in-progress CSS still uses
`.scene-project__material-mini-rail { repeat(auto-fill, minmax(118px, 1fr)) }`
and `.scene-project__board-shell { minmax(0, 1.32fr) minmax(320px, 0.46fr) }`.
Those rules can pass text-fit checks while failing the user's space-budget
intent because stretched mini cards and a 320px right rail are not measured as
workflow regressions.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed.
Read `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`,
`docs/plan/product-roadmap.md`, the GDDZ requirements charter, managed ledger,
verification matrix, `ui-ux-pro-max` `SKILL.md`, `references/pro-rules.md` and
`references/quick-reference.md`. `ui-ux-pro-max` design-system query
`device control waveform editor dense dashboard visible status compact
inspector` selected data-dense dashboard, visible status, content priority,
progressive disclosure, direct chart/timeline labeling and compact inspector
principles. Rejected rules are marketing landing structure, cyber palette,
full technical monospace typography, decorative motion, raw framework imports,
oversized Bento cards and any density mode that hides capability.

One-step horizon: tighten the production workspace CSS and, if necessary,
template structure so the material pool behaves like a fixed-size visible
filmstrip/grid and the right side becomes a compact selected-object inspector
instead of a full management column. Rollback is an inverse patch or the
`8c79c5b` checkpoint; no destructive rollback.

Ten-step horizon: the same space-budget grammar must later apply to role cards,
pet card geometry, settings/device diagnostics and Tavern compatibility so
support state projects into the task without becoming another page or wide
right-side terminal.

Hundred-step horizon: multi-brand device families, generated waveforms,
imported/favorited materials, undo/history and cross-platform shells will add
more objects. If the pool and inspector do not get explicit fixed budgets now,
future features will keep cycling between oversized cards, hidden drawers and
feature deletion.

Counterfactual: making the pool denser could become too cramped or make touch
targets fail on phones. Mitigation is to keep 44px mobile targets, fixed
mini-card bounds only above phone widths, in-place expansion, and browser
measurements for card width/height, main-canvas share, sidecar width and first
viewport visibility.

Planned falsification tests: update static layout contracts to reject `1fr`
stretched material mini cards and the old `320px` sticky management sidecar;
add browser geometry checks for mini-card max width, expanded-in-place pool,
timeline/main-column dominance at desktop widths, compact right inspector
budget, and continued 320/375 first-lane visibility. Focused evidence can be
`mock-tested`; final product taste, packaged/native, low-end, real-user and
hardware evidence remain `blocked`.

### Result And Evidence

`implemented`: `SceneProjectPanel.vue` raises the collapsed `波形池` visible
mini-card limit from five to eight so default state can show more real waveform
objects before expansion. No device, scheduler, transport or physical output
path was changed.

`implemented`: `workspace.css` changes the material pool from stretched
`auto-fill + 1fr` blocks to fixed `104-118px` mini cards with in-card vertical
title/action/metadata stacking, wider source-adapter budget, and phone-specific
44px targets. The right rail is narrowed to `clamp(240px, 19vw, 280px)` and
its children are compacted so it reads as a selected-track inspector instead
of a full management column. Device-family, rhythm, preview and compatibility
sections remain reachable but use lower visual weight.

`mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed 31
tests after adding contracts that reject stretched material mini cards, the old
320px sidecar, too-narrow source-adapter parent budget and stale mobile lane
ordering expectations. The first run intentionally failed on an old mobile
lane-row expectation; the test was updated to protect the current object-first
phone order.

`mock-tested`: `npm run build` passed. `npm run verify:waveform-workspace:browser`
passed the production-browser matrix at `320/375/768/1024/1440/1920`, light
and dark themes, `library/dglab/ycy`, continuous `320..1920` resize, 125% zoom,
keyboard order, JSON intake, CUNZHI fail-closed, candidate generation blocked,
device-bus/channel visualization and transparent project templates. The
browser verifier caught and fixed two real layout defects during the round:
1024px mini-card title clipping caused by putting title and action chip on one
line, and 1440px source-adapter label clipping caused by a 132px parent source
cell.

Screenshots for this focused evidence are under
`output/playwright/waveform-workspace/`, including `1440-light-library.png` and
`1024-light-library.png`. Visual review found the main timeline now dominates
the desktop surface and the right side behaves more like an inspector, while
still not claiming final "眼前一亮" product acceptance.

### Hostile Review

This round repairs a concrete space-budget defect class, not the entire
waveform product. Remaining `blocked` items are persistent imported/generated/
favorited material records, richer waveform thumbnails and preview behavior,
multi-clip copy/undo/history, deeper direct timeline editing, packaged/native
matrix, low-resource evidence, real-user taste approval and any physical
readback. The right-side content is denser and less dominant, but device-family
management and global rhythm controls are still present in the same rail as a
transitional compromise; a later information-architecture slice may move them
into a better task-local ribbon if user review still finds the rail heavy.

Quality dimension assessment: functionality `improved` for visible collapsed
pool capacity and source buttons; safety `unchanged` because the slice remains
output-free; evidence integrity `improved` through real geometry checks and
failure-driven repairs; installation `unchanged`; compatibility `unchanged`;
UX `improved` for space use while final taste remains `blocked`; performance
`unknown` beyond browser matrix; maintainability `improved` through explicit
CSS/test budgets; observability `improved` through screenshot evidence;
security `unchanged`.

## 2026-08-11 App Store Pink Fira Candidate Correction

Base commit and rollback point: `8c79c5b` (`checkpoint: compact waveform pool
and global UI audit`). Current branch is `GDDZ`. The worktree already contains
inherited UI/documentation changes; untracked `tmp/` remains outside this
slice. This correction changes durable rules and preview evidence only; it does
not touch physical output, transport, scheduler, secrets or runtime control.

### Before Action

User challenged the earlier framing that App Store Landing, pink dark theme and
Fira technical typography were simply "not allowed" before any visual effect was
shown. The false assumption is that a raw design-system recommendation with
some bad words such as marketing hero, purple/cyber skin or marquee should be
rejected as a whole. That repeats the same conservative-design defect: useful
visual energy is discarded instead of being tested and translated into the real
workspace.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed.
Reread `ui-ux-pro-max` `SKILL.md`, `references/pro-rules.md`, project
`AGENTS.md`, current durable UI rules, managed ledger and verification matrix.
`ui-ux-pro-max` design-system query `desktop companion control app app store
landing pink dark fira technical dashboard` with variance `8`, motion `6` and
density `8` returned App Store Style Landing plus `Fira Code / Fira Sans`, while
also returning Kinetic Brutalism, purple/pink palette and marquee-like effects.
Selected rules: real screenshot framing, strong focal composition, dense
dashboard budget, Fira for precise readouts, dark contrast and 150-300ms
stateful motion. Rejected rules: marketing download funnel, infinite marquee,
global purple/cyber replacement, all-monospace body UI, decorative parallax
and any hero that pushes STOP/status/workflow depth below the fold.

One-step horizon: record this as a candidate visual direction and show the
existing output-free sample rather than changing production CSS immediately.
Rollback is an inverse documentation patch or deleting the output-free preview
artifact; no destructive rollback is used.

Ten-step horizon: if the user likes parts of the sample, later production UI
work should salvage only those parts into `SceneProjectPanel.vue`, the native
shell, global judgment strip or pet surfaces with current browser/Electron
evidence. If the sample is disliked, the durable record still prevents
blanket-rejection behavior by requiring a better sample before final refusal.

Hundred-step horizon: XiaoNian needs a repeatable taste pipeline where bold
visual directions are sampled, decomposed and tied to tasks. Without this,
future agents will either paste a component gallery or overcorrect into bland
conservative UI.

Counterfactual: the candidate may still feel too much like a landing page. The
mitigation is to keep it output-free and classify it as design-direction
evidence only, not product acceptance.

### Result And Evidence

`implemented`: project rules and the GDDZ requirements charter now state that
App Store Landing, pink/dark theme and Fira technical typography are candidates,
not automatic approvals or bans. The salvage rule allows screenshot-style task
focus, pink dark ambience and Fira readouts while rejecting marketing hero copy,
infinite marquee, global purple/cyber skin, all-monospace body UI and
decorative parallax.

`implemented`: managed ledger and verification matrix now reference the
output-free preview:
`/Users/apple/projects/xiaonian-client/output/design-previews/xiaonian-app-store-pink-fira-preview.html`
and
`/Users/apple/projects/xiaonian-client/output/design-previews/xiaonian-app-store-pink-fira-preview.png`.

`implemented`: follow-up user-facing workbench translation sample created at
`/Users/apple/.codex/visualizations/2026/08/07/019fdda0-09ef-7821-ac0a-04426619831e/xiaonian-app-store-pink-fira-workbench.html`
with screenshot evidence at
`/Users/apple/.codex/visualizations/2026/08/07/019fdda0-09ef-7821-ac0a-04426619831e/xiaonian-app-store-pink-fira-workbench.png`.
This sample keeps the App Store-like focus but replaces the previous
marketing-empty hero tendency with XiaoNian dialogue and repair projection,
global judgment, compact waveform pool, multi-device timeline tracks, selected
track current-value controls and protocol translation. It uses pink dark as
atmosphere/selection and Fira Code/Fira Sans only for data/readout roles.

Follow-up invocation evidence: reread `ui-ux-pro-max/SKILL.md`,
`references/quick-reference.md`, `references/pro-rules.md` and the visualization
skill. Ran `ui-ux-pro-max` searches
`desktop companion waveform workbench app store landing pink dark fira`
(`--design-system --variance 8 --motion 5 --density 8`), `dark mode pink
contrast app typography` (`--domain color`), `dashboard timeline direct
manipulation current value controls` (`--domain ux`), `desktop app vue
accessibility animation responsive` (`--stack vue`), `gesture drag resize
timeline controls` (`--domain ux`), `dark mode typography tabular figures data
dashboard` (`--domain typography`) and `app store landing screenshots carousel
ratings` (`--domain landing`). The design-system output again mixed useful App
Store/Fira/density ideas with rejected kinetic/cyber/marquee pieces; the sample
therefore adopts screenshot framing, dense dashboard budget, visible status,
dark-pink contrast and Fira data roles while rejecting download CTAs, marquee,
all-monospace UI and decorative parallax.

Focused output-free visual check: rendered the fragment with the bundled
visualize render script and used Chromium at `1440x1000` against the fragment
itself. The check returned `horizontalOverflow:false`, `text:true` for
`小念对话仍在首屏`, `firstTrackVisible:true`, `stripVisible:true` and
`workbenchVisible:true`. This is still not production visual acceptance because
it is not the current Vue/Electron runtime.

### Hostile Review

This is not a production UI acceptance. It does not prove the real workspace is
beautiful, usable, packaged, low-resource, real-user accepted or hardware safe.
It only corrects the decision process and provides a visual sample for user
review. Quality dimensions: functionality `unchanged`; safety `unchanged`;
evidence integrity `improved` through explicit preview provenance; installation
`unchanged`; compatibility `unchanged`; UX `improved` as decision hygiene only;
performance `unchanged`; maintainability `improved`; observability `improved`;
security `unchanged`.

## 2026-08-11 Whole Workspace Integration Review

Base commit and rollback point: `8c79c5b` (`checkpoint: compact waveform pool
and global UI audit`). Current branch is `GDDZ`; inherited worktree contains
uncommitted UI/documentation changes and untracked `tmp/`, which remains
outside this documentation slice. No physical-device output, transport,
scheduler, credential or secret path is touched.

### Before Action

User review: the current XiaoNian workspace feels increasingly confusing:
responsibilities overlap, button logic is inconsistent, wording is awkward,
expansion menus are not intuitive, visualization is weak, and controls occupy
large space without producing a clean one-page flow. The user liked the pink
App Store/Fira image because it looked tidy and integrated, but explicitly
rejected interpreting that as surface-level feature reduction. The desired
direction is complete capability with stronger integration.

False assumption: incremental fixes to individual cards, labels, drawers and
text-fit checks can converge to a mature product while the underlying
information architecture remains duplicated. Correct assumption: if the whole
surface reads as patched scaffolding, the next milestone must merge owners and
redesign the composition before further pixel edits.

UI skill evidence for this review: reread `ui-ux-pro-max/SKILL.md`,
`quick-reference.md` and `pro-rules.md`. Ran design-system query `desktop app
information architecture overlapping responsibilities workflow integration
clean dense` with variance `7`, motion `3`, density `8`; useful returned
principles are Swiss/grid hierarchy, clean dense layout, clear imagery and
clutter avoidance, while App Store landing download CTA, blue corporate skin,
Cinzel/Josefin luxury typography and scroll reveal are rejected for production.
Ran UX query `overloaded navigation duplicate responsibilities contextual
status repair progressive disclosure`; useful principles are visible status,
loading/submit feedback, predictable back, active state, keyboard order and
avoiding nav-heavy friction.

One-step horizon: persist the user's rejection as an acceptance constraint so
the next implementation does not keep polishing the same clutter. Rollback is
an inverse documentation patch.

Ten-step horizon: the next production slice should start with an ownership map
that collapses duplicate surfaces before applying the pink/Fira visual
language. If it only swaps colors/fonts, it will preserve the same confusing
object model.

Hundred-step horizon: without this reset, every later capability (more YCY
devices, more DG-Lab/CUNZHI tracks, role memory, story, sensors and voice) will
compound the same overlap and eventually make the client unmaintainable.

Counterfactual: an aggressive integration reset could accidentally hide
advanced capability. Mitigation: the rule explicitly forbids feature deletion;
collapsed state must keep concrete previews/current values, and any moved
capability needs a source-of-truth owner plus a contextual projection.

### Result And Evidence

`implemented`: project `AGENTS.md`, the GDDZ requirements charter,
`docs/design/xiaonian-waveform-workbench-design-system.md` and the managed
ledger now record that the current real workspace is not accepted as an
overall experience, even if focused layout checks pass. They also record that
the pink App Store/Fira sample is an approved integration direction only when
it preserves complete capability and binds to real Vue/Electron surfaces.

`implemented`: the managed ledger now changes the next coherent milestone to
`Whole Workspace Integration Reset`: audit and merge duplicate responsibilities
across Workspace, Settings, global strip, pet projection and Tavern handoff;
create a production-surface salvage map from the liked pink sample; then
implement one small Vue/Electron slice that proves a cleaner integrated
composition without deleting capability.

### Hostile Review

This is documentation and process evidence only. It does not make the current
visible product cleaner, and it does not replace production browser/Electron
evidence. The real workspace remains `blocked` for overall user acceptance,
packaged/native proof, low-resource proof and hardware readback. Quality
dimensions: functionality `unchanged`; safety `unchanged`; evidence integrity
`improved` by recording the negative user review; installation `unchanged`;
compatibility `unchanged`; UX `improved` only as a future acceptance guard;
performance `unchanged`; maintainability `improved`; observability `improved`;
security `unchanged`.

## 2026-08-11 Whole Workspace Command Hero Reset

Base commit and rollback point: `3949d6f` (`checkpoint: blocked workspace IA
reset baseline`). Current branch is `GDDZ`; only untracked `tmp/` exists and is
left outside this slice. No physical-device output, transport, scheduler,
credential, secret or real hardware path is touched.

### Before Action

User review escalated from individual spacing/copy defects to a whole-surface
rejection: the current workbench feels like responsibilities, buttons, text,
menus and visualizations have been patched together. The liked pink App
Store/Fira sample is accepted as a clean integration direction, but not as
permission to remove capability, add marketing copy or merely reskin the same
structure.

False assumption: a top `scene-project__transport` row with duplicated pills
and detached action buttons can be fixed by shrinking, renaming or hiding
pieces. Stronger assumption for this round: the first visible workbench region
must be a task-bearing XiaoNian command hero that merges dialogue/repair,
current track, material, device count, countdown, blockers and output-free
preview into one focal owner before the material pool and timeline begin.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed and
`node --test tests/frontend/layout-contract.test.mjs` passed before editing.
Reread `/Users/apple/.agent/DEVELOPMENT.md`, project `AGENTS.md`, roadmap,
requirements charter, verification matrix, managed ledger,
`ui-ux-pro-max/SKILL.md`, `quick-reference.md`, `pro-rules.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md` and
`docs/design/aceternity-labs-integration.md`.

`ui-ux-pro-max` evidence this round: design-system query `desktop AI companion
hardware waveform control dense elegant pink clean Fira` with variance `8`,
motion `5`, density `8`; UX query `timeline direct manipulation dense dashboard
visible status contextual repair`; color query `dark pink app dashboard
contrast fira data typography`; Vue stack query `desktop app vue responsive
accessibility motion`. Selected rules are visible status, semantic buttons,
focus states, current content first, single primary CTA, no horizontal scroll,
4/8 spacing rhythm, tabular figures for timers, reduced-motion-safe subtle
motion and no hover-only critical action. Rejected rules are marketing CTA,
global purple/cyber skin, all-monospace body UI, infinite marquee and
decorative-only parallax.

Aceternity evidence this round: `npm run design:aceternity:list -- --offset
0/100/200` covered all 276 registry entries. Viewed `@aceternity/timeline`,
`@aceternity/bento-grid`, `@aceternity/stateful-button`,
`@aceternity/focus-cards`, `@aceternity/background-lines`,
`@aceternity/file-upload`, `@aceternity/tabs`, `@aceternity/floating-dock`,
`@aceternity/draggable-card` and `@aceternity/loader`. Adopted principles:
timeline spine, bento parent/child hierarchy, stateful command feedback,
selected-object focus, compact source/material intake, active capsules, quick
anchors and low-cost signal ambience. Rejected production code/imports:
React/Tailwind/Radix/Motion dependencies, hover-only discovery, infinite motion,
pixel-precision physics, terminal/ascii components, marketing heroes, marquee
and giant upload/gallery boards.

Sibling surfaces audited for this defect class: cold-start conversation remains
the shell default; Workspace is the production target for this slice; material
intake is inside `SceneProjectPanel.vue`; global advanced judgment remains in
`DesktopShell.vue`; Settings remains the persistent authority for device/model/
diagnostics; pet and Tavern are projections/compatibility and are not edited in
this slice. Blocked siblings: Settings sampling policy and global strip tablet
density still need their own production slices.

One-step horizon: replace the old top transport row and its tests with a
command hero contract, keeping preview start/stop output-free. Rollback is
reverting this commit; no destructive rollback is used.

Ten-step horizon: once the hero owns top-level task context, later slices can
move duplicated sidecar/device controls into selected-object inspection and
make source adapters less page-like without losing state.

Hundred-step horizon: if the first region remains a duplicate summary strip,
adding more YCY/DG-Lab/CUNZHI devices, story, sensors and voice will multiply
the same confusion across platforms and make the workbench unmaintainable.

Counterfactual: a hero could become another decorative marketing block. The
guard is to require XiaoNian dialogue/repair, concrete counts, current track,
material, countdown, blocker and output-free command evidence in the production
component, and to reject old `transport-pills`.

Planned falsification tests: update static layout contracts to require
`scene-project__command-hero`, XiaoNian projection and absence of
`scene-project__transport-pills`; update the browser verifier to assert the
new command hero, compact material pool, first timeline group and output-free
preview command remain visible.

### Result And Evidence

`implemented`: `SceneProjectPanel.vue` replaces the old transport/pill strip
with a task-bearing command hero that keeps XiaoNian's contextual judgment,
selected track, waveform, device count, enabled-track count, countdown, blocker
state and output-free `检查编排` action in one focal region. The old
`scene-project__transport` / `scene-project__transport-pills` contract is now
rejected by static and browser checks.

`implemented`: the production timeline contract now treats each concrete device
group as one score header plus one `.scene-project__lane-stack--nle`. A/B or
typed capabilities expose current-value chips, material/start/loop/countdown
metadata, timeline canvas, clip body and two resize handles in the lane itself.
Retired transition structures such as `.scene-project__device-workbench`,
`.scene-project__device-bus`, `.scene-project__channel-deck`,
`.scene-project__lane-current-controls` and
`.scene-project__lane-position-control` are rejected as current UI.

`implemented`: `scripts/verify-waveform-workspace-browser.js` now opens the
real device sidecar before CUNZHI01 and YCY cup专项 add-device checks. The
first rerun failed because those checks still tried to click hidden
`<details>` content after the device editor moved into a sidecar; the repair
keeps the strict visible/clickable user path instead of using a forced click or
weakening the interaction assertion.

Current-round `ui-ux-pro-max` refresh: reran design-system query
`Apple-like creator tool waveform timeline direct manipulation dense desktop
Vue` with variance `7`, motion `5`, density `8`; UX query
`creator tool timeline direct manipulation current value controls dense
workspace responsive`; Vue stack query `Vue interactive editor timeline drag
resize performance responsive`; and reread `quick-reference.md` plus
`pro-rules.md`. Adopted: no horizontal scroll, mobile-first width proof, 44px
touch targets, focus/keyboard reachability, direct manipulation first,
current-state feedback, 150-300ms cause-effect motion and tabular figures for
timers. Rejected from the raw result: single-column marketing CTA, large
whitespace landing structure, Inter as a hard default, all-purpose pink skin
and hiding complete capability to look simple.

Current-round Aceternity refresh: scanned all `276` registry items through
`shadcn list @aceternity` offsets `0`, `120` and `240`; searched timeline,
draggable, stateful button, bento, file upload and background-line families;
viewed `@aceternity/timeline`, `@aceternity/draggable-card`,
`@aceternity/file-upload`, `@aceternity/bento-grid`,
`@aceternity/stateful-button` and `@aceternity/background-lines`. Adopted:
timeline/progress spine, parent-child bento hierarchy, friendly file/material
intake, selected-object focus, stateful command feedback, visible drag/resize
affordance and low-cost signal ambience. Rejected: React/Tailwind/Radix/Motion
imports, dropzone dependency, fling-card physics, scroll-story timelines,
infinite/randomized background animation, marketing upload boards and any
effect that hides STOP/status/blockers/repair.

`mock-tested`: `node --check scripts/verify-waveform-workspace-browser.js`
passed.

`implemented`: `npm run build` passed for the current worktree production
frontend.

`mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
31/31 static layout contracts.

`mock-tested`: `npm run verify:waveform-workspace:browser` passed after the
sidecar-aware verifier repair. The run covered `320/375/768/1024/1440/1920`,
light/dark, `library/dglab/ycy`, continuous resize `320..1920` step `40`, 125%
zoom at effective `819x720`, keyboard order, JSON file intake, CUNZHI
fail-closed mutation control, candidate generation blocking, NLE device/channel
visualization, transparent templates and output-free plan-only compilation.

`implemented`: `git diff --check` passed. `rg` confirms retired workbench/bus/
deck/current-control selectors appear only in historical ledger text or
negative static/browser assertions, not as current production classes.

### Hostile Review

This slice improves evidence honesty and the top workbench object model, but it
does not complete the user's "眼前一亮 / 一页丝滑控制" acceptance. The sidecar
still owns selected-object editing, material records are still workbench-local,
multi-clip drawing/copying, undo/history, persistent generated/favorited
materials, global strip tablet density, diagnostic sampling policy, packaged/
native, low-resource, real-user and hardware evidence remain `blocked`.
Quality dimensions: functionality `improved` for focused command context and
sidecar-aware browser verification; safety `unchanged` because all actions stay
output-free; evidence integrity `improved` because a stale hidden-panel click
failure was preserved, diagnosed and repaired without weakening visibility
checks; installation `unchanged`; compatibility `unchanged`; UX `improved` for
the command hero/NLE lane slice while final acceptance is still `blocked`;
performance `unknown` beyond production build and browser matrix;
maintainability `improved` through retired selector contracts and a reusable
sidecar verifier helper; observability `improved`; security `unchanged`.

## 2026-08-11 Actual-Use-First Flagship UX Rule Persistence

Base commit and rollback point: `3949d6f` (`checkpoint: blocked workspace IA
reset baseline`). Current branch is `GDDZ`; inherited worktree already contains
uncommitted workspace UI/test/documentation changes and untracked `tmp/`, which
remain outside this documentation-only persistence slice. No physical-device
output, transport, scheduler, credential, secret or real hardware path is
touched.

### Before Action

User correction: "实际用户使用体验需求出发" and "好看好用符合直觉性，苹果。打造这个
头牌案例级的软件" must be written into durable documents and global rules, not
left as chat memory. The user also compared the desired workbench logic to PR,
Final Cut Pro and GarageBand, meaning mature creator-tool object relations
rather than visual copying.

False assumption: existing "object-first" and "NLE-style" rules were sufficient.
They did not yet force each UI round to start from a real user session, nor did
they define flagship-case/Apple-like quality as a testable blend of beauty,
usability, priority, trust, direct manipulation and smoothness. Correct
assumption: a visible surface can be feature-rich and visually styled while
still failing if the user cannot naturally complete the core task, must cross
pages for state, or must decode engineering terminology.

UI skill evidence this sub-round: reread `ui-ux-pro-max/SKILL.md`,
`quick-reference.md` and `pro-rules.md` earlier in the round. Additional
queries: `professional creator timeline workspace direct manipulation
inspector density` and `direct manipulation` returned no UX database matches,
so the rule is explicitly derived from project/user requirements plus general
defaults rather than a database hit. Broader queries `responsive layout visual
hierarchy progressive disclosure` and `timeline data density controls feedback`
returned relevant checks for horizontal scroll, visual hierarchy, content
jumping, active/hover/confirmation feedback, loading states and avoiding
single-row-only actions. A design-system query for `desktop productivity
creative tool timeline inspector dense workspace` returned dense dashboard/
interactive-demo guidance but also marketing/hover pieces that remain rejected.
Continuation evidence for the roadmap/action-plan sync: `flagship app
intuitive direct manipulation feedback visual hierarchy` returned rules for
visible interactive feedback, heading/type hierarchy, confirmation/success
feedback and loading states; `creative tool dense timeline inspector workspace`
returned dense/soft UI guidance, focus-visible, AA/AAA contrast and pink/dark
candidate atoms; Vue stack search returned semantic elements and dynamic ARIA
requirements. Adopted: feedback, hierarchy, dense workspace discipline,
semantic Vue and state-synced ARIA. Rejected: marketing CTA, hover-only as a
critical path, all-purpose pink skin and any design-system output that replaces
the current production workflow with a showcase page.

One-step horizon: persist the new gate across global and project facts before
more UI work so the next implementation cannot claim acceptance from spacing
or test tweaks. Rollback is an inverse documentation patch.

Ten-step horizon: the next production slice must write a user session and
object map first, then collapse duplicate owners before applying a visual
language. Otherwise source pool, routing, inspector and settings will keep
regrowing as separate boards.

Hundred-step horizon: if "flagship" is not operationalized now, later YCY,
DG-Lab, CUNZHI01, story, voice, sensor and pet capabilities will accumulate as
polished but disconnected panels, making the client harder to maintain and
harder for ordinary users to trust.

Counterfactual: a strict flagship/Apple-like rule could be misread as copying
Apple chrome or hiding complexity. Mitigation: the rule explicitly says this is
about priority, default path, state trust, direct manipulation, feedback,
coherent motion and performance, while preserving complete capability at the
point of action.

### Result And Evidence

`implemented`: `/Users/apple/.agent/DEVELOPMENT.md`, `/Users/apple/.codex/AGENTS.md`,
`/Users/apple/AGENTS.md` and
`/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md` now require actual-use-first
session mapping, mature creator-tool object models for dense workspaces and
flagship/reference-quality UX that is beautiful, useful and intuitive together.

`implemented`: project `AGENTS.md`, the GDDZ requirements charter,
`docs/plan/product-roadmap.md`,
`docs/plan/2026-08-08-gddz-long-term-action-plan.md`,
`docs/design/xiaonian-waveform-workbench-design-system.md`,
`design-system/xiaonian-waveform-workbench/MASTER.md` and the managed ledger
now state that XiaoNian aims for a flagship-case product, that "Apple-like"
means priority/feel/trust rather than skin copying, and that PR/Final Cut Pro/
GarageBand are object-model references for source pool, timeline, tracks,
clips, playhead, inspector and routing.

Planned falsification tests for the next production slice: require a checked-in
user-session/object-map note before UI edits; update static/browser contracts
to reject browser-like full-page dumps, giant material galleries, row-per-field
device/channel matrices, duplicate route/control editors, vanished timelines,
count-only collapsed controls and inspector/settings responsibility drift.

### Hostile Review

This slice improves durable process memory only. It does not make the current
visible Workspace beautiful, intuitive or accepted, and it does not replace
current browser/Electron screenshots, user approval, packaged/native proof,
low-resource proof or hardware readback. Quality dimensions: functionality
`unchanged`; safety `unchanged`; evidence integrity `improved`; installation
`unchanged`; compatibility `unchanged`; UX `improved` as an acceptance guard
only; performance `unchanged`; maintainability `improved`; observability
`improved`; security `unchanged`.

## 2026-08-11 Waveform Pool Multi-Select Track-Laying Slice

Base commit and rollback point: `7d91108` (`checkpoint: command hero nle
workspace evidence`) on branch `GDDZ`. Worktree before this slice is clean
except untracked `tmp/`, which is not touched. No physical hardware, output
scheduler, transport, credential, authorization token or real-device route is
authorized or edited in this slice.

### Before Action

Actual-use script: the user is in the waveform workbench, looking at one
device group such as DG-Lab or YCY EMS. They select two or more compact
waveform cards and expect one Apple-like direct action: lay those waveforms
onto the current device's visible A/B or sibling electrical tracks in order,
starting with the selected track, without opening a giant gallery, copying the
old one-row matrix, or forcing single-card repetition. After the action, the
user should see concrete state change in the lane text and a compact status
confirmation in the same `波形池` rail.

False assumption being corrected: prior rounds made the compact pool visually
multi-selectable, but `assignSelectedShelfMaterial()` still selected only the
first chosen card and routed it through the single-track path. That created a
"fake multi-select" interaction that looked rich but behaved like a single
button, exactly the kind of AI-scaffold feeling the user keeps rejecting.

User-object model for this slice: waveform cards are source materials; a
concrete device instance owns child electrical channels; the timeline lane is
the authoritative target; the inspector mirrors whichever lane remains
selected. Multi-select assignment is output-free state editing only, not
playback and not physical output.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md`
and `pro-rules.md`. Ran design-system query `Apple-like flagship desktop AI
companion waveform timeline direct manipulation dense Vue` with variance `7`,
motion `5`, density `8`; UX query `creator tool timeline direct manipulation
current value controls dense workspace responsive`; and Vue stack query
`Vue interactive editor timeline drag resize accessibility performance
responsive`. Adopted: visible current state, semantic buttons, active state,
no horizontal scroll, breakpoint testing, mobile touch targets, 150-300ms
cause-effect feedback, semantic Vue buttons and dynamic ARIA. Rejected from the
raw result: personalization landing/marketing CTA, global AI purple as default
skin, all-monospace body UI, and motion that decorates rather than explaining
assignment causality.

Aceternity evidence: `npm run design:aceternity:list -- --offset 0/100/200`
listed all `276` registry items. The invalid search command is recorded as a
failure and not used as evidence. Viewed `@aceternity/timeline`,
`@aceternity/draggable-card`, `@aceternity/stateful-button`,
`@aceternity/bento-grid`, `@aceternity/file-upload`, `@aceternity/focus-cards`,
`@aceternity/tabs` and `@aceternity/background-lines`. Adopted: timeline spine,
parent-child bento hierarchy, visible direct manipulation, stateful command
feedback, in-place file/material intake, selected-object focus and active
capsules. Rejected: React/Tailwind/Radix/Motion/dropzone imports, hover-only
focus cards, fling physics, giant upload boards, infinite/randomized background
lines, marketing hero blocks, terminal/ascii families and any component-gallery
surface.

Sibling audit for this defect class: Workspace material intake is the edited
surface; Workspace lane stack is the adjacent proof surface because it must
show the assignment; selected-track inspector remains a mirror and must not
become a second material editor; global strip, Settings, pet and Tavern are not
edited because this is output-free project-state editing. Blocked siblings
remain global strip tablet density, persistent material records, real
hold/hover preview, undo/history and packaged/native evidence.

One-step horizon: replace single-first-card batch assignment with a track
laying plan that chooses current track, same-device siblings and fallback
editable electrical tracks in order. Rollback is reverting this commit.

Ten-step horizon: once the material pool has truthful multi-select behavior,
later slices can add persistent favorites, generated materials, undo/history
and per-device routing without rebuilding yet another material board.

Hundred-step horizon: if multi-select remains fake now, every later YCY,
DG-Lab and CUNZHI01 source adapter will inherit a prettier but dishonest
control, forcing users back into manual per-channel clicking as device counts
grow.

Counterfactual: automatic distribution could surprise users by changing
unrelated tracks. Guard: the algorithm prefers the currently selected device
group first, only uses tracks that can accept the selected waveform material,
reports how many tracks will be touched, and remains output-free.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed and
`node --test tests/frontend/layout-contract.test.mjs` passed 31/31 before
editing.

Planned falsification tests: static contracts must require an assignment plan,
`materialBatchAssignmentHint`, `lastAssignedSummary` and the visible `铺到轨道`
command while rejecting the old abstract `分配` action as the primary batch
button. Browser verification must select more than one mini-card, execute the
batch action, assert the compact pool reports `已铺`, and assert the visible
lane group now contains the additional selected waveform label rather than
only proving one card can be clicked.

### Result And Evidence

`implemented`: `SceneProjectPanel.vue` now treats expanded `波形池` multi-select
as a real track-laying operation. `selectedBatchMaterials`,
`materialBatchAssignmentPlan` and `materialBatchAssignmentHint` compute which
selected waveform cards can be laid onto editable electrical tracks. The plan
starts from the currently selected track, prioritizes same-device sibling
tracks such as A/B, then falls back to other editable electrical tracks that
can accept the material. Typed cup, enema, vibration and sensor lanes are not
silently rewritten by waveform assignment.

`implemented`: the primary batch command is now `铺到轨道` rather than the
abstract `分配`. The compact tool row tells the user how many selected waveform
cards can be laid onto how many tracks, and after execution the same `波形池`
status reports `已铺 N 轨` with the first target lane. This keeps the action
in place without adding a giant gallery, detached drawer or row matrix.

`mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
31/31 after static contracts were updated to require the assignment plan,
visible `铺到轨道` action, last-assignment status and track-acceptance helpers.

`mock-tested`: `node --check scripts/verify-waveform-workspace-browser.js`
passed.

`implemented`: `npm run build` passed for the current production frontend.

`mock-tested`: `npm run verify:waveform-workspace:browser` passed. The run
covered `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`,
continuous resize `320..1920` step `40`, 125% zoom at effective
`819x720`, keyboard order, JSON intake, CUNZHI fail-closed mutation control,
candidate generation blocking, NLE device/channel visualization, transparent
templates, output-free plan-only compilation and the new multi-select
`铺到轨道` flow. The first browser run caught a stale assertion that assumed
YCY B must always keep the original `游戏短拍` label after the new batch edit;
the verifier now checks the actual batch-lay evidence and keeps later lane
editing assertions independent of the old fixed material name.

`implemented`: `git diff --check` passed after code, test and documentation
updates.

### Hostile Review

This slice fixes a concrete dishonest interaction class, but it is still only
focused workspace evidence. It does not complete persistent imported/generated/
favorited materials, animated/full waveform preview beyond basic card-level
preview, undo/history, full multi-clip
timeline editing, global strip density, diagnostic sampling policy, packaged
native evidence, low-resource performance, real-user approval or physical
readback. Quality dimensions: functionality `improved` for multi-select
material assignment; safety `unchanged` because all edited state is output-free
and no transport path changed; evidence integrity `improved` because the
browser verifier now proves the new state change and removed a stale fixed
material assumption; installation `unchanged`; compatibility `unchanged`; UX
`improved` for the material-pool slice while final one-page acceptance remains
`blocked`; performance `unknown` beyond build and browser matrix;
maintainability `improved`; observability `improved`; security `unchanged`.

## 2026-08-11 Waveform Pool Natural Output-Free Preview Slice

Base commit and rollback point: `4d1bf9b` (`checkpoint: waveform pool track
laying`) on branch `GDDZ`. Worktree before this slice is clean except untracked
`tmp/`, which is not touched. No physical hardware, output scheduler, transport,
credential, authorization token or real-device route is authorized or edited in
this slice.

### Before Action

Actual-use script: the user is arranging a multi-device scene and sees several
compact waveform cards in `波形池`. Before assigning one to A/B or another
electrical track, they naturally hover a card, press it briefly on touch, or tab
to it with the keyboard to understand its waveform, body-feel, duration and
sample density. That preview must appear in the same card/shelf, state clearly
that it is output-free, clear when the pointer/focus leaves, and still leave a
click/tap path for the primary selection or batch action.

False assumption being corrected: earlier slices treated preview as a toolbar
management command (`预览`) while the compact cards themselves only showed a
static thumbnail. That makes the visible object feel less like a real material
and more like generated UI scaffolding. Correct assumption: source materials
should carry a local preview state at the point of recognition, while the
toolbar button remains a secondary locked-preview command for selected batches.

User-object model for this slice: waveform cards are source materials; the
material shelf owns recognition and output-free preview; timeline lanes own
assignment; the selected-track inspector remains a mirror. Preview is a visual
and semantic state only. It must not dispatch playback, rewrite source
waveforms, delete hidden materials, start virtual preview, start the output
scheduler, or touch any device route.

Defect-class sibling audit: the edited surface is Workspace material intake.
Adjacent proof surfaces are the expanded pool tools, compact collapsed pool,
visible lane stack after assignment, selected-track inspector and browser
space-budget verifier. Global strip, Settings, pet and Tavern remain out of
scope because this slice does not change ownership or output state, but they
remain blocked siblings for broader UI acceptance. The class is still present
in unfinished areas if any future material, template or device card exposes
preview only through a detached button or hover-only behavior.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md`
and `pro-rules.md`. Ran design-system query `desktop companion creative
waveform workspace apple-like dense intuitive tool` with variance `7`, motion
`5`, density `8`; UX query `direct manipulation dense creative timeline
accessibility progressive disclosure`; and Vue stack query `Vue performance
accessibility stateful controls timeline`. Adopted: visible focus states,
click/tap primary path, keyboard access, active/pressed feedback, 44px mobile
target, smooth 150-300ms state transitions, semantic Vue buttons, no horizontal
scroll and performance-conscious transform/opacity motion. Rejected from the
raw result: marketing showcase structure as a product shell, global dark/
recording-red skin, hover-only preview as the sole path, bouncy decoration that
shifts layout and any stack migration unrelated to the current Vue/Electron
surface.

Aceternity evidence: `npm run design:aceternity:list` showed items 1-100, and
`npm exec -- shadcn list @aceternity --offset 100/200` showed items 101-276.
Viewed `@aceternity/timeline`, `@aceternity/bento-grid`,
`@aceternity/file-upload`, `@aceternity/stateful-button`,
`@aceternity/draggable-card`, `@aceternity/tabs`,
`@aceternity/floating-dock`, `@aceternity/focus-cards`,
`@aceternity/background-lines` and `@aceternity/loader`. The attempted
`@aceternity/empty-state-with-cards` view returned an authorization error and
is therefore not used as read evidence. Adopted: timeline/progress continuity,
bento parent-child hierarchy, in-place file/material intake, stateful feedback
inside the same button/card, direct manipulation affordance, active capsules
and low-cost ambience. Rejected: React/Tailwind/Motion imports, hover-only
discovery, giant feature grids, decorative parallax, heavy GPU line animation,
floating dock as primary navigation, 3D tilt/glare, sound effects, fling
physics and any effect that
requires hover or hides the timeline/device state.

One-step horizon: add local preview intent/source state to the material
workbench, wire pointer enter/leave, focus/blur and press/release to the same
output-free preview state, and show a compact in-card preview note without
creating another drawer. Rollback is reverting this slice.

Ten-step horizon: once cards own truthful preview, later persistent material
records, generated/favorited clips, template preview, undo/history and
multi-clip timeline editing can reuse the same recognition grammar instead of
regrowing a detached material manager.

Hundred-step horizon: if preview remains a tool-row command, future YCY,
DG-Lab, CUNZHI01 and generated-material libraries will scale into a dense but
opaque card board where users must click first and understand later, which is
the opposite of the flagship, Apple-like directness target.

Counterfactual: automatically previewing on hover/focus could be noisy or could
be mistaken for output. Mitigation: the label explicitly says `预览 · 不输出`,
touch requires a press/hold equivalent, Escape clears preview, click still uses
the established selection/assignment path, and browser tests prove no physical
or virtual output route is triggered by card preview.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed;
`node --test tests/frontend/layout-contract.test.mjs` passed 31/31; `node
--check scripts/verify-waveform-workspace-browser.js` passed before editing.

Planned falsification tests: static contracts must require natural preview
state fields, pointer/focus/press handlers, Escape clearing, output-free card
labeling and CSS for preview intent; browser verification must hover/focus a
card, see `预览 · 不输出`, clear it on leave/blur/Escape, then select and batch
assign without source deletion, hidden-material loss or track rewrite. The
existing full browser matrix must still prove compact pool density, text fit,
keyboard order, JSON intake, CUNZHI fail-closed behavior, transparent templates
and output-free plan-only compilation.

### Result And Evidence

`implemented`: `SceneProjectPanel.vue` now separates locked preview
(`previewId`) from transient natural preview (`previewIntentId` and
`previewIntentSource`). Compact waveform mini cards start output-free preview
on pointer hover, keyboard focus and touch-style press; preview clears on
pointer leave, blur, pointer release/cancel or Escape. The card itself shows
`预览 · 不输出`, updates its accessible label, and does not change the click/tap
selection or expanded multi-select path. A follow-up copy pass removed visible
`输出-free` wording from the production component and replaced it with
user-readable `不输出设备` / `不启动硬件` semantics while preserving the technical
`output-free` evidence language in ledgers and tests.

`implemented`: `workspace.css` gives the previewed mini card a bounded
same-card state: teal border/background, waveform thumbnail emphasis and a
small output-free note. It reuses existing reduced-motion coverage and does
not add a drawer, gallery, tooltip board, hover-only critical path or
component-library runtime import.

`implemented`: visible Workspace copy no longer exposes the hybrid engineering
term `输出-free`. The command hero, countdown helper, progress meter, target
state aria-label and material-card accessible preview copy now use
user-readable `不输出设备` / `不启动硬件` wording while ledgers keep
`output-free` as an evidence term.

`implemented`: material shelf feedback priority now follows the user's last
meaningful action: active drag, just-executed track laying, completed reorder,
preview, then selected-count summary. Browser verification caught two state
priority failures during this work: natural preview initially hid `已调整顺序`,
then the reorder confirmation hid `已铺 N 轨`; both were corrected without
weakening the assertions.

`mock-tested`: `node --test tests/frontend/layout-contract.test.mjs` passed
31/31 after static contracts were updated to require natural preview state,
pointer/focus/press handlers, Escape clearing, in-card output-free labeling and
preview CSS.

`mock-tested`: `node --check scripts/verify-waveform-workspace-browser.js`
passed.

`implemented`: `git diff --check` passed.

`implemented`: `npm run build` passed for the current production frontend.

`mock-tested`: `npm run verify:waveform-workspace:browser` passed after the
current build was refreshed. The browser run covered `320/375/768/1024/1440/
1920`, light/dark, `library/dglab/ycy`, continuous resize `320..1920` step
`40`, 125% zoom at effective `819x720`, keyboard order, JSON intake, CUNZHI
fail-closed mutation control, candidate generation blocking, NLE device/channel
visualization, transparent templates, output-free plan-only compilation,
hover/focus/Escape/touch-style material preview, drag reorder, batch
`铺到轨道`, hide/restore and first-viewport space checks. A stale-dist rerun
also proved why the verifier must build before browser evidence; the final
passing run used the refreshed `frontend/dist`.

`implemented`: `setSettledViewport()` now resets horizontal scroll and waits
for layout settle before continuous resize assertions. This does not weaken
overflow checks; it prevents a previous wide viewport artifact from being
mistaken for the current `320px` layout while `inspectWorkspace()` still fails
on real horizontal overflow.

### Hostile Review

This slice improves material recognition and makes preview feel attached to
the object the user is touching, but it remains focused workspace evidence.
It does not complete persistent imported/generated/favorited material records,
animated or full waveform preview playback, undo/history, full multi-clip
timeline editing, global strip density, diagnostic sampling policy, packaged
native evidence, low-resource performance, real-user approval, independent
main-client binding or physical readback. Quality dimensions: functionality
`improved` for transient material preview; safety `unchanged` because all
edited behavior is output-free and no transport path changed; evidence
integrity `improved` because stale build and state-priority false positives
were exposed and repaired; installation `unchanged`; compatibility
`unchanged`; UX `improved` for the material-pool slice while final one-page
acceptance remains `blocked`; performance `unknown` beyond build and browser
matrix; maintainability `improved`; observability `improved`; security
`unchanged`.

## 2026-08-11 Waveform Material Signature And Dedupe Foundation Slice

Base commit and rollback point: `76f2861` (`checkpoint: persist waveform material records`) on branch `GDDZ`. Worktree before this slice is clean except untracked `tmp/`, which is not touched. No physical hardware, output scheduler, transport, credential, authorization token or real-device route is authorized or edited in this slice.

### Before Action

Actual-use script: the user is building a one-page multi-device scene and keeps adding waveforms from the default library, DG-Lab file import and YCY recording. They should see one compact `波形池` that behaves like a mature creative-tool source pool: cards stay small, keep waveform thumbnails and current values, and warn when two cards are essentially the same so the user does not have to manually compare duplicate DG-Lab files, YCY recordings, favorites or future generated clips. The warning must live on the same mini card, not become another gallery, duplicate studio, source-shaped page or raw technical table.

False assumption being corrected: the previous record seam persisted order, hidden ids and favorites by material id, but material identity still came mostly from source ids. That is enough for local favorites, but it lets imported files, recordings, generated materials and default waveforms with the same shape scale into duplicate pages or visually identical cards. Correct assumption: material records need stable shape signatures and same-card duplicate hints before richer material-library, recommendation, dedupe, undo/history or cloud/project storage can be trusted.

User-object model for this slice: waveform cards are source materials; the material pool owns recognition, favorites, local hide/order and same-card duplicate hints; timeline lanes own assignment; future recommendation/dedupe owns ranking and merge decisions. This slice may annotate and group materials, but it must not mutate `state.waveforms`, delete sources, collapse DG-Lab/YCY/CUNZHI capabilities, create a second material manager, start virtual preview or touch any output route.

Defect-class sibling audit: the edited surface is Workspace material intake. Adjacent sibling surfaces checked for this class are expanded pool tools, compact pool status, source adapters, selected-track material options, layout contracts and browser verifier. Global strip, Settings, pet and Tavern remain blocked siblings for broader UI acceptance because this slice does not change their ownership or state projection. The class remains unfinished anywhere future imports, recordings, generated suggestions or favorites can duplicate a card without a visible same-pool hint.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` and `pro-rules.md`. Ran design-system query `desktop creator timeline waveform Apple-like direct manipulation dense pro tool` with variance `7`, motion `5`, density `8`; UX query `timeline direct manipulation compact material cards duplicate detection current value controls accessibility`; and Vue stack query `vue desktop timeline card accessibility responsive`. Adopted: semantic Vue controls, dynamic ARIA, visible active state, keyboard/focus access, no horizontal scroll, current object state near the action, 150-300ms cause-effect feedback and density that preserves real work objects. Rejected from the raw result: minimal single-column marketing as product structure, overlarge whitespace, newsletter/content funnel, raw all-monospace UI, hover-only discovery, and any stack migration or Motion/Tailwind code unrelated to the current Vue/Electron surface.

Aceternity evidence: `npm exec -- shadcn list @aceternity --limit 100 --offset 0/100/200` returned all 276 registry items. Viewed `@aceternity/timeline`, `@aceternity/bento-grid`, `@aceternity/stateful-button`, `@aceternity/file-upload`, `@aceternity/draggable-card`, `@aceternity/focus-cards`, `@aceternity/tabs`, `@aceternity/background-lines` and `@aceternity/noise-background`. Adopted: timeline/progress continuity, bento parent-child hierarchy, file intake as one friendly source seam, stateful feedback inside the same card, direct manipulation affordance, active capsules, focus contrast and light background/noise ambience. Rejected: React/Tailwind/Radix/Motion/dropzone imports, giant feature grids, hover-only critical discovery, infinite line/marquee motion, 3D tilt/glare, floating dock as primary nav, standalone empty-state posters and any effect that hides STOP/status/timeline/device/channel ownership.

One-step horizon: add exported material signature helpers in `waveformProjectDraft.mjs`, attach signatures to library/import/record material records, compute duplicate groups in `SceneProjectPanel.vue`, and show a compact same-card duplicate hint without changing source arrays or timeline assignment.

Ten-step horizon: persistent imported/generated/favorited materials, recommendation explanations, duplicate merge prompts, undo/history, project migration and template learning can reuse the same identity seam instead of regrowing DG-Lab galleries, YCY recording boards or separate favorite pages.

Hundred-step horizon: when YCY/Yokonex, DG-Lab, CUNZHI01, future generated clips and cloud/project libraries all contribute waveform-like records, a weak id-only seam will create user-hostile duplicates, wrong merges and licensing/provenance confusion. A stable, transparent signature seam is the cheapest guardrail before material records become durable cross-session data.

Counterfactual: automatic signature grouping could overstate equivalence and hide legitimately different materials. Guard: this slice only annotates `同形`/same-shape hints and preserves every card, source label, favorite, hide state and assignment path. It does not delete, merge, reorder or change output behavior.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed; `node --test tests/frontend/layout-contract.test.mjs` passed 31/31; `node --test tests/frontend/waveformProjectDraft.test.mjs` passed 18/18; `node --check scripts/verify-waveform-workspace-browser.js` passed before editing.

Planned falsification tests: waveform draft tests must prove material signatures are stable for same-shaped waveforms across id/name/source changes and differ when samples or typed actuator events differ. Static layout contracts must require signature helpers, duplicate grouping, visible same-card duplicate hint, no direct Aceternity runtime import and no `state.waveforms` mutation. Browser verification must see a compact duplicate hint in the real `波形池`, keep favorite persistence after reload, and still reject standalone gallery/drawer/source-studio regressions across the existing focused matrix.

### Result And Evidence

- `implemented`: `frontend/src/waveformProjectDraft.mjs` now exports `buildWaveformMaterialIdentity()` and adds stable canonical hashing for material track shape. Exact `signature` includes channel identity; `similarityKey` ignores channel identity for same-shape recognition; `dedupeKey` currently points to the shape key so UI can warn without merging.
- `implemented`: library materials, DG-Lab `导入文件` records and YCY `录制动作` records now pass through the same identity seam via `withMaterialIdentity()`. The helper samples bounded rows and rounds numeric payloads so id/name/source changes do not create false uniqueness, while changed samples or actuator events still change identity.
- `implemented`: `frontend/src/components/SceneProjectPanel.vue` carries `signature`, `similarityKey` and `dedupeKey` into material options, computes duplicate group sizes, adds same-card `同形 N` hints, exposes `data-duplicate`, and includes the hint in the card's accessible label. It does not delete, merge, reorder or reassign materials.
- `implemented`: `frontend/src/styles/workspace.css` renders the duplicate hint as a tiny in-card corner badge over the waveform thumbnail instead of adding another text row. The first browser run caught `768px light library` title clipping for seeded `同形样本 A/B`; the fix moved the hint out of the title/meta flow and released text width while preserving the compact rail.
- `mock-tested`: `tests/frontend/waveformProjectDraft.test.mjs` now proves same-shaped library waveforms keep stable signatures across id/name changes, changed samples differ, DG-Lab B-channel imports get a different exact signature but the same shape key as the library waveform, and typed YCY actuator records stay stable across rename but change when events change.
- `mock-tested`: `tests/frontend/layout-contract.test.mjs` now guards exported identity helpers, same-pool material wrapping, duplicate grouping, visible same-card hint/CSS, browser data attributes and existing no-duplicate-studio/no-runtime-Aceternity import rules.
- `mock-tested`: `scripts/verify-waveform-workspace-browser.js` seeds two same-shape waveform imports, checks that both compact mini cards display `同形 2` in place, and keeps the existing favorite reload, preview, reorder, hide/restore, JSON intake, CUNZHI fail-closed, candidate blocking and output-free compilation checks.
- `mock-tested`: final focused verification passed: `node --test tests/frontend/layout-contract.test.mjs` (`31/31`), `node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`), `node --check scripts/verify-waveform-workspace-browser.js`, `npm run build`, `git diff --check` and `npm run verify:waveform-workspace:browser`. The browser matrix covered `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous resize `320..1920`, 125% zoom at effective `819x720`, keyboard order, JSON intake, CUNZHI fail-closed mutation control, candidate generation blocking, NLE device/channel visualization, transparent templates and output-free plan-only compilation.

### Hostile Review

This slice is a useful anti-duplication foundation, not a complete dedupe product. It intentionally does not auto-merge, hide or rank same-shaped materials, because a shape-only hint can be wrong when provenance, channel mapping, quality, tags or user preference matter. Full dedupe still needs user-facing merge review, provenance retention, backend/project material storage, generated material records, delete/restore history, undo/version migration and export/import semantics.

No hardware, scheduler, independent main-client transport, BLE, MQTT, credential handling, authorization token, model route or real-device binding changed. The browser matrix proves current production visibility and text-fit for this surface only; packaged/native, low-resource, real-user and final flagship workbench acceptance remain `blocked`.

Quality dimension assessment: functionality `improved` for waveform material identity and same-card duplicate recognition; safety `unchanged` because this remains output-free and does not touch output routes; evidence integrity `improved` because the first browser run exposed a real `768px` clipping regression and the final matrix proves the repair; installation `unchanged`; compatibility `unchanged` for packaged/Tavern/native paths; UX `improved` for compact material recognition while whole-workbench acceptance remains `blocked`; performance `unknown` beyond focused matrix; maintainability `improved` through reusable identity helpers and static/browser contracts; observability `unchanged`; security `unchanged`.

## 2026-08-11 Command Hero XiaoNian Task Bubble Slice

Base commit and rollback point: `fecdd1a` (`checkpoint: enforce intake-only source adapters`) on branch `GDDZ`. Worktree before this slice is clean except the pre-existing untracked `tmp/`, which is not touched. No physical hardware, output scheduler, transport, credential, authorization token or real-device route is authorized or edited in this slice.

### Before Action

Actual-use script: the user opens the Workspace to arrange one multi-device scene. They should not have to leave the page to ask what XiaoNian thinks, whether the plan is safe, what the next action is, or why a track is blocked. The command hero must keep status, current track, waveforms, device instances, countdown and compile-check action together, while XiaoNian appears as a compact task companion that names the current judgment and the next safe repair/action. The timeline and first real lane must remain visible, especially on phone widths.

False assumption being corrected: the previous command hero treated XiaoNian as a one-line status label forced through `white-space: nowrap` and ellipsis. That made XiaoNian feel like decorative copy rather than a real conversation/repair projection, and it repeated the user's larger complaint that the app waits for the user to discover scattered state. Correct assumption: a functional hero may carry XiaoNian's current judgment, next action and blocker repair in a dense but readable bubble without creating a new chat page, drawer or marketing hero.

Defect-class sibling audit: the edited surface is `SceneProjectPanel.vue` command hero. Sibling surfaces checked conceptually for the same class are global judgment strip, material pool, selected-track inspector, Settings device/control/model owners, global pet compact/expanded states and Tavern source adapters. This slice fixes only the production Workspace hero; global strip, pet and Settings remain blocked siblings for broader one-page acceptance if they hide high-priority state, duplicate ownership or use decorative status without repair.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` and `pro-rules.md`. Ran design-system query `desktop AI companion creative waveform timeline direct manipulation dense flagship pink app` with variance `7`, motion `5`, density `8`; UX query `direct manipulation timeline progressive disclosure current value controls accessibility z-index loading`; and Vue stack query `vue responsive interaction state focus keyboard reduced motion timeline`. Adopted: functional hero focus, visible status, keyboard/focus stability, touch/click primary path, stateful command feedback, no hidden horizontal scroll, no nowrap clipping of meaningful projection copy, 150-300ms cause-effect motion and density that preserves real work objects. Rejected from the raw result: App Store download funnel as product shell, global purple/cyber palette as default, newsletter/ratings/QR structure, hover-only state, decorative-only motion, and stack migration away from the current Vue/Electron surface.

Aceternity evidence: `npm run design:aceternity:list -- --limit 100 --offset 0/100/200` returned all 276 registry items. Viewed `@aceternity/stateful-button`, `@aceternity/timeline`, `@aceternity/focus-cards`, `@aceternity/bento-grid`, `@aceternity/tabs`, `@aceternity/floating-dock`, `@aceternity/file-upload` and `@aceternity/loader`. Attempts to view `@aceternity/hero-with-chat-input` and `@aceternity/dynamic-island` returned authorization errors, so they are recorded as unavailable and not used as read evidence. Adopted: stateful command feedback, progress/timeline continuity, focus-card emphasis for the current object, bento parent-child hierarchy, active capsule language, file/material intake friendliness and compact loading/busy semantics. Rejected: React/Tailwind/Radix/Motion/dropzone imports, hover-only cards, floating dock as primary navigation, giant feature cards, decorative loaders, Dynamic-Island mimicry without evidence and marketing hero blocks that displace STOP/status/workflow depth.

One-step horizon: replace the one-line `commandHeroMessage` projection with a compact same-hero XiaoNian task bubble that exposes state label, judgment and next action/repair; update CSS and static/browser checks so the bubble is not clipped or merely decorative. Rollback is reverting this slice.

Ten-step horizon: once XiaoNian's same-surface repair grammar is real in the Workspace hero, later slices can project model/device/safety/story/voice blockers near their actions without rebuilding a separate control center or chat drawer.

Hundred-step horizon: if XiaoNian remains a decorative one-line label, future multi-device scenes, pet actions, local/cloud model repair, storyline triggers and main-client handoffs will keep splitting state across pages and users will keep discovering defects by inspection instead of being guided by the product.

Counterfactual: adding more text to the hero could make the already crowded surface worse. Guard: keep the bubble compact, use short user-facing copy, do not add new buttons or drawers, preserve command actions and timeline order, and prove phone/tablet space budget in the current browser matrix.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed. Focused baseline context read confirms latest checkpoint `fecdd1a`, project AGENTS/roadmap/requirements/design-system matrix all still mark whole-workbench acceptance `blocked`.

Planned falsification tests: static contracts must require `commandHeroProjection`, state/next-action fields, new task-bubble classes and removal of the old one-line ellipsis projection. Browser verification must assert the command hero contains XiaoNian judgment, `下一步`, user-readable no-hardware copy and current stats while the existing full workspace matrix still proves text fit, first-lane visibility, source intake-only ownership, JSON intake, CUNZHI fail-closed behavior, transparent templates and output-free plan-only compilation.

### Result And Evidence

`implemented`: `SceneProjectPanel.vue` now uses `commandHeroProjection` for the production Workspace command hero. XiaoNian exposes `stateLabel`, current judgment and `nextAction` in a compact same-surface task bubble with `aria-live="polite"` and `aria-label="小念当前判断与下一步"`. The old `commandHeroMessage` remains as a compatibility computed value mapped to the projection message, but the visible UI no longer renders XiaoNian as a `<p>` with one forced ellipsis line.

`implemented`: `workspace.css` now gives the XiaoNian projection a two-line task-bubble structure with separate tone styling for blocked, running and busy states. The main judgment and next-action copy are no longer forced into `white-space: nowrap`; only the small state badge is allowed to truncate. Mobile rules keep the bubble compact without restoring the old single-line projection.

`mock-tested`: `tests/frontend/layout-contract.test.mjs` now requires `commandHeroProjection`, state/next-action fields, `scene-project__xiaonian-main`, `scene-project__xiaonian-next`, the new aria label, blocked tone CSS and the absence of the old `<p class="scene-project__xiaonian-projection">`/span-nowrap pattern. `node --test tests/frontend/layout-contract.test.mjs` passed 32/32.

`mock-tested`: `scripts/verify-waveform-workspace-browser.js` now includes XiaoNian state and next-action elements in text-fit inspection and asserts the real command hero contains XiaoNian judgment plus `下一步` after applying the transparent template. `node --check scripts/verify-waveform-workspace-browser.js` passed.

`mock-tested`: `node --test tests/frontend/waveformProjectDraft.test.mjs` passed 20/20 and proves the scene/project model was not regressed by this UI slice.

`implemented`: `npm run build` passed for the current production frontend.

`mock-tested`: `npm run verify:waveform-workspace:browser` passed against a fresh current-worktree production `dist` and temporary backend at `http://127.0.0.1:61088`. The matrix covered `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous resize `320..1920`, 125% zoom at effective `819x720`, keyboard order, JSON intake, CUNZHI fail-closed mutation control, candidate generation blocking, NLE device/channel visualization, transparent templates, embedded source intake-only ownership and output-free plan-only compilation. Manual screenshot review looked at `output/playwright/waveform-workspace/1440-light-library.png`, `320-light-library.png` and `768-dark-library.png`; the task bubble is visible and phone first-lane visibility is preserved.

### Hostile Review

This slice improves XiaoNian's command-hero presence and same-surface repair grammar, but it does not redesign the full Workspace or prove final flagship acceptance. The broader surface can still feel too dense, and future slices must continue merging duplicate responsibilities, strengthening the actual conversation/workbench relationship, improving large-width composition, and making device/material/timeline/inspector flow feel more effortless. No hardware, scheduler, independent main-client transport, BLE, MQTT, credential handling, authorization token, model route or real-device binding changed.

Quality dimension assessment: functionality `improved` for same-surface XiaoNian judgment and next-action projection; safety `unchanged` because behavior remains output-free and no transport path changed; evidence integrity `improved` because static and browser contracts now reject the prior one-line ellipsis pattern; installation `unchanged`; compatibility `unchanged`; UX `improved` for the command hero while whole-workbench acceptance remains `blocked`; performance `unknown` beyond build and browser matrix; maintainability `improved` through a projection object instead of scattered copy; observability `unchanged`; security `unchanged`.

## 2026-08-11 Large-Canvas Flagship Composition Slice

Base commit and rollback point: `84774cf` (`checkpoint: add xiaonian task bubble`) on branch `GDDZ`. Worktree before this slice is clean except the pre-existing untracked `tmp/`, which is not touched. No physical hardware, output scheduler, transport, credential, authorization token or real-device route is authorized or edited in this slice.

### Before Action

Actual-use script: the user opens the Workspace to build one multi-device scene and should immediately feel that this is a polished creative control surface, not a compressed browser dump. The first view must keep global safety/status above, then one task-bearing workbench with XiaoNian judgment, current track, material pool, device timeline and selected-object inspector in the same visual system. On large screens the timeline should gain real working width instead of leaving wide empty margins; on phone widths the same order must still expose the task, STOP path, material pool and first real lane without hidden horizontal scroll.

False assumption being corrected: previous focused fixes made individual pieces more correct, but accepted the existing 1280px page cap and stacked-module rhythm as if passing the browser matrix meant the composition felt flagship. Correct assumption: a dense professional workspace needs a large-canvas mode with explicit space budget, so timeline, device lanes and inspector feel like one stage while support panels remain contextual projections.

Defect-class sibling audit: the edited surface is the production Workspace shell and `SceneProjectPanel.vue` stage composition. Sibling surfaces checked conceptually are the global judgment strip, material pool, NLE lane stack, selected-track sidecar, embedded source adapters, Settings device/model/diagnostics owners, global pet projection and Tavern compatibility. This slice fixes large-canvas composition only; phone lower-priority `链路`/`记录`, conversation-to-workbench continuity, Settings/pet polish, Tavern convergence and final real-user acceptance remain blocked siblings.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` sections 1-8 and `pro-rules.md`. Ran design-system query `desktop AI companion creative waveform timeline direct manipulation dense flagship apple-like` with variance `7`, motion `5`, density `8`; UX query `direct manipulation dense creative timeline first screen hierarchy flagship`; and Vue stack query `vue responsive timeline dense stateful controls keyboard accessibility`. Adopted: mobile-first checks, no horizontal scroll, visible focus/keyboard state, semantic Vue controls, current object state near the action, density that preserves real work objects, transform/opacity-only motion, and high-contrast state hierarchy. Rejected from the raw result: AI landing page funnel, newsletter/CTA sections, global purple/cyber default palette, all-monospace UI, hover-only interactions, and any aesthetic change that hides STOP/status/timeline/workflow depth.

Aceternity evidence: `npm exec -- shadcn list @aceternity --limit 100 --offset 0/100/200` returned all 276 registry items. Viewed `@aceternity/timeline`, `@aceternity/bento-grid`, `@aceternity/stateful-button`, `@aceternity/focus-cards`, `@aceternity/file-upload`, `@aceternity/tabs`, `@aceternity/draggable-card`, `@aceternity/noise-background` and `@aceternity/background-lines`. Attempts to view `@aceternity/hero-with-chat-input`, `@aceternity/dynamic-island` and `@aceternity/empty-state-with-cards` returned authorization errors and are not used as read evidence. Adopted: timeline/progress spine, bento parent-child staging, same-object state feedback, focus emphasis, friendly source intake, active capsule language, visible drag boundaries and low-cost signal ambience. Rejected: React/Tailwind/Radix/Motion/dropzone imports, giant feature grids, hover-only discovery, random gradient movement, infinite/long GPU line animation, marketing hero shells, Dynamic-Island mimicry and floating dock as primary navigation.

One-step horizon: widen only the Workspace large-canvas container, rebalance the board-shell grid so the timeline gains space before the sidecar, add a restrained static signal-line ambience tied to the existing stage, and update static/browser contracts to reject a return to the 1280px cap or old narrow board split. Rollback is reverting this slice.

Ten-step horizon: a broader, more coherent stage gives later material-library, undo/history, multi-clip editing, conversation repair and phone lower-priority panels somewhere to land without creating another control center, drawer or giant card gallery.

Hundred-step horizon: if the Workspace stays constrained like a generic page, future DG-Lab/YCY/CUNZHI fleets, generated materials, story/voice/screen triggers and hardware routing will either overflow into hidden panels or be simplified away. That would recreate the user's "water more, add flour" failure loop.

Counterfactual: widening the canvas could make the app feel colder, more spreadsheet-like or harder to scan. Guard: keep the sidecar bounded, keep the functional hero first, use warm Signal Loom tokens rather than raw tables, preserve phone and tablet breakpoints, and prove current text-fit/first-lane evidence in the production browser matrix.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed; `node --test tests/frontend/layout-contract.test.mjs` passed 32/32; `node --test tests/frontend/waveformProjectDraft.test.mjs` passed 20/20; `node --check scripts/verify-waveform-workspace-browser.js` passed; current screenshot review of `1440-light-library.png`, `1440-dark-library.png`, `1920-dark-library.png` and `320-light-library.png` shows the production surface is functional but still visually reads like a centered capped stack with wide unused large-screen margins and a not-yet-flagship stage rhythm.

Planned falsification tests: static contracts must require a Workspace-specific large-canvas width, the new board-shell sidecar clamp, the signal-stage ambience, and no Aceternity runtime imports. Browser verification must check the 1920px Workspace uses a large-canvas width, the board-shell expands beyond the old 1280px cap, the timeline remains visible on phone widths, and the existing matrix still proves text fit, keyboard order, JSON intake, CUNZHI fail-closed behavior, source intake-only ownership, transparent templates and output-free plan-only compilation.

### Result And Evidence

- `implemented`: `frontend/src/styles/workspace.css` now gives `.native-page.waveform-workspace` a Workspace-specific `min(1740px, 100%)` large-canvas width with bounded responsive insets instead of inheriting the generic `1280px` page cap.
- `implemented`: the production Signal Loom surface now has a restrained static signal-grid ambience through `.scene-project__surface::after`. It uses existing pink/teal/green tokens, no random gradient motion, no infinite marquee, no shader, no Aceternity runtime dependency and no new interaction layer.
- `implemented`: `.scene-project__board-shell` now uses `minmax(0, 1fr) clamp(244px, 14.5vw, 286px)` with a slightly wider gutter. The timeline/device stage gains large-screen working width while the right inspector stays a bounded contextual projection rather than a second management column.
- `mock-tested`: `tests/frontend/layout-contract.test.mjs` now rejects the old `clamp(232px, 18vw, 268px)` split, requires the Workspace-specific large-canvas width, requires the static signal ambience and preserves the no-incompatible-Aceternity-import guard. `node --test tests/frontend/layout-contract.test.mjs` passed `32/32`.
- `mock-tested`: `scripts/verify-waveform-workspace-browser.js` now measures `.native-page.waveform-workspace`, `.scene-project__board-shell` and `.scene-project__device-stage` in the real browser. At `1920px` it rejects a return to the old centered 1280px page, requires a board shell of at least `1500px`, and requires a meaningful device-stage width while keeping the previous sidecar and timeline-budget checks.
- `mock-tested`: focused verification passed: `node --test tests/frontend/layout-contract.test.mjs` (`32/32`), `node --test tests/frontend/waveformProjectDraft.test.mjs` (`20/20`), `node --check scripts/verify-waveform-workspace-browser.js`, `npm run build`, `git diff --check` and `npm run verify:waveform-workspace:browser`. The browser run covered `320/375/768/1024/1440/1920`, light/dark, `library/dglab/ycy`, continuous resize `320..1920`, 125% zoom, keyboard order, JSON intake, CUNZHI fail-closed mutation control, candidate generation blocking, NLE visualization, embedded source intake-only ownership, transparent templates and output-free plan-only compilation.
- `mock-tested`: manual screenshot review inspected `output/playwright/waveform-workspace/1920-light-library.png`, `1920-dark-library.png` and `1440-light-library.png`. The large screen now reads more like one wide creative stage: the central timeline occupies substantially more horizontal space, the right inspector remains narrow, and phone/tablet behavior remains guarded by the matrix.

### Hostile Review

This slice improves large-screen composition and stops a concrete regression class: a dense creator workspace silently inheriting a generic page cap. It does not solve the whole workbench. The Workspace can still feel visually busy; persistent material-library storage, richer timeline drawing, multi-clip editing, undo/history, conversation-to-workbench continuity, deliberate phone access for lower-priority `链路`/`记录`, packaged/native proof, low-end performance and real-user approval remain `blocked`.

No hardware, scheduler, independent main-client transport, BLE, MQTT, credential handling, authorization token, model route or real-device binding changed. The evidence is focused browser/static UI evidence only, not final flagship acceptance and not physical-device evidence.

Quality dimension assessment: functionality `improved` for large-canvas Workspace layout and stage/inspector balance; safety `unchanged` because no output route changed; evidence integrity `improved` because static and real-browser geometry gates now reject the old cap; installation `unchanged`; compatibility `unchanged`; UX `improved` for large-screen composition while whole-workbench acceptance remains `blocked`; performance `unchanged` beyond a static low-cost background and build/browser evidence; maintainability `improved` through explicit Workspace-specific layout contracts; observability `unchanged`; security `unchanged`.

## 2026-08-11 Direct Timeline Clip And Channel Header Correction Slice

Base commit and rollback point: `fcbb508` (`checkpoint: add structured workspace repair intent`) on branch `GDDZ`. The inherited worktree already contains an in-progress direct-drag/multi-clip attempt in `SceneProjectPanel.vue`, `workspace.css`, `waveformProjectDraft.mjs`, browser verifier, layout contracts and this ledger. I inspected it before continuing rather than reverting it. No physical hardware, output scheduler, transport, credential, authorization token, model route or real-device binding is authorized or edited in this slice.

### Before Action

Actual-use script: the user is building one multi-device scene with DG-Lab, YCY EMS/cup/enema and CUNZHI01 in the same Workspace. They should click one or more compact waveform mini cards, drag them directly onto a concrete device/channel timeline lane, see multiple clips on the same lane when they drop several waveforms, and use the device header's A/B or typed channel capsules to enable or disable that channel without opening a right-side global channel deck. CUNZHI01 remains an independent brand with one visible device module whose E electrical envelope, M vibration, pressure/tiptoe/game-state semantics are not duplicated or recolored as the same output. YCY cup/enema generations must be named as product types and versions, not vague "一代" or "候选" rows.

False assumptions being corrected: earlier UI rounds still carried three backend-like habits. First, a `铺到轨道` batch button treated timeline assignment as a toolbar command instead of direct manipulation. Second, global A/B `通道轨道` switches lived inside "节奏与倒计时", away from the concrete device header where the user expects channel state. Third, a lane was effectively rendered as one waveform despite the new `clips[]` data seam, and CSS overrode clip rows back to a single top position. Those assumptions recreate the user's reported "AI scaffold" feeling even when isolated tests pass.

Defect-class sibling audit: the edited production surface is `SceneProjectPanel.vue` plus its CSS, project draft compiler and browser verifier. Sibling surfaces checked this round are compact `波形池`, expanded pool tools, device score headers, selected-track inspector, CUNZHI01 lanes, YCY generation naming, waveform project compiler, static layout contracts and production browser workflow. Broader siblings remain `blocked` for future slices: global judgment strip, Settings model/device/safety surfaces, pet compact/expanded geometry, SillyTavern compatibility and real main-client binding.

`ui-ux-pro-max` invocation evidence: reread `SKILL.md`, `quick-reference.md` and `pro-rules.md`. Ran design-system query `desktop creative tool direct manipulation timeline dense layout` with variance `7`, motion `5`, density `9`; UX query `drag drop direct manipulation keyboard alternatives timeline`; UX query `layout responsive visual hierarchy density scroll`. The exact query `dense creative timeline workspace drag drop device channels inspector` returned no database match, so I fell back to the skill's general direct-manipulation, accessibility, responsive, focus, no-horizontal-scroll and state-feedback rules. Adopted: direct click/tap primary interactions, keyboard alternatives, visible focus, current state near action, no hidden horizontal scroll, compact current-value controls and density that preserves real work objects. Rejected: minimal single-column marketing structure, large whitespace, hover-only discovery, decorative-only motion, all-monospace HUD and any stack migration away from Vue/Electron.

Aceternity/reference evidence: inspected the current Labs entry page plus the already-installed project registry evidence for `timeline`, `bento-grid`, `file-upload`, `focus-cards`, `draggable-card`, `stateful-button`, `floating-dock`, `background-lines/noise` and active capsules. Adopted: timeline spine, parent-device/child-lane hierarchy, direct drag affordance, compact stateful feedback and restrained signal ambience. Rejected: direct React/Tailwind/Radix/Motion imports, marketing hero blocks, infinite marquees, component-gallery dumping, floating dock as primary navigation and visual effects that displace STOP/status/timeline ownership.

One-step horizon: remove the visible and scripted `铺到轨道` path, retire the unused global channel options function, make material mini-card drag append one or more selected materials to the actual lane at the drop point, keep lane header channel buttons as the persistent channel toggle, and prove `trackEdits.clips[]` compiles to multiple scene clips.

Ten-step horizon: once direct assignment and multi-clip lanes are real, later slices can add delete/copy/split/undo/versioning and richer waveform drawing without adding another waveform gallery, row matrix or sidecar control board.

Hundred-step horizon: if the Workspace continues to model clips through detached command buttons, future DG-Lab/YCY/CUNZHI fleets will either lose official capability or sprawl into repeated pages. A direct NLE object model is the cheapest foundation for future main-client binding, generated waveforms, user templates, drift correction and safe physical dispatch.

Counterfactual: removing a batch assignment button could make keyboard-only or assistive workflows worse. Guard: clicking cards still selects them, drag is the primary spatial workflow, preview/hide/clear remain compact commands, static/browser tests cover focus/text-fit, and future precision/keyboard assignment can be added as an explicit accessible alternative after the visual object model is correct.

Baseline evidence: `node /Users/apple/.agent/verify-entrypoints.js` passed. Current inherited baseline before finishing the slice had stale verifier expectations for `.scene-project__lane-group-channels em`, `铺到轨道`, `二代候选`, `CUNZHI01 #1` and old YCY/CUNZHI add-device labels, while production code still contained unused `channelOptions`, `toggleElectricalChannel()` and `assignSelectedShelfMaterial()`. Focused baseline tests from the prior agent were green before its partial edits, but the tests had not been rerun after the current diff.

Planned falsification tests: static contracts must reject visible `铺到轨道`, `通道轨道`, `输出通道`, vague candidate copy, hidden global channel toggles and the old batch assignment function. Waveform draft tests must prove one concrete DG/YCY EMS lane can compile two waveform clips with different materials, start times, durations and loop counts. Browser verification must drag one or more selected mini-card waveforms onto a real lane, assert multiple `.scene-project__lane-clip` objects on that same lane, assert the device header channel button toggles the real lane enable state, and assert CUNZHI01/YKY labels remain product-specific without duplicate M tracks or fake candidate wording.

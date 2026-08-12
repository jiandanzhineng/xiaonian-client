# XiaoNian Waveform Workbench Design System: Signal Loom

Status: proposal, 2026-08-10. This master file is the reusable design-system
source for the GDDZ waveform workbench. It filters `ui-ux-pro-max` and
Aceternity references through XiaoNian's Vue/Electron product constraints.

## Design Intent

Signal Loom means one canvas where XiaoNian weaves waveform materials, concrete
device instances, channels, clips, loops, countdown, blockers and repair into a
single operational surface. It is bold enough to feel designed, but every visual
effect must improve task ownership, direct manipulation or state legibility.
The Chinese product doctrine is explicit: `专业级体感编排工作台`, `不是遥控器`,
`不是参数面板` and not list playback. The primary language is waveform shape,
rhythm, strength, drag to the timeline, lengthen, stack, align, loop, preview,
undo and selected-object inspection. Professional parameters are translation
and calibration from the same data model, not the first surface users must
decode.

The target is flagship-case product quality: beautiful, useful and intuitive at
the same time. "Apple-like" means disciplined priority, low-explanation default
paths, trustworthy state, direct manipulation, refined feedback, coherent
motion and smooth performance on target hardware; it does not mean copying an
Apple visual skin. A polished screenshot is not enough if the real workflow
still needs explanation, exposes internal jargon, hides the next action or
makes stop/recovery hard to trust.

Do not copy React, Tailwind, Radix or Motion component code from Aceternity into
production. Translate principles into semantic Vue, accessible HTML and project
CSS.

2026-08-13 plan-first gate: future Workspace UI work must start from
`docs/plan/2026-08-13-workbench-plan-first-masterplan.md`. A production slice is
valid only when it advances a named Block from that masterplan and names the
object model, actual user session, authoritative state, sibling surfaces and
verification evidence it changes. Isolated label, button, spacing, drawer,
theme or component-effect edits are not accepted as a whole product round.
The desktop deep-research report tightens the first block: Block 0 must converge
single-source track projection, time normalization, material-reference versus
clip-instance semantics, snap feedback, preview-target disclosure and control
semantics before project version persistence or visual retheming can be treated
as aligned progress.

## Adopt, Adapt, Reject

Adopt Bento hierarchy, timeline/progress spines, focus cards, direct input focus
affordance, stateful command feedback, file intake friendliness, visible drag
and resize boundaries, subtle signal-line ambience and functional hero focus.

Adapt purple/cyber/kinetic suggestions into sparse accents only. `--loom-signal`
and `--loom-current` are the default interaction colors; `--loom-experiment`
is reserved for candidates or optional skins. Use tabular figures for timers and
units, not an all-monospace HUD.

Reject newsletter/email flows, marketing-only hero blocks, infinite marquees,
scroll parallax as a core interaction, hover-only discovery, GPU-heavy shaders,
raw protocol forms as the default workflow, card piles, table-like device rows,
feature-reduced simple/expert splits and hidden required controls.

Rejected words do not reject the whole design-source result. If a future
recommendation contains both mismatched skin and useful interaction structure,
split it into `adopt / adapt / reject` and create an output-free visual sample
when the effect is hard to judge in prose. Purple cyber, marketing hero and
marquee are rejected as default production patterns, but their transferable
ideas can become candidate accents, functional hero focus or stateful timeline
motion when they serve STOP/status/device/channel/material/loop/countdown
legibility.

Rejected samples are also not discarded wholesale. Run a salvage pass before
moving on: keep material-pool structure, waveform thumbnails, body-feel tags,
current-value controls, stateful command feedback, timeline/progress spines,
parent-device/child-channel hierarchy, drag/resize affordance and transparent
template learning when they can be mapped to the current production client.
Reject standalone concept posters, fake data workbenches, component galleries
and any sample that cannot name the current Vue component, state contract,
user action and browser/Electron evidence it will improve.

## Tokens

| Token | Light | Dark | Purpose |
| --- | --- | --- | --- |
| `--loom-bg` | `#F5F1E8` | `#101512` | App background |
| `--loom-stage` | `#FFF9ED` | `#17201B` | Main workbench stage |
| `--loom-panel` | `#FFFFFF` | `#1B2720` | Device/module surface |
| `--loom-ink` | `#17211B` | `#F2F7EE` | Primary text |
| `--loom-muted` | `#66756C` | `#9EADA3` | Secondary text |
| `--loom-signal` | `#2FD07F` | `#44E093` | Primary action/playhead |
| `--loom-current` | `#0EA5A4` | `#36D1C4` | Current value/channel |
| `--loom-warm` | `#E9A93F` | `#F3C15A` | Template/learning highlight |
| `--loom-risk` | `#D94A4A` | `#FF6B64` | STOP/risk/blocker |
| `--loom-experiment` | `#7B61FF` | `#9A85FF` | Candidate/optional accent |

Typography: expressive rounded Chinese display face for key headings when
available; readable Chinese sans for body; tabular figures for timers, units
and track rulers. Do not use a full cyber mono UI.

Radius: workbench `28px`, device module `22px`, channel card `16px`, controls
`12px` or capsule. Elevation has three levels: stage, active module, selected
track glow.

Motion: 150-300ms, transform/opacity only, cause-effect only, interruptible and
disabled under reduced motion. Signal motion expresses playhead, selected track,
import progress or command state; it is not decoration.

## Component Rules

Start each production slice from the actual user session before choosing
components: current goal, trusted state, directly manipulated object, preview,
stop, undo, repair and contextual details. If the user must cross pages to
remember prerequisites or decode protocol/provider terms, the IA has failed
even if all controls render.

Use professional creator tools only as an object-model reference. The material
library supplies waveform assets; the central timeline owns time, clips, loop
spans, playhead and countdown; device instances own child capability tracks;
the inspector edits only the selected object; routing/protocol translation maps
the project to external devices. Do not turn the workbench into a browser-like
dump, giant gallery, row matrix, duplicate studio or detached control page.

The data and event model sets the visual ceiling. Signal Loom UI slices must
name the model they expose before styling it: source material records, concrete
device instances, typed capability lanes, clips/regions, playhead, selection,
history, preview, transparent templates, routing/translation and evidence.
The UI should reveal and manipulate these objects directly instead of hiding a
weak model behind parameter panels, console replicas, detached managers or
decorative components. Smart defaults and recommended projects are transparent
learning templates that write editable timeline objects; every edit needs
immediate feedback plus undo/cancel or safe recovery. Progressive disclosure
starts from the manipulated object and may not remove capability required at
that point of action.

Functional hero carries current scene, device group, total countdown, STOP,
safety/model/device status, next action and XiaoNian context. It is not a
marketing headline.

Unified material intake owns default waveforms, imported files, recordings and
future generated/favorited clips. Cards show waveform thumbnail, body-feel tags,
source, duration and output-free hold/hover preview.

Transparent templates write real timeline data. They must reveal device
bindings, channel assignment, starts, loop duration, loop count, countdown and
learning note. They are never black-box play buttons.

Device module starts with a device score header, then one NLE-style capability
lane stack. Each channel/typed endpoint is independently editable and shows
material, current value, start, loop, countdown and blocker in place while the
sidecar inspector edits only the selected lane.

Current-value controls expose value, unit, direct input and micro-adjust outside
the drawer. The drawer is only a preset library where users select, add or
remove common grades.

Professional parameters are same-surface translation and calibration evidence.
Body-feel controls and engineering values are two views of one state, not two
files or two modes.

Blockers explain cause, affected channel, safe fallback and repair path. A
disabled state without a reason is not accepted.

Never regress to remote-control or parameter-panel defaults. `遥控器式换波形`,
`列表播放作为主流程`, `参数面板优先`, `黑盒播放按钮`, split `新手模式/专业模式`,
`巨型图库` and `工程数字框作为默认主操作` are acceptance blockers even if a
screen looks visually polished.

Timeline Theater is the production hierarchy for the mature workbench. The
central timeline is the stage, not one card among many. The verifiable surface
contract should preserve `timeline-theater`, `canvas-dominant-stage` and
`timeline-theater-canvas` markers or equivalent future contracts: visible
outer explanatory board titles may step back, while the real object chain
`timeline -> concrete device instance -> typed capability lane -> clip/region`
steps forward. Material intake, device routing, templates, global defaults and
review summaries are service layers. On wide screens the inspector is a narrow
selected-object dock, not a second management board; collapsed defaults/review
summaries may be compact only if current values, expanded details and
accessibility meaning remain available. Geometry and real drag/drop-preview
evidence must prove canvas dominance; absence of horizontal overflow is not
enough.

Selected Object Lens is the first contract inside the selected-object dock. The
right inspector should begin by proving which timeline object the user is
editing: selected clip or track identity, concrete device/channel owner,
material/source, waveform miniature, start, duration, loop count and total
track span. The lens is a compact magnifier for the clip/region/lane, not a
second control center, global-default board, AI comments panel, log drawer or
protocol-parameter manager. Future protocol translation, blockers or XiaoNian
suggestions may attach to it only when they remain object-local, compact,
timeline-returnable and verified by browser geometry gates.

Magnetic Timeline Alignment is part of the direct-manipulation grammar. When a
clip or handle approaches the beginning of the timeline, the play/project
window or another clip edge, the lane should show a compact alignment guide and
snap to the meaningful time while preserving undo. Grid snapping is acceptable
only when the user can still see what happened and can continue dragging the
same object. A clip at the current end of a lane must be able to extend the
working horizon to the right; otherwise the timeline feels like a fixed
parameter bar. Do not replace spatial alignment with earlier/later buttons or
raw start-time boxes as the ordinary workflow.

Creative-tool references are filtered into four implementation rules: data
model first, object-local progressive disclosure, editable smart defaults, and
immediate feedback for drag/drop, snap, preview, loading, blocker, stop, undo
and degraded states. Vendor engine or performance claims are research leads
only until primary-source or current-run evidence exists.

Office/Fluent references are filtered into command architecture rules. The
workbench needs a stable command surface, not command fragments mixed into copy.
Undo/redo, save/version, timeline zoom, snap/grid and history live in a
timeline-stage toolbar, preferably along the top or top-left of the waveform
canvas. The toolbar may use icon plus short labels on desktop and icon-only
compact buttons on narrow widths, but every icon-only command needs an
accessible name, tooltip or long-press help, disabled reason and keyboard
alternative. Selected clip/device actions stay in the selected-object lens;
STOP and output authority stay in the global judgment strip. Do not import an
Office skin, giant ribbon or dense row of text buttons that steals the timeline.

Reference depth is a design-system input. Do not accept a reference because it
looks professional in a screenshot. For each mature tool, first capture the
maker's stated problem, official learning model, user controversy, psychology
principle and XiaoNian translation. Intuitive design means users can infer the
object, command owner, state, consequence, undo path and recovery path from the
surface. If a component or pattern cannot be traced back to that human model,
it remains decorative exploration and cannot close visual acceptance.

Classic reference study is mandatory, not optional flavor. Future workbench
rounds should actively mine Premiere Pro, Final Cut Pro, GarageBand, FL Studio,
Office/Fluent and adjacent creator tools through official manuals, workflow
examples, engineering notes, designer or architect interviews, user
controversies, training paths and interaction-design books. Each adopted idea
must be recorded as: original design dilemma, human psychology served, data or
event model, command owner, feedback loop, rejected copycat behavior and the
smallest XiaoNian falsification test. Naming a tool, copying a skin, adding
more buttons or producing a pretty sample does not satisfy this gate.

Timeline-stage command toolbar is now the accepted production direction for
Workbench history. Undo, redo and recent-action status belong to
`.scene-project__timeline-toolbar` in the timeline header, with save/version
kept disabled until persistence exists. The functional hero must not be
described as owning `刚刚 / 撤销 / 重做`; it owns XiaoNian judgment and repair
projection. The right lens owns selected-object commands only, while STOP and
output authority remain global.

## Acceptance Gate

A UI slice using this system remains blocked if it looks like a backend
terminal, top-level control center, plugin HUD, raw numeric table, row per
device/channel, feature-reduced preset remote, hidden expert drawer or generic
card pile. It also remains blocked if it is attractive but not intuitive:
default paths need explanation, current state is not trusted, stop/recovery is
unclear, motion has no task causality, or the primary object disappears behind
large cards/drawers. Polished mockups outside the real XiaoNian shell or
Workspace are exploration only. Browser/Electron evidence must cover the
project matrix before any visual acceptance claim.

Command acceptance is part of the same gate. If undo/redo appears inside a
sentence, only inside the right inspector, as a random card footer, or as one
of many equal text buttons without a stable toolbar position, the UI remains
blocked. If icon buttons are unlabeled to assistive technology, lack tooltip or
long-press explanation, hide disabled reasons, or cannot be reached by keyboard,
the compact toolbar remains blocked.

Model acceptance is part of visual acceptance. A slice cannot pass by changing
theme, type, spacing or component shape if the production surface still lacks
editable clips/regions, visible selection, current-object inspector ownership,
transparent template expansion, immediate feedback, undo/cancel, preview state
or routing evidence for the action it presents.

## Production Adoption Log

2026-08-10 `mock-tested`: the first sample-salvage slice landed in the real
`SceneProjectPanel.vue` material shelf. Material cards now show source, waveform
thumbnail, body-feel, duration, sample-count quality, current-track assignment
and output-free preview semantics. The implementation stays in Vue/CSS and does
not import Aceternity React/Tailwind/Motion code. Browser evidence caught and
fixed a `320px` first-lane visibility regression and `768px` material tag
clipping before the final matrix passed. This does not complete sortable
material management, richer animated/full waveform preview playback,
multi-clip editing, packaged/native evidence or real-user acceptance.

2026-08-10 `mock-tested`: the second production adoption slice turns the
material shelf into a workbench-local management layer. Material cards now keep
their source data read-only while the workbench can reorder visible cards,
lock an output-free preview state, hide it from the current workbench and
restore hidden materials. Hiding a material does not
delete `state.waveforms` and no longer rewrites already assigned timeline
tracks. The focused browser matrix caught and fixed hidden-material replacement,
`320px` first-lane loss and phone action-label clipping before passing. This
still does not complete persistent material-library management, richer
animated/full waveform preview playback, multi-clip editing, packaged/native
evidence or real-user acceptance.

2026-08-10 `mock-tested`: the third production adoption slice corrects the
material ordering interaction. User-facing forward/back order buttons are no
longer the primary material UI; sortable cards use a visible drag/reorder grip,
drop-target highlight, `already adjusted` shelf feedback and `Alt` plus
direction-key fallback for keyboard access. The implementation stays in
production Vue/CSS and does not import Aceternity React/Tailwind/Motion code.
The focused browser matrix proves direct desktop drag reorder, phone
accessibility labels, source-state reset after reorder, preview lock, hide,
restore, mobile first-lane visibility, 125% zoom and all required widths/themes.
This remains a workbench-local reorder layer, not persistent library
management, final hold preview, full multi-clip editing or real-user
acceptance.

2026-08-10 `mock-tested`: the fourth production adoption slice applies the same
direct-manipulation rule to selected timeline clips. The visible UI no longer
offers a `片段动作` palette with forward/back/shorten/lengthen buttons. The
primary model is the clip itself: drag the clip body to change start time and
drag start/end handles to resize duration. The outer `当前起点` control remains a
current-value input with micro-adjustment, while the expanded `起点档位库` only
saves, removes and selects common start values. Future timeline controls should
treat buttons as commands, precision inputs or accessibility alternatives, not
as the ordinary way to move objects in time.

2026-08-10 `mock-tested`: the fifth production adoption slice generalizes that
rule from selected clips to ordinary current-value controls. Value and lane
steppers in the production workspace no longer expose plus/minus remote buttons
as the main UI. The accepted grammar is visible range scrubbing plus exact
numeric input, with preset drawers reserved for selecting, saving and removing
common values. Browser evidence now changes global strength, inline lane
duration/loop/start and YCY cup motor values through range controls, while
static contracts reject buttons inside `.scene-project__value-stepper` and
`.scene-project__lane-stepper`. This does not finish the one-page workbench,
but it retires the button-operated continuous-value pattern.

2026-08-11 `mock-tested`: the sixth production adoption slice corrects the
default waveform-pool hierarchy. The production `波形池` now opens as compact
mini waveform cards, not a large management board and not a count-only summary.
Each default card keeps a thumbnail plus body-feel, duration and sample-density
metadata, while drag reorder, preview lock, hide and restore remain in an
explicit default-closed drawer. Mobile keeps the drawer summary and source
adapter buttons at 44px touch height by placing them on one control row rather
than shrinking hit targets. The same slice retires `Pulse/JSON` as native
source copy, treats DG-Lab as `导入文件`, YCY as `录制动作`, and uses track-aware
material headings for electrical, cup, pump and vibration endpoints. The
browser matrix covers required widths/themes/sources, continuous resize,
125% zoom, keyboard order, compact and expanded pool states, and output-free
`编排检查`. This improves hierarchy but does not close final acceptance:
persistent material records, richer full preview playback, multi-clip editing,
large-width global composition, deliberate phone access for lower-priority
link/log panels, packaged/native and real-user evidence remain blocked. Later
sampling-policy and compact-dock slices supersede the original tablet strip and
raw sampling debt; the later natural-preview slice upgrades the basic card-level
preview requirement; this entry remains historical for that round.

2026-08-11 `mock-tested`: the seventh production adoption slice replaces the
old transport/pill summary with a task-bearing XiaoNian command hero and moves
the device/channel visualization to the current NLE lane contract. The hero
keeps XiaoNian judgment, selected track, waveform, device count, enabled-track
count, countdown, blocker state and output-free `检查编排` in one focal region.
Each concrete device group now verifies as a score header plus one
`.scene-project__lane-stack--nle`; A/B or typed capabilities keep current-value
chips, material/start/loop/countdown metadata, timeline canvas, clip body and
resize handles in the lane. Browser evidence first caught a verifier drift
where CUNZHI01 and YCY cup add-device checks clicked hidden device sidecar
content; the verifier now opens the real sidecar before those checks instead of
forcing invisible controls. This stabilizes the focused browser matrix but does
not complete one-page user acceptance, richer material records, multi-clip
editing, packaged/native evidence, low-resource proof or real-user acceptance.

2026-08-11 `mock-tested`: the eighth production adoption slice makes expanded
`波形池` multi-select truthful. The visible batch command is now `铺到轨道`,
with a current in-place hint showing how many selected waveform cards can be
laid onto editable electrical tracks. The assignment plan starts at the
selected track, prefers sibling A/B tracks inside the same concrete device, and
then falls back to other compatible electrical lanes; typed cup, enema,
vibration and sensor lanes are not rewritten by waveform batch assignment. The
same compact pool reports `已铺 N 轨` after execution and stays in-place for
preview, hide and restore. Browser evidence covers all required widths,
themes, sources, continuous resize, 125% zoom, keyboard order and output-free
plan-only compilation. This removes a fake multi-select interaction but does
not complete persistent materials, richer animated/full waveform preview,
undo/history, full multi-clip editing, packaged/native proof, low-resource
proof or real-user acceptance.

2026-08-11 `mock-tested`: the ninth production adoption slice makes compact
`波形池` mini cards naturally previewable source objects. Production Vue now
separates locked preview from transient preview intent: hover, keyboard focus
and touch-style press start an output-free preview in the same card, while
pointer leave, blur, release/cancel and Escape clear it. The card shows
`预览 · 不输出`, updates accessible copy, preserves click/tap selection and
expanded batch actions, and does not create a tooltip board, drawer, gallery or
hover-only critical path. Browser verification covers hover, focus, Escape,
press/release, drag reorder, `铺到轨道`, hide/restore, continuous resize,
125% zoom, keyboard order and output-free plan-only compilation. The run also
caught and fixed action-feedback priority regressions where preview hid
`已调整顺序` and reorder confirmation hid `已铺 N 轨`. This closes the basic
card-level hold/hover/focus/press preview requirement; persistent material
records, animated/full waveform preview, undo/history, multi-clip editing,
packaged/native proof, low-resource proof and real-user acceptance remain
blocked. The same slice also removes visible `输出-free` copy from the
production Workspace in favor of user-readable `不输出设备` semantics; the
technical `output-free` term remains only in evidence records.

2026-08-11 `mock-tested`: the tenth production adoption slice turns the
single material-pool idea into a basic record seam. DG-Lab `导入文件` and YCY
`录制动作` now produce same-contract `materials.waveforms` records with source
labels, record kinds and track semantics instead of living only as source
states. The real compact `波形池` adds a semantic favorite control, stores
order/hidden/favorite ids under `xiaonian.signalLoom.materialRecords.v1`, and
keeps favorited mini cards visible after reload without mutating source
waveforms, chat memory or assigned timeline tracks. This prevents future
 duplicate DG-Lab galleries, YCY recording boards or separate favorite pages.
It is still only a local seam: durable imported payloads, generated materials,
dedupe, delete/restore history, undo/version migration, animated/full preview,
packaged/native proof, low-resource proof and real-user acceptance remain
blocked.

2026-08-11 `mock-tested`: the eleventh production adoption slice adds a
material identity and same-shape recognition seam to the compact `波形池`.
Every library, DG-Lab import and YCY recording material now carries an exact
signature plus a same-shape key; compact mini cards show `同形 N` in place so
the user can recognize likely duplicates without opening another gallery or
losing the timeline. The first browser matrix caught a `768px` title-clipping
regression caused by adding the hint as normal text. The accepted pattern is a
tiny in-card badge over the waveform thumbnail: status stays attached to the
object, but title, waveform preview and current values keep their space
priority. This is recognition only, not automatic merge, deletion, ranking,
backend library storage or final product acceptance.

2026-08-11 `mock-tested`: the twelfth production adoption slice makes embedded
source adapters intake-only again. The Workspace source panel now says
`加入统一时间线`, and the generic waveform, DG-Lab file and YCY recording
 components hide old trial/replay/microphone-follow execution controls whenever
they are embedded with `intakeOnly`. Standalone compatibility mode still keeps
the old guarded flow for migration comparison, but the primary workbench no
longer presents a second device selector, confirm-play area, stop button or
hidden legacy playback studio under the timeline. This adopts the Signal Loom
rule that sources supply materials while the timeline/inspector own execution,
preview, routing, blockers and stop/recovery. It is a focused ownership repair,
not final flagship workbench acceptance.

2026-08-11 `mock-tested`: the thirteenth production adoption slice strengthens
the functional hero by turning XiaoNian from a one-line ellipsis status into a
compact same-surface task bubble. `commandHeroProjection` now separates state
label, current judgment and `下一步` repair/action copy, while the hero still
keeps current track, waveform, device count, enabled tracks, countdown and
`检查编排`. The adopted component-library ideas are stateful feedback,
focus-card emphasis and active capsule language; the rejected pieces are chat
drawer duplication, marketing hero blocks, Dynamic-Island mimicry and any
React/Tailwind/Motion import. The browser matrix proves the bubble stays
visible with the timeline and first lane, but this is not final flagship
acceptance for the whole Workspace.

2026-08-11 `mock-tested`: the fourteenth production adoption slice gives the
Workspace a real large-canvas mode instead of letting a dense creative tool
inherit the generic `1280px` page cap. `.native-page.waveform-workspace` now
uses a bounded `1740px` canvas on large displays; `.scene-project__board-shell`
keeps the inspector in a compact `244..286px` support lane while the timeline
stage takes the remaining width; and `.scene-project__surface::after` adds a
static low-cost Signal Loom grid/line ambience. This adopts Aceternity timeline,
bento and background-line principles only as Vue/CSS layout evidence. It
rejects animated GPU line effects, random gradient movement, marketing hero
shells, direct React/Tailwind/Motion imports and any widening that turns the
sidecar into a second management board. Browser verification now rejects a
1920px return to the old centered cap, requires the board shell to exceed
1500px, and keeps the existing 320..1920 text-fit, first-lane and output-free
matrix. This improves large-screen composition but does not close final
flagship acceptance, real-user approval, packaged/native proof or hardware
evidence.

2026-08-11 `mock-tested`, superseded on 2026-08-13: the fifteenth production
adoption slice added the Workspace reversible-action trust layer. The original
landing placed a compact `刚刚 / 撤销 / 重做` dock in the command hero; that
placement is now rejected as a command-ownership compromise. The accepted
history implementation remains the bounded Workspace-local history wrapper,
but the visible command surface belongs to the timeline-stage toolbar. This
keeps template apply, undo and redo on the exact production surface while
aligning with Office/Fluent quick-access discipline and creator-tool timeline
ownership. Persistent project history, cross-surface history, multi-clip
versioning, packaged/native proof, low-resource proof, real-user approval and
hardware evidence remain blocked.

2026-08-11 `mock-tested`: the sixteenth production adoption slice connects the
Workspace hero to the real XiaoNian conversation without duplicating chat. The
compact `问小念` action turns the current source, selected track, waveform,
device count, enabled tracks, countdown, blockers and XiaoNian judgment into a
draft in the authoritative conversation composer. It does not auto-send, call a
model, call output routes, or create a Workspace chat drawer. This adopts
Aceternity prompt-entry, stateful-button, floating-dock and timeline continuity
principles as a small contextual handoff; it rejects vanish-particle effects,
rotating placeholders, marketing hero chat boxes, unauthorized chat-conversation
blocks, React/Tailwind/Motion imports and any interaction that displaces the
timeline, STOP/status or user send control. `DesktopShell.vue` now keeps the
Workspace in a stable `KeepAlive`; browser evidence proved the draft handoff and
return-to-workbench state preservation. This remains focused continuity
evidence, not final flagship acceptance, structured AI repair, packaged/native
proof or hardware evidence.

2026-08-11 `mock-tested`: the seventeenth production adoption slice gives the
authoritative XiaoNian conversation a compact Workspace provenance capsule.
`chatDraftContext` lets the composer show `来自工作区`, selected track, waveform,
device count, enabled tracks and countdown beside `回工作区` and `只保留文字`.
This adopts current-object focus, prompt-entry clarity and compact stateful
actions while rejecting raw prompt dumps, large handoff cards, duplicate
Workspace chat panels, hover-only disclosure and automatic model/device
execution. Browser evidence proves dismiss-with-draft-preserved and return-to-
Workspace behavior. This is still a small context-projection seam; structured AI
repair intents, cross-surface history, final flagship acceptance, packaged/native
proof and hardware evidence remain blocked.

2026-08-11 `mock-tested`: the eighteenth production adoption slice turns the
Workspace provenance capsule into a selected-object repair seam. The real
handoff now carries a safe product-level `anchor` and `repairIntent`; the
conversation capsule shows the repair intent and its primary action becomes
`定位轨道` when the carried object is a track. Returning to Workspace creates a
`workspaceFocusRequest`, preserves source context, reselects the exact
`data-track-key` lane and focuses it without sending chat, starting preview or
touching output. This adopts stateful-button feedback, timeline continuity,
focus-card current-object emphasis and active capsule language while rejecting
React/Tailwind/Motion imports, chat drawers, component-gallery repair cards and
any model/device auto-execution. Browser evidence first caught an accessible-
name mismatch for `定位轨道`; the final matrix proves repair text, dismissal,
repeated handoff and exact `YCY EMS V2 #1 · B 通道` reselection. This is
selected-track continuity only; Settings/pet/game/story/voice repair capsules,
model suggestion-to-editor-intent review, persistent comments, packaged/native,
low-resource, real-user and hardware evidence remain blocked.

2026-08-12 `mock-tested`: the nineteenth production adoption slice reinforces
selected-object inspector ownership. The real sidecar now declares
`data-layout="selected-object-dock"`, keeps the selected track editor first,
replaces the old global-default sidecar panel plus `.scene-project__control-deck`
with a compact `.scene-project__default-dock`, and turns recommended projects
from a drawer/card board into `.scene-project__template-rail` /
`.scene-project__template-chip`. This adopts current-object focus, compact
stateful controls and timeline-supporting template chips while rejecting global
parameter boards, giant template galleries, hidden sidecar control centers,
long visible history logs and any Aceternity runtime import. Static and browser
contracts now reject the old class shapes and measure dock/rail budgets. This
is a focused ownership/density repair only; the annotated user screenshot still
blocks full workbench acceptance for global status, source intake, fleet/header
height, timeline visual dominance and right-inspector form density.

2026-08-12 `mock-tested`: the twentieth production adoption slice makes the
timeline visual model honest for same-lane multi-clip work. The aggregate
electrical lane waveform now samples every clip on the concrete cell rather
than only the first source clip, and each clip body renders a small
non-interactive waveform preview for its own material. This adopts timeline/
progress, draggable-card and chart accessibility principles: the canvas shows
the lane-level trend, the clip shows the local shape, text stays readable and
drag/resize handles remain the only direct manipulation affordances. Static
contracts and the current browser shard reject first-clip-only rendering and
text-only clip pills. This improves model truth but does not close whole-
workbench flagship acceptance, 320 deep-interaction stability, persistent
material storage, animated preview, packaged/native proof or hardware evidence.

2026-08-12 `mock-tested`: the twenty-first production adoption slice adds the
Selected Object Lens to the real right inspector. `SceneProjectPanel.vue` now
derives `selectedObjectLens` from the selected track, selected clip, material
and timing model; the dock renders `data-layout="selected-object-lens"` before
the current-value controls. It shows clip/track identity, device/channel owner,
material text, a 24px waveform miniature and four concrete metrics: start,
clip duration, loop count and track span. This adopts the current-object focus
from lens/focus-card/stateful-feedback references while rejecting React/
Tailwind/Motion imports, giant boards, drawers and detached managers. Static
contracts and browser shards at `1440/light/library` and `320/light/library`
prove the selected second timeline clip appears in the lens with real SVG
points, concrete timing labels, compact height, output-free preview, stop and
zero verifier residue. This is focused inspector ownership evidence only; the
whole Workspace still needs flagship composition, persistent material/project
storage, animated preview, packaged/native proof, low-resource proof,
real-user approval and hardware readback before acceptance.

2026-08-13 `mock-tested`: the twenty-second production adoption slice adds
magnetic alignment feedback to real timeline dragging. `SceneProjectPanel.vue`
now resolves move and resize operations against lane/project/sibling anchors,
renders a compact `.scene-project__snap-guide` while dragging and allows clip
body movement to extend the editable horizon instead of clamping at the current
lane end. The browser shard proved snap-to-start, undo restoration, ordinary
body drag to a later grid-snapped start, end-handle resize and output-free
preview/stop with zero verifier residue. This adopts timeline/progress,
magnetic-button and draggable-card principles while rejecting new nudge-button
palettes, parameter-panel-first movement and component imports. It remains a
focused interaction slice; whole-workbench flagship composition, richer
waveform drawing, persistent project/material storage, packaged/native proof,
real-user approval and hardware evidence remain blocked.

2026-08-13 `mock-tested`: the twenty-fourth production adoption slice moves
local Workbench history commands to the real timeline stage toolbar. The
production `SceneProjectPanel.vue` header now owns recent-action status, undo
and redo through `.scene-project__timeline-toolbar`; the functional XiaoNian
hero no longer owns `刚刚 / 撤销 / 重做`. This adopts Office/Fluent stable command
ownership plus Aceternity stateful/timeline/focus principles while rejecting a
Ribbon skin, giant command rows, component imports and fake persistence claims.
The browser-recovery pass caught a broad timeline-theater CSS selector that
hid every nested toolbar `span`; static contracts now reject that selector and
the current browser shard proves visible toolbar/history at `1440/light/library`
and `320/light/library`, with output-free preview/stop and zero verifier
residue. This is focused local editor-history placement evidence only;
subsequent save/version evidence is recorded under the Block A local project
version foundation. Cross-surface history, full matrix, packaged/native,
real-user and hardware evidence remain blocked.

2026-08-13 `mock-tested`: the twenty-fifth production adoption slice replaces
the fake `版本待接` toolbar placeholder with a real in-place local project
version panel. `SceneProjectPanel.vue` now opens `.scene-project__version-panel`
from the same timeline toolbar, letting the user name and save a local version,
see timestamp/summary/list state, restore a version, retry storage errors and
undo a restore through the shared Workspace history. `workbenchProjectVersions.mjs`
defines the `xiaonian.workbench.project.v1` local snapshot boundary and rejects
secret, provider-key, physical-device identifier, endpoint, private-chat,
hardware-authorization and consent fields. Browser shards at `1440/light/library`
and `320/light/library` prove save, sanitized storage audit, restore, undo
restore, reload persistence and cleanup on the real production surface. This is
local-browser project-version evidence only; cloud sync, CRDT collaboration,
file import/export, backend project library, packaged/native persistence,
real-user acceptance and hardware rollback/readback remain blocked. The next
default design-system slice is Block B unified material library/source
consolidation.

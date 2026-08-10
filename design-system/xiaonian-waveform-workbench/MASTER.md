# XiaoNian Waveform Workbench Design System: Signal Loom

Status: proposal, 2026-08-10. This master file is the reusable design-system
source for the GDDZ waveform workbench. It filters `ui-ux-pro-max` and
Aceternity references through XiaoNian's Vue/Electron product constraints.

## Design Intent

Signal Loom means one canvas where XiaoNian weaves waveform materials, concrete
device instances, channels, clips, loops, countdown, blockers and repair into a
single operational surface. It is bold enough to feel designed, but every visual
effect must improve task ownership, direct manipulation or state legibility.

Do not copy React, Tailwind, Radix or Motion component code from Aceternity into
production. Translate principles into semantic Vue, accessible HTML and project
CSS.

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

Functional hero carries current scene, device group, total countdown, STOP,
safety/model/device status, next action and XiaoNian context. It is not a
marketing headline.

Unified material intake owns default waveforms, imported files, recordings and
future generated/favorited clips. Cards show waveform thumbnail, body-feel tags,
source, duration and output-free hold/hover preview.

Transparent templates write real timeline data. They must reveal device
bindings, channel assignment, starts, loop duration, loop count, countdown and
learning note. They are never black-box play buttons.

Device module starts with a device score header, then shared device time window,
then local channel deck. Each channel/typed endpoint is independently editable
and shows material, current value, start, loop, countdown and blocker in place.

Current-value controls expose value, unit, direct input and micro-adjust outside
the drawer. The drawer is only a preset library where users select, add or
remove common grades.

Professional parameters are same-surface translation and calibration evidence.
Body-feel controls and engineering values are two views of one state, not two
files or two modes.

Blockers explain cause, affected channel, safe fallback and repair path. A
disabled state without a reason is not accepted.

## Acceptance Gate

A UI slice using this system remains blocked if it looks like a backend
terminal, top-level control center, plugin HUD, raw numeric table, row per
device/channel, feature-reduced preset remote, hidden expert drawer or generic
card pile. It also remains blocked if it implements a polished mockup outside
the real XiaoNian shell or Workspace instead of improving the current
production surface. Browser/Electron evidence must cover the project matrix
before any visual acceptance claim.

## Production Adoption Log

2026-08-10 `mock-tested`: the first sample-salvage slice landed in the real
`SceneProjectPanel.vue` material shelf. Material cards now show source, waveform
thumbnail, body-feel, duration, sample-count quality, current-track assignment
and output-free preview semantics. The implementation stays in Vue/CSS and does
not import Aceternity React/Tailwind/Motion code. Browser evidence caught and
fixed a `320px` first-lane visibility regression and `768px` material tag
clipping before the final matrix passed. This does not complete sortable
material management, real hold preview, multi-clip editing, packaged/native
evidence or real-user acceptance.

2026-08-10 `mock-tested`: the second production adoption slice turns the
material shelf into a workbench-local management layer. Material cards now keep
their source data read-only while the workbench can reorder visible cards,
lock an output-free preview state, hide it from the current workbench and
restore hidden materials. Hiding a material does not
delete `state.waveforms` and no longer rewrites already assigned timeline
tracks. The focused browser matrix caught and fixed hidden-material replacement,
`320px` first-lane loss and phone action-label clipping before passing. This
still does not complete persistent material-library management, true hold
preview playback/animation, multi-clip editing, packaged/native evidence or
real-user acceptance.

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
persistent material records, true hold/hover preview, multi-clip editing,
global strip density, diagnostic sampling policy, packaged/native and real-user
evidence remain blocked.

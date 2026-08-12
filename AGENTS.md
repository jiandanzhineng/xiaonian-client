# XiaoNian Repository Rules

This file applies to the entire repository.

## Required Context

Before product, safety, UI, integration or release work, read:

- `docs/plan/product-roadmap.md`
- `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`
- `docs/plan/2026-08-13-workbench-plan-first-masterplan.md`
- `docs/test/current-verification-matrix.md`
- `docs/plan/2026-08-04-xiaonian-client-repository-migration.md`
- `integrations/sillytavern/README.md`

For substantial work, maintain `docs/plan/managed-delivery-ledger.md` and
`docs/agent/quality-decay-ledger.md`. Start each behavioral round from a
recoverable commit, record the rollback point, and do not amend checkpoints.

## Repository Boundary

XiaoNian owns the companion UI, local backend, AI orchestration, safety policy,
output scheduling, waveforms, voice preferences, Electron shell and
SillyTavern integration.

The independent control panel owns device discovery, connections,
capabilities, provisioning, firmware, BLE, BLUFI, MQTT and the device registry.
This repository must not contain a control-panel source copy, device runtime,
firmware or broker. Only `backend/services/controlPanelClient.js` may know the
control-panel URL and HTTP/SSE route shapes.

`MrLing1202/st-iot-bridge` and `MrLing1202/ycy-controller-public` are
first-party/user-authorized source references for this project. They may be
fully audited and fused, while still passing secret, binary, dependency and
safety-boundary review. `ycy-controller-public` is not the full YCY/Yokonex
brand boundary: YCY/Yokonex and DG-Lab/郊狼 must each keep a brand-level
protocol/interface/waveform/ecosystem matrix based on official docs first, then
licensed third-party references. Non-user-authored code is never copied before
license and clean-room boundaries are verified.

The frontend calls relative XiaoNian `/api/*` routes. The SillyTavern server
plugin is a loopback-only thin proxy to XiaoNian. `integrations/sillytavern/`
is the single plugin source and must not be duplicated in the application
archive.

## Safety

- Use only explicitly created virtual devices unless the user separately
  authorizes a named physical device and exact output scope.
- Nonzero output requires enabled settings, current safety consent, a fresh
  device snapshot, capability support and a valid watchdog lease.
- The pre-output watchdog state may be `idle`; `active` is safe only when its
  lease is valid. Unknown, expired, blocked and shutdown states fail closed.
- Keep per-output duration limits and automatic stops independent of the
  watchdog TTL.
- A failed channel stop must retain a dangerous state or escalate to stop-all;
  it must never be recorded as inactive success.
- Disabling control, revoking consent, disabling a channel or reducing an
  active safety limit stops outputs immediately.
- Normal Electron/backend exit performs bounded channel stops followed by
  control-panel stop-all.

Physical acceptance requires command evidence, target-value device readback,
automatic-stop readback and a final explicit readback with every output at
zero. HTTP success, simulator output and sent commands are not hardware proof.

## Evidence Language

Use these terms exactly:

- `implemented`: code exists but execution is not claimed.
- `mock-tested`: automated behavior passed with a mock or simulator.
- `fresh-install-tested`: passed from an empty temporary installation.
- `hardware-tested`: passed on an identified physical device with readback.
- `blocked`: required evidence is missing; state the next action.

## Secrets

Never print, persist, screenshot or commit provider keys, tokens or passwords.
Provider keys are backend/Electron process environment only. Do not forward
them to Vite or return them from settings APIs, including masked values.

## UI

Emergency stop, connection state and safety state have the highest visual
priority. Do not hide available commands at responsive breakpoints. Validate
light/dark themes, empty/error/long-text states and widths 320, 375, 768, 1024,
1440 and 1920. Check horizontal overflow, clipping, overlap, focus order and
touch targets. Build success alone is not UI evidence.

For the waveform Workspace browser verifier, the ordinary
`npm run verify:waveform-workspace:browser` path is a full-speed, full-matrix
local run and must perform automatic verifier cleanup in `finally` plus a
project-scoped residual-process scan before it can be counted as evidence.
The ordinary wrapper owns this speed policy: it must force
`XIAONIAN_VERIFY_LOW_MEMORY=0` unless the operator explicitly passes
`--low-memory`, so stale shell environment does not silently turn the normal
path back into the slow conservative profile. Use
`npm run verify:waveform-workspace:browser:preview` for a fast current-build
visual screenshot shard before design discussion; it still pre-cleans, builds
the current production artifact by default, preserves screenshots, then runs
the same cleanup/residual gate. Preview evidence helps the user see the real
program quickly, but it never replaces the full visual acceptance matrix.
Use `npm run verify:waveform-workspace:browser:exhaustive` when every library
deep interaction point must run, and `npm run verify:waveform-workspace:browser:raw`
only for debugging the verifier itself. A browser run that requires manual
Activity Monitor cleanup, leaves verifier/Vite/Playwright/Chromium descendants,
or skips the cleanup gate is `blocked` even if the assertions were green.

Aceternity Labs is installed as shadcn/Codex MCP reference tooling and a project
registry, not as the product design source of truth. Use it only after
`ui-ux-pro-max` and project rules have selected the real UX constraints. Adapt
ideas into Vue/Electron/CSS with evidence; do not directly import React,
Next.js, Tailwind, Radix or Motion component code, and do not let polished
effects reintroduce duplicate control centers, brand pages, plugin HUDs or
backend-terminal patterns.

For UI work, "use the component library" means a breadth-first reference pass,
not conservative sampling and not dumping components. Each substantial UI round
must inspect the current registry/list pages and at least the relevant
Aceternity families for timeline/progress, bento/layout density, tabs or active
capsules, dock/quick anchors, file/material intake, focus cards, stateful
buttons, draggable/resizable surfaces, background/noise/line ambience, loading
and empty/error states. Record the adoption/rejection table in the ledger before
claiming implementation. If the visible result still reads as raw tables,
single-row per-channel forms, detached control pages, professional numeric boxes
as the main workflow, hidden "expert" drawers, or timid visual polish that does
not improve task flow, visual acceptance is `blocked` even when tests pass.

Hero-style composition is allowed when it is task-bearing. A functional hero may
summarize the current mission, safety state, device group, countdown, active
tracks, next action and emotional identity in one polished focal region. Reject
only marketing-only hero blocks that displace STOP/status, hide controls below
the fold, replace workflow depth with a slogan, or make the client feel like a
landing page rather than a usable product.

External mockups, visual samples and design-system previews are reference
inputs, not product surfaces. A failed or rejected sample may still contribute
useful structure, but only after an explicit salvage pass maps each adopted idea
to the current XiaoNian client, a real component, a real state contract and a
real user action. Keep transferable ideas such as material pools, current-value
controls, timeline/progress feedback, parent-device/child-channel hierarchy,
drag/resize affordance and status repair. Reject standalone concept posters,
fake workbenches, component-gallery screens, hero-only showcases and any sample
that invents parallel data or hides the actual Workspace, STOP, device/channel
state, blockers, repair paths or source-of-truth editor. If a later UI slice is
not anchored to `SceneProjectPanel.vue`, the native shell or another current
production surface with current-browser evidence, visual acceptance is blocked
even when the sample looks polished.

Raw visual labels such as App Store landing, pink/dark theme, Fira technical
typography, cyber palette or kinetic motion are candidates, not automatic
approvals or automatic bans. Do not reject the whole direction before showing a
small output-free sample when the effect is hard to judge in words. The
salvage rule for XiaoNian is specific: App Store landing may contribute real
screenshot framing and strong task-bearing focus; pink/dark may contribute
emotional light, accent gradients and selected-state warmth; Fira Code/Fira
Sans may serve numeric values, telemetry, timeline chips and technical
readouts. Reject marketing-only hero copy, infinite marquee, global purple/
cyber skin, all-monospace body text, decorative parallax, download-page
funnels and anything that displaces STOP/status/workflow depth.

2026-08-10 user correction is binding: these UI/library requirements must not
remain conversation-only. Each later UI round must update the closest
requirements, managed ledger and verification matrix when the user's critique
changes acceptance, priority or defect class. The intended surface is a
one-page, natural, polished operational workspace where device instances,
channels, materials, waveform clips, loops, total countdown, blockers and
repair actions are manipulated in context. It is not acceptable to reduce
official capability to a few simplified gears, spread every device/channel as a
separate row, hide necessary controls behind an expert layer, or claim
Aceternity was "used" when the result remains conservative scaffolding.

2026-08-11 whole-workbench review is binding: the current production workspace
is user-rejected as globally confusing, responsibility-overlapped and hard to
use. Do not treat focused layout/test improvements as product acceptance while
the overall experience still feels like patched-together controls, repeated
owners, oversized cards, weak visualization, awkward copy, scattered buttons
or detached expansion menus. The pink App Store/Fira sample is liked as a
clean integration direction, not as permission to reduce capability or build a
marketing shell. Future production UI slices must first merge duplicate
responsibilities, define the single user task and object hierarchy, then
translate complete capability into one polished composition with status,
dialogue, materials, devices, channels, timeline, inspector and repair in
context.

2026-08-13 plan-freeze correction is binding: do not continue XiaoNian
Workspace work as a sequence of isolated button, label, spacing, color,
foldout or card tweaks. Before changing production code for any Workspace,
Settings/control, material, timeline, device-lane, repair, pet or related UI
slice, first write or update the active Block freeze card in
`docs/plan/2026-08-13-workbench-plan-first-masterplan.md` and the quality
ledger. The freeze card must name the actual user session, unique object model,
authoritative state owner, duplicate responsibilities to remove, sibling
surfaces to inspect, adopted/rejected reference principles, exact production
seams, falsification tests, browser/Electron evidence, rollback point and
explicit non-goals. A single copy/text/spacing/theme/component adjustment may
be an implementation step inside a Block, but must not be reported as a
complete product round. If new reading changes the model or acceptance, update
the freeze card before continuing code; if it only adds inspiration, do not let
it derail the planned implementation batch.

2026-08-11 reflection hardening is binding: when the user points out several
examples from the same UI defect class, the next round must first record a
defect-class card in the ledger, then audit sibling surfaces before changing
pixels. Required sibling set for XiaoNian UI is: cold-start conversation,
Workspace waveform/scene project, material/file intake, global judgment strip,
Settings device/control/model/diagnostics, global pet compact/expanded states
and SillyTavern compatibility. The record must name the false assumption,
space budget affected, interaction semantic violated, surfaces checked,
blocked siblings and falsification test. A patch that fixes only the latest
screenshot while leaving the same pattern nearby is not an accepted round.

2026-08-11 actual-use-first hardening is binding: XiaoNian UI work must begin
from the user's lived session, not from a list of features, device brands,
source repositories, protocol fields or attractive components. Before changing
the Workspace, Settings, global strip or pet surfaces, write the shortest
realistic task script: what the user wants to do now, what state they must
trust, which concrete object they manipulate, how they preview, stop, undo or
repair, and which supporting detail stays contextual instead of becoming a
page. If the default view exposes many buttons but the user cannot naturally
complete a one-page task, must flip pages to remember model/device/safety
state, or must read engineering terms before acting, the round remains
blocked even when build and browser checks pass.

The product bar is flagship-case quality: beautiful, useful and intuitive
together. "Apple-like" is interpreted as disciplined priority, low-explanation
default paths, trustworthy state, direct manipulation, refined but restrained
feedback, coherent motion and smooth performance on target hardware, not as a
request to copy Apple's visual skin. XiaoNian UI acceptance is blocked by any
AI-scaffold feel: oversized empty hero, card piles, ambiguous controls,
engineering jargon as primary copy, unclear stop/recovery, hidden next action,
decorative effects without task causality or one-off screenshots that do not
survive real interaction.

Every XiaoNian operational surface needs a viewport space budget before visual
acceptance. At `320`, `375`, `768`, `1024`, `1440` and `1920` widths, the
current task, safety/STOP path, status/repair projection and at least one real
work object must remain visible without hidden horizontal scroll, count-only
summaries, oversized buttons/cards, duplicate source panels or detached
management boards. Collapsed material, preset, device or channel controls must
retain concrete current values, thumbnails, labels, units, blockers or preview
metadata. Expansion must grow in place and reveal operations without moving
the user away from the timeline/device context.

XiaoNian workspace hierarchy must show concrete user objects, not implementation
rows. A concrete device instance is a parent module; A/B channels, cup motors,
enema pumps, CUNZHI01 electrical/vibration/pressure/game-state endpoints and
other typed capabilities are child lanes or controls inside that module. Adding
a device is never called adding a material. Waveform/material language is
reserved for waveform clips, recordings, generated patterns and imported files.
If a UI change cannot keep device, channel, material, current values, loop/time
and blocker state visible in one task context, the issue is an information-
architecture defect rather than a reason to create another page, drawer or
giant card grid.

Organize complete user tasks, not source modules or pages. Each capability has
one authoritative editor; other surfaces may project the same state, perform a
safe reversible shortcut or deep-link to that editor. Required device, control,
safety and model state must appear beside the action that consumes it so users
do not switch pages merely to remember prerequisites.

The desktop shell owns the single global `全局高级判断与快捷控制` strip for
device, output, safety, model, chain/link and command-record judgment. Settings
must not host a duplicate advanced judgment cockpit. Device status, realtime
control and device-related settings consume one authoritative state but do not
form a standalone control-center destination. Persistent authorization, safety,
limits and guarded channel tests belong to `设置 / 设备与控制`; raw telemetry,
sampling, capabilities and audit belong to `设置 / 高级诊断`; waveform target
mapping and multi-device scene execution belong to `工作区`. Task surfaces must
project their own prerequisites through the same source, repair the exact
blocker and return without losing context. Do not recreate a top-level device,
control, control-center or brand editor.

Generic waveforms, YCY recording/audio and DG-Lab Pulse are inputs to one
waveform/scene project, not peer products. Use `波形库`; present Pulse as a file
adapter. DG-Lab, YCY and CUNZHI01 electrical hosts compile canonical electrical
tracks through capability-aware adapters. YCY cup/enema and CUNZHI01 non-
waveform actuators use separate typed scene tracks on the same monotonic clock.
UI wording is not implementation evidence: cross-brand execution stays blocked
until schema, compiler, scheduler, readback, drift, disconnect and final-zero
contracts have executable virtual-device proof.

The waveform workspace uses NLE-style composition as a product method, not as
a music-app skin. Keep one canvas, one project model and one parameter truth:
do not create separate beginner/pro modes or simplified/professional files.
Presets and popular plays should become transparent templates that can fill
the real timeline with clips, channels, loops, starts, countdown and device
bindings; they are learning material as well as quick start. Material cards
should evolve toward waveform thumbnails, body-feel tags and output-free
hold/hover preview. Complexity appears from user action: adding clips/devices,
selecting segments, dragging below a track or asking for exact values reveals
more tools in context. Body-feel controls and engineering parameters are two
views of the same state and must stay bidirectionally linked.

The product doctrine is stricter than "NLE-inspired": XiaoNian is a
`专业级体感编排工作台`, not a remote, not a parameter panel and not list playback.
Timeline and spatial editing must stay direct: clips, regions, device tracks
and handles are the primary objects. Dragging should expose visible alignment,
snap targets, current values, undo and recovery where the object lives. A clip
at the current end of a lane must be able to extend the working horizon instead
of hitting an invisible clamp. Do not regress to earlier/later/shorter/longer
button palettes or raw start/duration number boxes as the ordinary way to move,
align, stack, loop or resize timeline objects; those may only be precision or
accessibility alternatives after the direct model is visible and verified.
Users should manipulate waveform shape, rhythm, strength, start, duration,
looping, stacking, alignment, preview and undo on a timeline canvas; the system
then translates those operations into Hz/ms/us, duty, channel, protocol and
safety calibration from the same data model. `遥控器式换波形`,
`列表播放作为主流程`, `参数面板优先`, `黑盒播放按钮`, split
`新手模式/专业模式`, `巨型图库` and `工程数字框作为默认主操作` are
acceptance blockers even if a screen looks polished.
Creative-tool reference articles contribute principles, not unverified facts:
data models set the UI ceiling, progressive disclosure follows the object being
edited, smart defaults/templates write editable real clips, and every operation
shows immediate local feedback plus undo/cancel or safe recovery. Vendor engine
claims, historical anecdotes, performance numbers, book/tool recommendations
or plugin names are research leads only until verified from primary sources.
Motivational or official-statement style text may help set ambition, but it is
not evidence. Any public-facing, README, roadmap, release, website or internal
status claim must separate vision from verified behavior and name the matching
evidence level. Do not state competitor performance percentages, user-study
times, defect-rate comparisons, award eligibility, installed skill/plugin
coverage, external-validator authority or industry-first status as XiaoNian
facts until the repository records primary-source or current-run proof.

Professional creator tools such as Premiere Pro, Final Cut Pro and GarageBand
are accepted references for XiaoNian's object model, not for visual copying.
`波形库` and source adapters supply waveform assets without swallowing the
workspace. The central timeline owns time, clips, loop spans, playhead and
countdown. Concrete device instances own child tracks according to their real
capabilities. The inspector edits only the selected device, channel, clip or
template and mirrors the timeline's source of truth. Device routing translates
the project into DG-Lab, YCY/Yokonex and CUNZHI01 capability contracts; it is
not a second control page. Any design that turns the workbench into a
browser-like dump, full-page material board, row-per-device/channel matrix,
duplicate waveform studio or giant detached drawer is an IA regression.

Microsoft Office, Fluent and other mature productivity suites are accepted
references for command architecture, not for skin copying. Learn from their
stable quick-access commands, task-grouped command bars, contextual tools,
customizable but predictable ribbons, status bars and undo/redo discoverability.
For XiaoNian, undo/redo, save/version, timeline zoom, snap/grid state and
history belong to a stable workbench toolbar attached to the timeline/canvas
region, preferably the top or top-left edge of the waveform stage. They must not
be embedded inside explanatory sentences, random cards or the right inspector's
form flow. Use icon-first buttons with short labels when space allows, and
icon-only compact buttons only with accessible names, tooltip or long-press
help, disabled reasons and keyboard alternatives. STOP, output safety and
control authority remain in the global high-priority judgment strip; selected
clip/device commands remain in the selected-object lens. Do not create an
Office-like giant ribbon that steals the timeline, and do not scatter command
duplicates across material pool, inspector, hero and settings.

Reference learning must be deep enough to explain intent, not just visible
features. For creator tools, Office-class suites, Apple-like products or any
new benchmark, record the architect/designer rationale, relevant interviews,
official manuals, books, user-learning path, controversy, psychology principle
and XiaoNian translation before using it as design evidence. A screenshot,
component name, feature list or vibe phrase is insufficient. Each adopted
principle needs a source boundary, the original problem it solved, the XiaoNian
object/command/state it changes, at least one counterexample to reject and the
smallest browser/native/user test that could falsify the adoption. If this
mapping is missing, the reference remains inspiration only and visual
acceptance is blocked.

The current research queue is explicit and durable: Premiere Pro, Final Cut
Pro, GarageBand, FL Studio, Logic/Ableton where relevant, Microsoft Office and
Fluent must be studied through official manuals, engineering notes, designer or
architect interviews, making-of articles, community controversies, training
paths and interaction-design books. Use sources such as Apple HIG/WWDC,
Final Cut Pro workflow and Magnetic Timeline docs, AVFoundation/Core Audio,
Adobe Premiere/Mercury/project-panel materials, Image-Line manuals/forums,
Office Ribbon/Quick Access/CommandBar materials, `About Face 4`,
`Designing Creative Tools`, `The Humane Interface`, `The Design of Everyday
Things` and `Don't Make Me Think` as research entrances. A book or article
entering this queue is not completion; each production use still needs
`original intent -> XiaoNian translation -> rejected counterexample ->
falsification test` recorded in the nearest design or quality ledger.

2026-08-12 creative-tool reference hardening is binding: data model determines
the UI ceiling. Before another Workspace polish pass, define or verify the
event/region/clip model the surface exposes: source material records, concrete
device instances, typed capability lanes, clips/regions, playhead, selection,
history, preview, transparent templates, routing and evidence. UI may simplify
copy and timing of disclosure, but it must not replace that model with raw
parameter panels, global sidecar defaults, old console replication, duplicated
studios or black-box presets. Recommended projects and smart defaults are
learning material that write editable timeline objects; every edit needs
immediate visible feedback plus undo/cancel. Progressive disclosure starts from
the manipulated object and must not hide official capability needed at that
point of action.

Use controls by semantics: switches for persistent binary state, buttons for
commands, radio/segments for modes, checkboxes for independent selections and
non-interactive presentation for status. Safety consent is a versioned review,
confirm, expiry and revoke flow; it must not share the visual treatment of a
global control switch or device-brand channel.

Simple UI must never mean reduced capability, hidden required controls or a
separate expert escape hatch. Mature operational UI keeps complete capability
reachable at the point of action and uses direct manipulation, tracks, handles,
state projection, inline translation, calibration evidence and immediate visual
feedback to carry complexity. Do not dump raw protocol numbers as the default
surface, and do not create a "water more, add flour" cycle where missing
functionality is patched by more detached buttons, then hidden again.

Current-value controls are semantic controls, not decorative summaries. The
outer surface must show the current value and allow direct typing plus
micro-adjustment without expansion. The expanded layer is only a preset library
for selecting, adding and removing common grades. Do not expose one-off
duration/strength buttons as the primary workflow, and do not hide useful
current values behind drawers.

The waveform pool default is a compact visible rail, not a management page and
not a count-only summary. Default `波形池` cards must retain thumbnail, name,
current action, body-feel, duration and quality/sample hints; full reorder,
preview, hide and restore controls belong in an explicit expansion on the same
surface. Source adapters such as DG-Lab file import and YCY recording remain
inputs to the same project and must not regrow into duplicate studios.

Diagnostics may expose raw protocol and sampling facts only under advanced
diagnosis. Ordinary task surfaces should express sampling as intent and state,
such as active low-latency, idle power saving or temporary diagnostic capture,
instead of making users choose unexplained millisecond buttons. The global
advanced-judgment strip must stay compact enough to preserve the current task
canvas at tablet widths while still showing STOP, safety, device, model, link
and repair state.

Spatial and timeline editing must be visually direct first. Reordering,
position, start time, duration, loop span, countdown participation, waveform
assignment and resize operations should be expressed through draggable cards,
track canvases, clip bodies, visible handles, current-value inputs and
accessible keyboard alternatives. Do not expose `前移`/`后移`, `提前`/`后移`,
`缩短`/`拉长` or similar step buttons as the ordinary user workflow for moving
objects in space or time. Those operations may exist only as precision,
keyboard, preset-library or assistive paths after the direct manipulation model
is visible and tested.

The global pet uses separate compact-orb and expanded-card native geometry.
Persist orb anchor, orb diameter and card size independently; keep the orb
reachable across the complete work area and align resize targets with visible
orb/card boundaries rather than transparent BrowserWindow edges.

## Development Tooling Boundary

Codex is the primary implementation surface for this repository's code,
documents, tests, ledgers and verification runs. AGENTS.md files provide durable
guidance; skills package repeatable workflows; plugins distribute reusable
skills/connectors; MCP connects Codex to external tools. These layers are
complementary and must not be used as substitute evidence for a product change.

External validation through Claude Code or another agent is allowed only as a
read-only, one-way and sanitized validation flow. Export commit hashes, test
reports, performance summaries, logs and reproducible scripts; never export
secrets, provider tokens, private role/chat data, hardware-output authority or
raw device identifiers. A validation report is next-round input, not automatic
`mock-tested`, `fresh-install-tested` or user acceptance evidence.

Community skills, plugins, MCP servers or package names are candidates until
verified against official documentation, local availability, version
compatibility, trust boundaries and current-run output. Do not write a named
tool into the roadmap as an installed capability, delivery gate or team
standard before that evidence exists.

## Delivery

Before a checkpoint, run focused tests and `git diff --check`. Before a release,
run the full test/build/delivery gate, dependency and secret scans, inspect the
actual unpacked/installer contents, and perform an independent hostile review.
No failed high-severity finding may be called complete or released.

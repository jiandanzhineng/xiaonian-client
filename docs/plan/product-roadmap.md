# XiaoNian Product Roadmap

Updated: 2026-08-12.

## Product Boundary

XiaoNian is the companion, AI, automation, waveform, safety-policy and
SillyTavern integration product. The independent UnderSilicon control panel owns
device discovery, capabilities, transports, firmware and provisioning.

Only the XiaoNian backend may cross the control-panel HTTP/SSE seam. The
frontend and SillyTavern plugin call the XiaoNian backend. This repository must
not contain a control-panel source copy, MQTT broker, BLE/BLUFI runtime,
firmware or device registry.

## P0 Independent Desktop Delivery

- Production and in-memory control-panel adapters behind one small interface.
- External watchdog heartbeat before output, 10-second refresh, fail-closed
  behavior, normal-exit stop-all and per-output short stop timers.
- Shared safety limits, cooldown, output scheduling and audit for XiaoNian and
  SillyTavern.
- DeepSeek-compatible chat, proactive turns, local history, voice settings and
  waveform library.
- `integrations/sillytavern/` as the only plugin source; the server plugin is a
  thin proxy to `127.0.0.1:5280`.
- Electron with single-instance behavior, isolated preload, backend lifecycle,
  development port 5174 and Windows packaging.
- Provisioning unavailable in this release with an explicit
  `PROVISION_NOT_AVAILABLE` response.
- The previously restored legacy XiaoNian surfaces are a migration inventory,
  not the desktop product information architecture. The full-page setup cockpit,
  backend-terminal composition and plugin-shaped realtime HUD must not remain
  default desktop destinations. Preserve their proven behaviors and safety
  contracts while rebuilding setup and realtime control from the refactored
  `main` client language; retain protocol-heavy legacy surfaces only under
  advanced diagnostics.
- Keep provisioning as a visual handoff to the independent control panel until
  that repository exposes its provision contract. Do not copy BLE, MQTT,
  firmware or device-registry code to make the old controls appear functional.

## Later Work

- GDDZ branch is the long-running action branch for the post-migration product
  vision. It starts from `main@140f87c` and tracks the detailed plan in
  `docs/plan/2026-08-08-gddz-long-term-action-plan.md`. The consolidated user
  requirements, source boundaries, contextual UX rules and future Active-goal
  source are in `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`.
  The visible waveform/device workbench now has a plan-first reset gate in
  `docs/plan/2026-08-13-workbench-plan-first-masterplan.md`; future Workspace
  implementation must advance one named block from that masterplan instead of
  treating isolated labels, buttons, spacing tweaks or component effects as a
  complete product round. The first block is now Block 0: converge the single
  track truth, time semantics, material-reference semantics, snap feedback and
  preview-target disclosure before enabling project version persistence.
- GDDZ must keep this repository as the companion/backend/plugin product. YCY,
  Yokonex and DG-Lab physical transports remain in the independent control
  panel; this repository may add capability contracts, virtual devices,
  frontend/backend orchestration and tests.
- `MrLing1202/ycy-controller-public` is a first-party source to fully fuse and
  improve, not the complete YCY/Yokonex brand boundary. YCY/Yokonex must be
  researched and integrated as a brand-level device family on the same standard
  as DG-Lab: official protocol/interface documentation first, then public SDKs,
  bridge services, community game/voice/live/automation adapters and licensed
  third-party implementations as isolated reference material.
- The first YCY/Yokonex main-client driver requirement is recorded in
  `docs/plan/2026-08-08-ycy-yokonex-main-client-driver-contract.md`; it is a
  production seam contract, not hardware evidence.
- First playable GDDZ milestones are: global pet personalization, safe role-card
  import/export, YCY/Yokonex feature-equivalence matrix, DG-Lab/Yokonex virtual
  device contracts and visible replay surfaces, latency instrumentation, and an
  information-architecture pass for the desktop UI.
- The desktop information-architecture pass starts with a visual and structural
  comparison against `main`, not with the old `st-iot-bridge` terminal. Native
  XiaoNian conversation is the default journey. The secondary device page shows
  only already-authorized context, safety and a handoff to the independent main
  client; discovery, pairing, provisioning and firmware remain there. Realtime
  control becomes an integrated client workspace, the SillyTavern HUD remains
  compatibility-only, and the legacy terminal is available only as explicitly
  labelled diagnostics.
- The global pet is a separate transparent Electron window above other desktop
  applications, not a panel rendered inside the main client. The main client
  configures and controls that window. Minimizing or closing only the main
  window must not hide or destroy the pet; explicit application quit owns both
  windows and still follows the backend safe-shutdown gate. Collapsed orb and
  expanded card use distinct native bounds; persist orb anchor, orb diameter and
  card size separately. The orb must reach the full work area, and visible orb/
  card boundaries must own direct resize interactions. A fixed large transparent
  window or invisible-edge handle is blocked even when raw bounds IPC works.
- Character identity, persona, memory, permissions and story state are a stable
  domain core; CSS, Live2D, VRM and future platform characters are replaceable
  presentation adapters. Resizing a presentation viewport must preserve both
  normalized feature/anchor geometry, live screen-space relationships and real
  rasterized composition. The idle placeholder is static; later semantic
  expression or status motion must be bounded, start and stop with its state,
  and cannot rotate, skew or non-uniformly scale facial layout. The
  compact orb now has one canonical `72x72` visual master containing its
  surface, border, halo and the repository's first-party `52x52` XiaoNian brand
  asset. The native hit
  target changes size independently while that complete master receives one
  uniform transform across every integer orb diameter from `56..128px`; the
  real Electron gate checks 73 whole-orb samples, complete-orb endpoint rasters
  and a bounded `38px` expanded-header identity in both themes. The rejected
  fixed-pixel inset, missing-master-scale, rotating-face, independent eye
  deformation and duplicate-head layouts are retired by static contracts,
  mutation controls. A live idle gate now sees no active animation and one
  unique screenshot hash across 16 frames/1800ms, while an injected infinite
  identity animation is rejected. This brand mark is an honest temporary
  placeholder, not accepted final character art. Imported presentation engines
  and real-user acceptance remain later work.
- Sensing and memory stay local-first with explicit retention, inspection,
  correction, export and deletion. Model and sensor results create expiring
  candidate intents; they do not become device actions before ownership,
  permission, safety, fresh-state, bounds, duration, watchdog and stop gates.
  Silence, posture or other implicit context never alone authorizes sensitive
  nonzero output.
- Inference uses a provider-neutral interface with explicit local/cloud routing,
  cancellation, timeout, privacy destination and fallback. Device-ready or
  preconnected state comes only from the independent main client and is not
  output permission. When a device is unavailable, XiaoNian degrades to
  dialogue, voice and visual companionship instead of failing as a product.
- Interaction state machines are adopted from measured transition complexity,
  not a named-library preference or raw state count. Multi-step control, pet,
  permission and inference flows first define events, guards, cancellation and
  recovery; a state-machine runtime is justified only when it removes observed
  illegal transitions or races.
- Shared identity, information responsibility and safety semantics remain
  stable across platforms, while system menus, file pickers, window behavior,
  gestures, shortcuts, spacing and copy adapt to each platform. Personality is
  also cross-surface: expression, dialogue tone, proactive timing, refusal,
  device rhythm and stop feedback must describe one character.
- Long-lived permissions remain searchable, revocable, pausable and expiring.
  Low-interruption periodic review is an experiment, not a fixed monthly rule.
  Hidden-pet, muted and privacy modes show truthful remaining capability and
  never imply background sensing that is not active.
- Model waiting, timeout, cancellation, degraded response and repair are
  distinct states that preserve task context. Before broad vision expansion,
  the first playable release must prove one explicit repeatable value moment
  through task, retention, misfire, safety, latency and low-resource evidence.
- The first desktop information-responsibility freeze is recorded in
  `docs/plan/2026-08-08-desktop-information-responsibilities.md`; pet
  presentation, persona, story/memory, capture consent and device authority
  remain separate domains.
- The first desktop YCY live-audio slice is `mock-tested`: local microphone
  preview is output-free, a server-issued one-time credential and second
  explicit confirmation open a bounded scheduler-owned virtual-device A/B/C
  session, and atomic ownership, server pacing, stop, stream loss, maximum
  duration, timed pause, settings changes and emergency fencing return virtual
  channels to zero. Packaged Electron permission evidence, system-audio input,
  the real independent main client and physical readback remain `blocked`.
- The Electron desktop remains the primary product. SillyTavern is one optional
  compatibility entry, and the disabled third-party WebSocket/HTTP form is a
  main-client handoff rather than a browser transport. Move those protocol
  details behind advanced disclosure when the real main-client contract exists.
- Desktop state must be contextual rather than page-isolated. Device, ownership,
  output, safety and model readiness are projected beside the action that needs
  them, with an exact repair path and return to the original task. The shell
  now owns the always-visible `全局高级判断与快捷控制` strip; Settings must not
  host a second copy of that cockpit, and the old read-only context strip is not
  a sufficient replacement for quick judgment and repair.
- Device, Control and device-related Settings are one product-control problem,
  not three destinations. The first `控制中心` consolidation is `mock-tested`
  but latest user review rejects that whole page as another responsibility
  island. Retire it from primary navigation: persistent authorization, safety,
  limits and integration settings move to `设置 / 设备与控制`; waveform output,
  target mapping and multi-device orchestration move to the waveform workspace;
  audit/protocol detail moves to advanced diagnostics. The global strip remains
  the always-visible status, emergency-stop and quick-repair projection.
- Before each later desktop UI implementation slice, run a product-coherence audit
  instead of patching only the latest screenshot. Compare current GDDZ against
  the refactored `main` baseline and first-party source behavior, then map every
  user-reported defect class across conversation, devices, control, settings,
  waveform/Pulse/YCY replay, pet, Tavern compatibility and empty/error/offline/
  permission states. Only then choose the smallest implementation slice.
- XiaoNian's waveform/device surface is a `专业级体感编排工作台`, not a remote,
  not a parameter panel and not a list player. The accepted user model is a
  timeline canvas: waveform shape, rhythm, strength, start, duration, looping,
  stacking, alignment, preview, undo and selected-object inspection are the
  primary manipulation language, while professional parameters translate from
  the same data model as calibration evidence. Block remote-style waveform
  swapping, list playback as the primary workflow, parameter-panel-first UI,
  black-box play buttons, split beginner/pro modes, giant galleries and raw
  engineering number boxes as the default operation surface.
- Codex remains the primary implementation environment for GDDZ. External
  validators, custom skills, plugins, MCP tools and subagents are allowed only
  as evidence-bound workflow accelerators: verify availability and official
  docs before adoption, export only sanitized commit/report/log/script bundles,
  never expose secrets or hardware authority, and never treat a named community
  package as project capability before current-run evidence exists. Enthusiastic
  toolchain proposals are useful for workflow design, but package names,
  benchmark claims, "AI army" rhetoric and third-party validation flows remain
  research candidates until this repository has official-source and local-run
  proof.
- Every later desktop UI slice starts from an actual-use script, not a feature
  list or component gallery: what the user is trying to do, what state they must
  trust, which concrete object they manipulate, how preview/stop/undo/repair
  works, and which detail remains contextual. The visible product target is
  flagship-case quality: beautiful, useful and intuitive together. "Apple-like"
  means priority, trust, direct manipulation, restrained feedback, coherent
  motion and smooth target-hardware performance, not copying Apple's skin.
  Documentation, builds and one screenshot cannot close this bar.
- Mature productivity suites such as Microsoft Office and Fluent must be part
  of the reference set for global command architecture. XiaoNian should learn
  stable quick-access history commands, task-grouped command bars, contextual
  object tools and predictable status/toolbar placement without copying Office
  skin or building a heavy ribbon. In the waveform Workspace, undo/redo,
  save/version, zoom, snap/grid and history belong to a stable toolbar attached
  to the timeline stage, not to prose, random cards or the selected-object
  inspector. STOP/control authority stays in the global judgment strip, while
  clip/device commands stay beside the selected object.
- Benchmark learning must include rationale, psychology and making-process
  research. For Final Cut Pro, Premiere Pro, GarageBand, FL Studio, Office,
  Fluent and future references, record designer/architect interviews, official
  manuals, books, user controversies, learning paths and cognitive principles
  before translating them into XiaoNian. Each adopted reference needs the chain
  `original intent -> XiaoNian translation -> rejected counterexample ->
  falsification test`; otherwise it remains inspiration only.
- UI polish is not a separate decorative pass. Every later desktop UI slice
  must first invoke `ui-ux-pro-max`, then mine the installed component/reference
  library broadly enough to avoid stale, conservative layouts: timeline/progress,
  bento/grid, active tabs/capsules, quick anchors, material/file intake,
  focus-card emphasis, stateful buttons, draggable/resizable affordances,
  background/noise/line ambience, loading and empty/error patterns. The result
  must be translated into the Vue/Electron task surface with an adoption/
  rejection table. It is blocked if it still looks like raw numeric forms,
  detached per-channel rows, hidden official capability, component-gallery
  decoration, or a user-hostile "simple vs expert" split.
- The native desktop cold start is the XiaoNian conversation workspace. A
  missing conversation panel, a device-access first page, an old backend
  terminal composition or a plugin-shaped realtime HUD in the main client is a
  P0 information-architecture regression, even if every underlying route still
  works.
- Model configuration is a first-class Settings workspace and a contextual
  repair destination from conversation, story, voice, screen and output actions;
  it must not be hidden in an advanced scrolling control cluster.
- Persistent binary controls use switches, commands use buttons, modes use
  segmented/radio controls and read-only state does not look clickable. Safety
  consent is a versioned review/confirm/expiry/revoke flow, not a checkbox styled
  like global control or a brand channel.
- Pulse replay, generic waveforms, YCY recordings, live-audio following and
  generated waveform drafts converge into one native waveform workspace with
  source adapters, preview, target mapping, safety arming, playback ownership,
  stop, feedback and history. The first native slice is `mock-tested`: one
  top-level `工作区` owns three source adapters, one contextual safety frame and
  one frontend playback owner; the global pet now keeps only session status,
  stop and an allowlisted exact Electron handoff. The remaining architecture
  work is a normalized timeline/undo/history/recovery contract instead of three
  components under one shell. SillyTavern still contains complete YCY/DG-Lab
  replay panels. A strict `xiaonian://open/workspace?source=library|ycy|dglab`
  grammar, cold/warm/macOS lifecycle queue and live current-worktree Electron
  dispatch are now `mock-tested`; the URL cannot carry devices, commands,
  settings, permissions or credentials. Convergence remains `blocked` until
  signed packaged macOS/Windows/Linux registration and OS dispatch, fresh
  install/upgrade, competing-install behavior and unavailable-client recovery
  are proven. A development Vite URL or registration return value is not that
  evidence.
- Rename the ambiguous `图库` source to `波形库`. Treat DG-Lab Pulse as an
  import adapter and DG-Lab, YCY electrical and CUNZHI01 electrical hosts as
  output targets for one canonical multi-track timeline. The timeline must
  distinguish Hz, period/time step in ms, pulse width/duty, amplitude envelope,
  phase, beat/bar, clip/loop/total duration and channel units. YCY cup/enema,
  CUNZHI01 non-waveform actuators and later devices join the same scene through
  typed tracks, monotonic scheduling, latency compensation, readback/drift
  correction, ownership, disconnect policy, stop-all and final-zero barriers.
- The next waveform architecture baseline is `xiaonian.scene-project.v2`, not
  another polish pass on the rejected `场景与目标` panel. It models
  `scene -> logical slot -> device-instance binding -> typed capability endpoint
  -> channel track`, supports zero-to-many concrete instances per brand/profile,
  and keeps each host's A/B or typed actuator channels independent. Ordinary UI
  must make adding/removing DG-Lab, YCY EMS/cup/enema generations and CUNZHI01
  instances feel like arranging tracks on one natural timeline: target, rhythm,
  strength/speed, duration, loop and total countdown are directly editable,
  while Hz/ms/us, pulse width, sampling, drift and protocol fields appear as
  same-surface device translation, calibration and evidence. Do not split the
  workspace into "simple" and "expert" places that hide required controls.
  Spatial, temporal and continuous-value changes use direct clip/handle
  manipulation, scrubbable current-value rails and exact numeric input as the
  ordinary workflow. Visible `+/-`, forward/back, shorten/lengthen or similar
  button steppers are not accepted as the primary way to move, resize or tune
  values; drawers may contain only preset-library commands and other discrete
  actions.
  Professional creator tools such as Premiere Pro, Final Cut Pro and GarageBand
  are object-model references only: source pool, timeline canvas, tracks,
  clips, playhead/preview, selected-object inspector and routing/translation.
  XiaoNian must not imitate their skin, and must not regress into a browser-like
  full-page dump, giant waveform gallery, row-per-device/channel matrix,
  duplicate studio or detached control page.
  New creative-tool reference hardening on 2026-08-12: data and event models
  decide the Workspace ceiling. Future UI slices must name the source-material,
  device-instance, typed-lane, clip/region, playhead, selection, history,
  preview, template, routing and evidence contract they protect before changing
  pixels. Smart defaults and recommended projects are transparent learning
  templates that write editable timeline objects and show immediate feedback,
  not black-box play buttons, feature-reduced beginner modes or global
  parameter panels hiding in a sidecar.
  YCY EMS v2 auxiliary motor/step/IMU capabilities, YCY cup
  A/B/C motor capabilities and CUNZHI01 kegel-pressure/tiptoe-pressure/game-
  mode status must stay typed instead of being collapsed into one electrical
  host. YCY enema v1 must not expose flow, water-temperature or air-speed
  controls; YCY cup rotation/suction/vibration labels and candidate later
  generations remain blocked until official, first-party or hardware evidence
  confirms them. The first output-free v2 virtual runner is now `mock-tested`
  for monotonic preview progression, virtual lease fencing, stop-scene
  disconnect handling and final virtual-zero acknowledgement. The visible
  Workspace now generates a v2 sync draft from material, fleet, typed tracks,
  loop timing and countdown, then starts/stops an output-free virtual preview
  with visible playhead, remaining time, virtual target states and final-zero
  acknowledgement. It still does not provide the accepted per-device/per-channel
  editing surface. The next accepted UI must be a concrete device-instance
  timeline/workbench, not broader profile counters or a raw matrix: every
  DG-Lab/YCY EMS host exposes independent A/B tracks, every YCY cup exposes
  proven motor A/B/C tracks, every YCY enema exposes only proven pump/pressure/
  battery semantics for its generation, and CUNZHI01 keeps electrical envelope,
  vibration, kegel pressure, tiptoe pressure and game-mode state separate. The
  current focused UI evidence makes each concrete device's score header and
  NLE-style capability lane stack the visible owner of channel identity,
  current values, inline metadata and timeline canvases, while the old device
  identity rail, duplicate channel shortcut layer and local channel deck are
  rejected as retired transition structures. Recent focused slices make the
  default `波形池` a compact mini-card rail with thumbnail/body-feel/duration/
  quality metadata, keep reorder/preview/hide/restore in an explicit expansion,
  persist workbench-local order/hidden/favorite records, and add same-shape
  `同形 N` hints using exact and shape material signatures. They also retire
  `Pulse/JSON` native wording, rename DG-Lab file intake and YCY recording as
  adapters, and add a multi-host template covering two DG-Lab hosts, YCY EMS,
  YCY cup and CUNZHI01 on one timeline. This is a direction gate for the
  workbench, not a final acceptance substitute. Later slices keep the global
  advanced-judgment strip compact at tablet widths and replace raw diagnostic
  sampling buttons with intent-based policy; the next IA work is to prevent
  source adapters from regrowing duplicate studios, polish large-width global
  composition and phone lower-priority panel access, and turn material identity
  into a reviewed dedupe/provenance flow rather than automatic deletion. The
  latest conversation-continuity slices add draft-only `问小念`, a compact
  `来自工作区` capsule and a safe selected-track `anchor`/`repairIntent` return
  path: `定位轨道` reopens the Workspace source and reselects the exact carried
  lane without sending chat, starting preview or touching output. This is a
  first structured repair seam, not AI auto-repair, persistent comments,
  cross-surface history, mature Workspace acceptance, physical dispatch, real
  readback or hardware evidence.
- Development evidence must belong to the visible runtime. Each launcher now
  owns a per-launch UUID-marked Vite response, treats Electron single-instance
  conflict as an explicit nonzero failure and retries SIGINT/SIGTERM through
  safe application quit. This is `mock-tested` with a live stale-primary
  reproduction, native OS/CDP captures and mutation controls; signed installed
  restart, hostile same-user process isolation and multi-worktree port ownership
  remain `blocked`.
- Global stop now requires `xiaonian.stop-all.v1`. When the first-party panel on
  port `3000` explicitly lacks the native route, XiaoNian may enter a bounded
  historical adapter only after API-shape identification, then cancel generators,
  issue every known-brand safe action and require two fresh per-device safe
  reports plus a stable registry. This is `mock-tested`, not physical readiness.
  The currently observed rows are disconnected and were read only; real
  connected command/readback/auto-stop/final-zero evidence remains `blocked`.
- Restore provisioning only after the control panel exposes the independent
  provision interface.
- Add signed macOS/Linux packages after their own clean install and permission
  evidence exists.
- Add mobile and embedded companions through the same backend contracts; they
  do not receive direct device transport access.

## Counterfactual

If a local backend becomes unnecessary and every consumer can safely use the
control panel directly, the proxy tier would be shallow. Current evidence says
the opposite: shared watchdog state, safety limits, cooldown, AI credentials,
history, output timers and plugin compatibility would otherwise be duplicated
across Electron and SillyTavern. The backend therefore remains the deep module.

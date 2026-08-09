# XiaoNian Repository Rules

This file applies to the entire repository.

## Required Context

Before product, safety, UI, integration or release work, read:

- `docs/plan/product-roadmap.md`
- `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`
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

Aceternity Labs is installed as shadcn/Codex MCP reference tooling and a project
registry, not as the product design source of truth. Use it only after
`ui-ux-pro-max` and project rules have selected the real UX constraints. Adapt
ideas into Vue/Electron/CSS with evidence; do not directly import React,
Next.js, Tailwind, Radix or Motion component code, and do not let polished
effects reintroduce duplicate control centers, brand pages, plugin HUDs or
backend-terminal patterns.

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

Use controls by semantics: switches for persistent binary state, buttons for
commands, radio/segments for modes, checkboxes for independent selections and
non-interactive presentation for status. Safety consent is a versioned review,
confirm, expiry and revoke flow; it must not share the visual treatment of a
global control switch or device-brand channel.

The global pet uses separate compact-orb and expanded-card native geometry.
Persist orb anchor, orb diameter and card size independently; keep the orb
reachable across the complete work area and align resize targets with visible
orb/card boundaries rather than transparent BrowserWindow edges.

## Delivery

Before a checkpoint, run focused tests and `git diff --check`. Before a release,
run the full test/build/delivery gate, dependency and secret scans, inspect the
actual unpacked/installer contents, and perform an independent hostile review.
No failed high-severity finding may be called complete or released.

# XiaoNian Repository Rules

This file applies to the entire repository.

## Required Context

Before product, safety, UI, integration or release work, read:

- `docs/plan/product-roadmap.md`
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

## Delivery

Before a checkpoint, run focused tests and `git diff --check`. Before a release,
run the full test/build/delivery gate, dependency and secret scans, inspect the
actual unpacked/installer contents, and perform an independent hostile review.
No failed high-severity finding may be called complete or released.

# XiaoNian Product Roadmap

Updated: 2026-08-08.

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
- Restore the reachable legacy XiaoNian desktop surfaces without redesign:
  first-run welcome and safety acknowledgement, the setup cockpit and its six
  focus panels, the full Device Spirit conversation, the realtime control HUD,
  the original global pet tabs and the three XiaoNian pressure game entries.
  Device data continues to come through the XiaoNian backend seam.
- Keep provisioning as a visual handoff to the independent control panel until
  that repository exposes its provision contract. Do not copy BLE, MQTT,
  firmware or device-registry code to make the old controls appear functional.

## Later Work

- GDDZ branch is the long-running action branch for the post-migration product
  vision. It starts from `main@140f87c` and tracks the detailed plan in
  `docs/plan/2026-08-08-gddz-long-term-action-plan.md`.
- GDDZ must keep this repository as the companion/backend/plugin product. YCY,
  Yokonex and DG-Lab physical transports remain in the independent control
  panel; this repository may add capability contracts, virtual devices,
  frontend/backend orchestration and tests.
- The first YCY/Yokonex main-client driver requirement is recorded in
  `docs/plan/2026-08-08-ycy-yokonex-main-client-driver-contract.md`; it is a
  production seam contract, not hardware evidence.
- First playable GDDZ milestones are: global pet personalization, safe role-card
  import/export, YCY/Yokonex feature-equivalence matrix, DG-Lab/Yokonex virtual
  device contracts and visible replay surfaces, latency instrumentation, and an
  information-architecture pass for the desktop UI.
- The first desktop information-responsibility freeze is recorded in
  `docs/plan/2026-08-08-desktop-information-responsibilities.md`; pet
  presentation, persona, story/memory, capture consent and device authority
  remain separate domains.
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

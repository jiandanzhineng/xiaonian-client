# Reachable Legacy XiaoNian UI Restoration

Date: 2026-08-06

## Objective

Restore the user-reachable XiaoNian interfaces from
`st-iot-bridge/integrations/control-panel` in the independent Electron client
without redesigning their hierarchy, copy or visual language.

## Included Surfaces

1. First-run XiaoNian welcome and full safety acknowledgement.
2. Device access hero, status cockpit and the device, bridge/model, output,
   sensor, safety and command focus panels.
3. Provisioning handoff view with the original four-step structure and an
   explicit unavailable state.
4. Full Device Spirit conversation with consent, play selection, sensor tools,
   slash-stop affordances, history and the Tavern installation entry.
5. Existing global XiaoNian pet, chat, voice, screen, linkage, third-party
   bridge and Wave Lab surfaces without structural changes.
6. Realtime control HUD with overview plus connection, safety, test and record
   tabs.
7. Pressure lock, pressure pulse and pressure three-stage entries using the
   shared local game runtime.
8. Existing SillyTavern HUD, provisioning-unavailable state, five tool tabs,
   safety confirmation and onboarding without duplicate plugin source.

## Excluded Product Navigation

- `SetupChatCard`, the hidden legacy bridge/model card, the hidden detailed
  game panel, `SetupInstallCard` and `SetupFaqCard`: their source was already
  permanently unreachable and their active responsibilities are represented
  elsewhere.
- `ui/settings.html` and `ui/dashboard.html`: installed legacy static files had
  no manifest or extension entry.
- Gateway Console: a development/demo device runtime, not a XiaoNian product
  surface.

## Ownership Boundary

- Frontend requests remain relative `/api/*` XiaoNian routes.
- Only `backend/services/controlPanelClient.js` knows the main-client HTTP/SSE
  contract.
- No BLE, BLUFI, MQTT broker, firmware, device registry or control-panel source
  is restored.
- Provision controls render the legacy structure but fail closed with
  `PROVISION_NOT_AVAILABLE` until the independent main client owns the route.
- Device status, output, reporting, watchdog, game, audit, voice and waveform
  actions reuse existing XiaoNian backend services.

## Target Frontend Structure

```text
App.vue
  DesktopShell.vue
    WelcomeView.vue
    StudioView.vue
      StatusCockpit.vue
      FlowPanel.vue
      ProvisionHandoff.vue
      DeviceSpiritChat.vue
    ControlView.vue
      RealtimeControlHud.vue
    PlaysView.vue
      PlayRunner.vue
    XiaoNianPet.vue
```

The shell uses source labels and the light/dark glass palettes. The global pet
continues to own its compact/roomy dimensions and independent display state.

## Acceptance

- Every included surface has a stable selector and a focused contract test.
- The old safety acknowledgement gates first use, and STOP is visible in every
  normal view.
- Unsupported provisioning is explicit and cannot emit a device command.
- Device and game mutations fail closed when the backend, main client,
  watchdog or selected device is unavailable.
- No direct `5278`, `3000`, `/api/devices` control-panel path, embedded source
  copy or duplicate SillyTavern UI appears in frontend/package contents.
- Production build passes.
- Electron is inspected through the documented CDP flow for DOM, console,
  network and screenshots in light/dark themes and the required width matrix.

## Verification

- `npm test`: 223 passed (`backend 103`, `frontend 51`, `SillyTavern 24`,
  `installer 7`, `Electron 23`, `delivery 15`).
- `npm run build`: production Vite build passed.
- Electron debug runtime: `5174/5280/9224` healthy; existing
  `8001/5278/3000` listeners were not stopped or replaced.
- CDP interaction reached every included surface. Welcome and studio layouts
  passed `320/375/768/1024/1440/1920` with zero horizontal overflow; control,
  plays and the third-party bridge passed at the native `1180x800` viewport.
- Light/dark switching, full-guide reopening, command audit loading,
  provisioning status, pet linkage navigation and the `364px` pet panel were
  inspected in the real Electron renderer. No console or page exception was
  observed; request aborts were caused only by deliberate test reloads.
- The welcome composition was compared with the running legacy source on
  `http://127.0.0.1:5278/#/setup` at desktop and `320px` before acceptance.
  No physical-device output was requested or performed.

# GDDZ Desktop Information Responsibilities

Updated: 2026-08-08.

## Purpose

The rebuilt XiaoNian desktop client is the primary GDDZ product surface. This
document freezes the first information-responsibility boundary so later pet,
story, voice, screen, game and device work does not duplicate controls or move
physical-device authority into presentation code.

## First-View Contract

The default desktop destination is XiaoNian conversation and companionship, not
device provisioning or a restored operations terminal. Every desktop state
must still answer three questions without opening a secondary settings page:
which device or runtime is available, whether automated physical output is
safe, and which action the user can take next. Conversation, current role,
voice/screen consent and device context must remain understandable without
moving physical-device authority into the renderer.

| Surface | Owns | Must not own |
| --- | --- | --- |
| Desktop shell | Default XiaoNian conversation, top-level product navigation, backend availability and global emergency-stop reachability | Device transports, provisioning, model prompts or duplicated pet controls |
| Native conversation | Text dialogue, current role, explicit voice/screen actions, context attachment, proactive-turn status and read-only authorized-device context | Discovery, pairing, firmware, direct transport, hidden capture or bypassing output safety |
| Global XiaoNian pet | Current companion state, four primary commands, conversation/voice/screen/link entry, role and personalization subviews | BLE/MQTT routes, credentials, firmware, device registry or hidden output permission changes |
| Pet personalization | Appearance, motion, avatar size, panel density, docking, opacity, interaction frequency, behavior mode, performance tier and reset/migration recovery | Safety consent, output limits, default device, screen-capture consent, persona identity, memory or story content |
| Role-card workbench | Character identity import, sanitized preview, explicit apply and safe export | Pet appearance, memory/story packages, provider settings or device authority |
| Safety/settings panel | Safety consent, output enablement, limits, device selection, automation enable/disable and voice provider-independent preferences | Pet appearance or a second interaction-cadence value |
| Screen and voice surfaces | Explicit session consent, current capture/recording state and immediate stop | Persistent implicit capture consent or pet/device identity |
| Independent main client | Discovery, connection, provisioning, transport, capabilities, firmware and physical readback | Persona, story, prompts or desktop presentation preferences |
| SillyTavern compatibility entry | Thin loopback proxy and an independently arranged compact HUD | Becoming the primary GDDZ desktop or acquiring device transports |

## State Ownership

Pet personalization is a dedicated backend domain persisted separately from
generic settings. The backend is authoritative across browser and Electron
renderers. Legacy `xiaonian-pet-*` browser values are bounded migration inputs
and are removed only after the backend confirms a one-time migration.

`proactiveEnabled` remains an automation/safety switch in `SettingsService`.
Interaction frequency belongs to pet preferences and is the single cadence
source consumed by `AutoPilotService`; the legacy
`proactiveIntervalSeconds` setting is migration input only. Behavior mode may
select only fixed, audited guidance. It cannot inject arbitrary prompt text or
change tool permissions.

Persona identity, pet presentation, story/memory, screen consent and physical
device permissions remain separate records. Importing or resetting one record
must leave the others byte-for-byte unchanged and must not issue a device
command.

## Failure And Recovery

Preferences load to safe defaults when the persisted record is absent or
invalid. Invalid fields, prototype keys, secret-shaped fields and stale
revisions fail explicitly. A failed save restores the last backend-confirmed
view instead of showing an unpersisted success state. Docked and free positions
are clamped to the current viewport, and a visible reset returns every pet
preference to a known default without changing safety settings.

Reduced-motion operating-system preference always overrides a request for more
motion. The efficient performance tier removes nonessential visual work; it
does not hide status or commands. Offline preference failure leaves `STOP`
available and does not alter active output or automation ownership.

## Responsive And Acceptance Contract

Personalization is a focused header-level subview, not a fifth primary tab and
not a floating card above another card. Controls use visible labels, text plus
swatches for appearance, segmented choices for bounded modes and a numeric
range for opacity. Phone controls are at least 44 CSS pixels high.

Acceptance uses the exact production bundle at 320, 375, 768, 1024, 1440 and
1920 CSS-pixel widths in light and dark themes, plus continuous resize, zoom,
keyboard, touch-target, reduced-motion, long-text, loading, save-error and
offline checks. Every compact label, value, unit and command must remain
visible, horizontal, unmasked and internally un-clipped.

## Deferred Responsibilities

Avatar asset uploads, marketplace themes, cloud synchronization, per-character
preference profiles, eye tracking, heatmaps and learned adaptive layouts remain
blocked until privacy, storage, conflict and rollback contracts exist. They do
not justify analytics collection or a second settings authority in this slice.

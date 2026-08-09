# 2026-08-09 Cross-Brand Device And Waveform Audit

Status: `implemented` as a research and product-boundary record. It is not
hardware evidence and does not authorize BLE writes, pairing, provisioning,
firmware operations or physical output.

## Purpose

This audit converts the latest user review into durable product facts for the
GDDZ branch. The key correction is that the waveform workspace must not model
one brand or one profile as one target. The correct object chain is:

```text
scene -> logical slot -> device-instance binding -> typed capability endpoint -> channel track
```

The interaction may borrow the natural priority of mature music/timeline tools:
materials, target devices, tracks, clips, loops, total duration, playback state
and nearby repair. It must not visually imitate a music app or expose protocol
fields as the beginner workflow.

## Refreshed Source Heads

| Source | Class | Current checked HEAD | License/provenance | Product use |
| --- | --- | --- | --- | --- |
| `YCY-YOKONEX/YCY-YOKONEX-OpenSource` | official/near-official protocol source | `521b9a238ac6807972b1e7685e704d526894e630` | no SPDX from GitHub in this round | Protocol facts, interface matrix and tests only; no source copy before license review |
| `YCY-YOKONEX/API-bridge` | official/near-official bridge/API source | `245388033c4009041459e782e3ee5d692c7e3c85` | no SPDX from GitHub in this round | HTTP/WebSocket bridge shape, status, heartbeat, reconnect and error behavior as test input |
| `dungeonlab-open/dglab-bluetooth-protocol` | official DG-Lab protocol source | `0155a23cfc123d1243b96482ea475d147573ce8f` | no SPDX from GitHub in this round; README has usage restrictions | Protocol facts and tests only; commercial/reuse boundary remains blocked until reviewed |
| `jiandanzhineng/hardware` | first-party/user-authorized CUNZHI source | `0c8b575ece6c7b7b03845bdce50de315abccb796` | no SPDX from GitHub in this round; treated as first-party for this task | CUNZHI01 capability facts and tests; no firmware/runtime copy into `xiaonian-client` |
| `MrLing1202/st-iot-bridge` | first-party/user-authored history | not re-fetched in this slice | user declared first-party | Historical behavior and SillyTavern compatibility baseline |
| `MrLing1202/ycy-controller-public` | first-party/user-authored source | earlier public check: `d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f` | user declared author/authorization; token must never enter repo | Full feature-equivalence queue, not the full YCY brand boundary |

The local `pdftotext` and common Python PDF extraction modules were unavailable
in this round. PDF details not already captured in previous research remain
candidate or `blocked` until official text extraction, authenticated source, or
physical confirmation exists.

## Official And First-Party Capability Facts

YCY/Yokonex is a brand-level family, not only `ycy-controller-public`. The
official OpenSource tree currently exposes Bluetooth documents for EMS v1,
EMS v2, enema v1 and the toy/cup Bluetooth protocol, plus IM documents. It did
not show official complete PDFs for enema v2 or cup v2/v3 in this tree during
this research slice.

YCY EMS must be modeled as an electrical host with independent A/B channels.
Current facts preserve v1/v2 distinction, including YCY v2 realtime cadence and
range limits already recorded in the existing compiler tests. The EMS v2
document also exposes auxiliary motor feedback, step count and six-axis raw
motion data. These are separate capability endpoints, not alternate names for
A/B electrical waveform channels. UI must translate electrical control into
rhythm/strength/duration first and only disclose Hz, pulse width and raw packet
limits in advanced mode.

YCY toy/cup is not the same as EMS. The official protocol path exposes product
identity/version, per-motor fixed-mode counts and A/B/C realtime motor levels
`0..20`; labels such as rotation, suction or vibration must be confirmed by
official/first-party product mapping before they become ordinary controls.
Candidate cup v2/v3 profiles may exist in planning only and must be marked
blocked until official or first-party confirmation.

YCY enema v1 is pump/sensor oriented, not an electrical waveform host. It has
typed pump outputs and pressure/battery state; it must not show water
temperature, flow speed or air-speed controls. A GCQ/later-enema mirror suggests
air, water, temperature and 100 ms reports, but that mirror is not official
proof in this repo. Those controls remain candidate/blocked until official
source or physical readback confirms them.

DG-Lab is also a device family, not only Coyote pulse hosts. The official
protocol repository covers Coyote V2/V3 pulse hosts, Paw Prints button/voltage
sensor behavior, Civet pressure sensing and Opossum vibration control. The
workspace must therefore model electrical hosts, sensors and vibration
controllers as typed endpoints on one scene clock rather than as one DG-Lab
page.

CUNZHI01 first-party evidence separates vibration output, electrical/boost
output, kegel/edging pressure `pressure`, heel/tiptoe pressure `pressure1`,
safety cap and firmware `game_mode` status. It does not prove DG/YCY carrier
frequency or pulse-width semantics. CUNZHI01 can participate in a scene through
`electrical.envelope`, `vibration.power`, `pressure.kegel`,
`tiptoe.pressure` and `firmware.game-mode` status, but frequency-sensitive
compilation stays fail-closed unless later evidence proves more.

## Third-Party Reference Boundaries

| Source | License signal | Adopted idea | Rejected or blocked use |
| --- | --- | --- | --- |
| `tzwgoo/yokonex-device` | MIT | Multi-device YokoNex structure, scan/connect/status and waveform management as architecture/test inspiration | Do not copy Bluetooth runtime; it also appears to blur some GCQ/toy waveform semantics |
| `Carumbad/HomeAssistant_YokoNex-EnemaMachine` | MIT | Home Assistant-style local device abstraction and enema state modeling | No direct BLE/runtime copy into this repo |
| `yomo40/dglab_yokonex-charging-panel` | GPL-3.0 | Cross-brand desktop feature matrix and integration ideas | GPL source must not enter this repo before a license decision |
| `CiE-XinYuChen/YoKonex-BLE-WS` | BSD-3-Clause | BLE-to-WebSocket bridge boundary and protocol-conversion tests | Keep transport outside `xiaonian-client` |
| `CiE-XinYuChen/YokoNex-OpenCLI` | pyproject suggests MIT, no clear license file found in earlier read | CLI/multi-device observations | Treat license as weak clue, not proof |
| `MagicRabbit666/YCY-Control` | no license; binary files present | Candidate labels for later cup devices only | Third-party observation only; do not copy code or binaries |
| `OpenEStimCtrl/*` | AGPL-3.0 | Cross-brand abstraction, multi-device UX and Android direction | Strong-license source stays isolated |

## Product Contract Updates

The workspace must support zero-to-many device instances per brand/profile:
two DG-Lab hosts, two YCY EMS hosts, one YCY enema, one YCY cup and one
CUNZHI01 are all legal planning states if each has its own logical slot.

Tracks target concrete slots and endpoints, not brands. A DG-Lab host has A and
B electrical tracks; a YCY EMS host also has A and B electrical tracks plus
auxiliary feedback/sensor endpoints where proven; a YCY cup has neutral A/B/C
motor/actuator tracks until product-label mapping is confirmed; a YCY enema has
pump tracks and sensor status; CUNZHI01 has electrical envelope, vibration,
kegel pressure, tiptoe pressure and firmware game-mode status semantics.

Each clip owns start time, duration and loop count/time. The scene owns total
duration/countdown, monotonic clock, disconnect policy, late-action fencing,
ownership lease and a final-zero barrier across every output endpoint.

Beginner UI must show device group, target object, rhythm/strength/speed,
duration, loop and remaining time before engineering values. Advanced fields
must include ranges, unit explanations and visual feedback; simply folding a
wall of expert terms is not acceptable.

Sampling is automatic policy, not a normal preference toggle: active use aims
for the lowest safe latency; idle/non-use backs off for power. Raw report delay,
sampling cadence and telemetry details belong to advanced diagnostics, not the
ordinary scene builder.

## New Evidence

`backend/services/sceneProjectV2Schema.js` and
`backend/tests/sceneProjectV2Schema.test.js` are `mock-tested` for the output-
free contract. The tests prove:

- one scene can contain one DG-Lab host, one arbitrary YCY device and one
  CUNZHI01 on a shared countdown clock;
- multiple concrete instances of the same brand/profile are legal only through
  separate logical slots;
- DG-Lab and YCY EMS retain independent A/B channel tracks per host;
- CUNZHI01 electrical, vibration, kegel pressure, tiptoe pressure and game-mode
  status semantics stay separate;
- YCY enema v1 rejects unsupported air/water/temperature controls, while
  candidate later-enema controls remain blocked;
- old profile-only fan-out, physical identifiers, remote endpoints, token-like
  fields and executable text are rejected.

## Remaining Blocked Evidence

No physical device was authorized or touched. No BLE/WS/MQTT transport, pairing,
provisioning or firmware path was added. The v2 contract is not wired to the
visible UI, v1 compiler, synchronized virtual runner, physical binding or
SillyTavern convergence yet. Visual acceptance remains blocked until the real
workspace is rebuilt around this contract and inspected in the full viewport,
theme, zoom, keyboard, state and low-resource matrix.

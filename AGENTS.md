# ST IoT Bridge Agent Rules

This file applies to the entire repository. More specific `AGENTS.md` files add
local rules but cannot weaken these delivery gates.

## Start Every Product Change

Read these files before changing device behavior, gameplay, onboarding, UI, or
release code:

- `integrations/control-panel/docs/plan/xiaonian-long-running-roadmap.md`
- `integrations/control-panel/docs/test/current-verification-matrix.md`
- `integrations/control-panel/docs/commission/委托说明.md`
- `integrations/control-panel/docs/commission/SillyTavern接入实施计划.md`

Inspect the current branch, worktree, merge base, uncommitted changes, running
processes, and persisted local state. Never overwrite another worktree or treat
cached dependencies, cached configuration, an old service, or an old device
record as evidence for the current branch.

Before implementation, update the roadmap or verification matrix when the
request changes scope, acceptance criteria, architecture, safety, or product
priority. Conversation history is not the only project memory.

For substantial work, also maintain
`integrations/control-panel/docs/plan/managed-delivery-ledger.md`. The agent,
not the user, owns keeping its unfinished list, decisions, evidence, and next
actions current.

## Product Platform Boundary

The product is not limited by the current developer machine, a CI runner, the
desktop installer milestone, or the platforms that already have mocks. Its
persisted target includes WebUI, SillyTavern, browser extensions, macOS,
Windows, Linux/Unix-like systems, Android, iOS where feasible, native and
open-source HarmonyOS including HarmonyOS NEXT, domestic operating systems,
TVs, vehicle systems, smart glasses, Raspberry Pi/Orange Pi, and ESP-class
gateways. New compatible endpoints may be added through the shared capability
and permission contracts.

Treat macOS/Windows/Linux CI as the current desktop foundation only. It is not
the product boundary and is not release evidence for those desktop platforms.
Every target platform must separately prove its package or deployment path,
official permission lifecycle, shared-core compatibility, transport support,
upgrade and recovery behavior, low-resource performance, and applicable
physical-device readback. An unavailable runner or unfinished native runtime is
recorded as `blocked`; it must never be removed from the roadmap, silently
mapped to another platform, or called unsupported as a permanent product
decision. A fail-closed `disabled` contract is only an honest temporary state
until that platform's runtime is delivered.

## Think At The Extremes, Execute At Ground Level

Use two deliberately different passes and never blur them together.

The exploration pass is maximally divergent. Consider the ideal product, new
capabilities, adjacent scenarios, other platforms, every likely failure state,
privacy and safety abuse cases, accessibility, low-end hardware, future
extensions, competing approaches, and relevant research. Ask what else the
reported symptom implies and what would make the entire class of problem
disappear. Challenge the current architecture and write down the strongest
counterargument to the preferred approach.

For every substantial decision, simulate three horizons before editing. The
one-step horizon defines the next safe experiment and rollback. The ten-step
horizon traces device state, AI control ownership, installers, duplicate
delivery copies, user journeys, likely follow-up features, and failure
propagation. The hundred-step horizon examines protocol and brand evolution,
desktop/mobile/embedded platform expansion, data migration, extension APIs,
privacy, safety, licensing, support burden, and maintainability. Work both
forward from the proposed change and backward from the intended product, run a
pre-mortem, and record a counterfactual where the preferred design is wrong.
Long-horizon ideas belong in the roadmap with triggers and validating
experiments; do not speculative-build them without current evidence.

The execution pass is maximally concrete. Reduce the chosen direction to small
steps with exact files, inputs, outputs, failure handling, a test that can fail,
and evidence required to pass. Change one hypothesis at a time. Do not use a
roadmap, design intent, mock, or optimistic language as a substitute for a
working step. Broad thinking prevents omissions; narrow execution prevents
fantasy delivery.

Every substantial task uses this managed loop:

1. `Unfinished`: inventory known gaps, hidden assumptions, adjacent risks,
   requested outcomes, and candidate extensions; rank P0 through P3.
2. `Before action`: establish a reproducible baseline, propose alternatives,
   state tradeoffs, self-refute the recommendation, define evidence and rollback,
   and research unresolved claims.
3. `During action`: keep a live checklist, record discoveries and deviations,
   validate each small step, and create recoverable checkpoints.
4. `Completed`: list only work actually performed and attach its evidence level.
5. `After action`: reread the result as a beginner, operator, designer, attacker,
   maintainer, and future integrator; find omissions, regressions, surprising
   behavior, needless complexity, and the next high-value expansion.
6. Move every residual item back to `Unfinished`; never let it disappear inside
   a success summary.

Planning is not permission to stall. Once a safe, testable next step is known,
execute it without making the user repeat the request.

## Research And Benchmarking

Research when behavior is unclear, a fix has failed, architecture is disputed,
the field changes quickly, or mature prior art may prevent reinvention. Search
local code and history first, then official specifications, then maintained
high-signal repositories and academic or industry references. For external
work, record source, license, maintenance activity, adoption signal, applicable
idea, and the reason to adopt or reject it. Read the relevant implementation
fully; never shallow-copy a screenshot, prompt, or code fragment.

Useful process references include specification-driven planning, systematic
root-cause debugging, fresh verification before completion, independent review,
production-agent control loops, persistent working files, and evidence
provenance. Popularity is a signal, not proof. A fashionable framework that
conflicts with this product's safety, performance, or usability constraints must
be rejected explicitly.

After three failed hypotheses on the same defect, stop stacking patches and
reassess the architecture, shared state, test model, and observability.

## Evidence Language

Every claimed capability must use exactly one of these evidence levels:

1. `implemented`: code exists; no execution claim.
2. `mock-tested`: automated behavior passed with a mock or simulator.
3. `fresh-install-tested`: passed from an empty temporary install directory
   without reusing project caches or installed plugin dependencies.
4. `hardware-tested`: passed on an identified physical device with timestamped
   readback.
5. `blocked`: not accepted; state the exact missing evidence and next action.

Never summarize lower evidence as "passed", "ready", "connected", or
"controllable" without naming the level. HTTP 2xx, a sent MQTT/WS/BLE command,
an online badge, a mock device, and stale state are not physical success.

A physical output acceptance record requires all four items from the same run:
the command, explicit target-value device readback, automatic-stop readback,
and a final explicit readback where every output channel is zero. If any item is
missing, record `blocked` and issue an emergency stop before doing other work.

## Proactive Defect Expansion

Do not patch only the exact symptom reported by the user. For every defect:

1. Identify the root cause and the false assumption that allowed it.
2. Search all sibling components, routes, transports, brands, viewports, themes,
   modes, and lifecycle states for the same pattern.
3. Add a regression test for the reported path and at least one adjacent path.
4. Re-run the relevant full workflow, not only the edited function.
5. Update the verification matrix with evidence and remaining gaps.

Default state matrices include: first install/redeploy/upgrade/uninstall;
BLE/MQTT/offline/reconnect/wrong-device; AI director/local gameplay/emergency
stop; no device/one device/multiple devices; light/dark theme; 320, 375, 768,
1024, 1440, and 1920 CSS-pixel widths; 100%, browser zoom extremes, long text,
empty data, loading, error, and permission-denied states.

## Iteration Decay Defense

Every code-change round starts from a recoverable Git commit. If the worktree is
already dirty, inspect it, run the smallest relevant checks, and create a
clearly named checkpoint before making the next behavioral change. A checkpoint
may preserve blocked work, but it must never be described as accepted or
complete. Do not amend checkpoints and do not use destructive rollback.

Before editing code, analyze the latest commit for intrinsic risks, behavior it
may have silently removed, assumptions inherited from older code, duplicate
implementations that may have drifted, and tests that can pass without proving
the user workflow. Record that analysis in
`integrations/control-panel/docs/agent/quality-decay-ledger.md`. The entry must
name the base commit, baseline evidence, adversarial tests to add, and explicit
rollback point. Recent green tests are input to this analysis, not proof that
quality is intact.

Tests added for a change must try to falsify it. Select applicable boundary,
invalid-input, timeout, partial-failure, stale-cache, duplicate-entry,
concurrency, reconnect, restart, idempotency, low-resource, and real-hardware
cases. A happy-path mock alone cannot close a defect. For high-risk work, use an
independent reviewer or model when available. When no independent reviewer is
available, perform a separate hostile review pass from the diff without relying
on the implementation narrative.

After tests pass, update the same ledger entry with latent risks and a quality
dimension assessment covering functionality, safety, evidence integrity,
installation, compatibility, UX, performance, maintainability, observability,
and security. Each dimension is `improved`, `unchanged`, `degraded`, or
`unknown`, with evidence. Any unexplained degradation or high-risk unknown
blocks a normal commit. Move residual issues back to the unfinished ledger.

For device control, installers, authentication, privacy, releases, migrations,
and cross-system changes, ordinary adversarial tests are insufficient. Run the
repository red-team gate and independently try to invalidate code, tests, and
evidence through clean-room install, malformed inputs, secret and dependency
scans, stale/replayed/tampered evidence, fail-open paths, mutation negative
controls, fuzz/property tests, concurrency, fault injection, restart, resource
pressure, and verified safe recovery. A critical regression test must prove it
fails when its guarded defect is deliberately reintroduced in an isolated copy.
No red-team test may exceed the user's physical-device authorization or the
minimum-output four-evidence safety protocol. Any unresolved high finding blocks
push, merge, release, and a normal completion claim.

The delivery gate must fail when product code changed without the quality decay
ledger changing in the same working diff or commit. Before beginning another
round, create a non-amended commit containing the reviewed code, adversarial
tests, and ledger update together.

## UI Product Rules

Use the installed `ui-ux-pro-max`, Playwright, and screenshot skills for UI work.
Preserve the established product language and glass treatment unless the user
explicitly changes direction. Design priority is always:

1. emergency stop, current controller, physical output, safety, authorization;
2. the current task, gameplay, sensors, dialogue, and the next action;
3. setup, diagnostics, ecosystem, history, protocol, and developer detail.

The default surface must answer who controls the device, whether output is
safe, and what the user can do next. Do not duplicate those answers lower on the
page. No submenu may contain another submenu. Do not hide available actions in
an unlabeled internal scroll area. Replace a detail region in place or let it
participate in page scrolling. Keep one visual parent, one active detail layer,
and one obvious close/back action.

Apply the principle of least astonishment: familiar controls behave familiarly,
defaults are safe, labels describe user outcomes, reinstall is idempotent, close
really closes, and no hidden state changes control ownership. Also apply
progressive disclosure, recognition over recall, proximity/common-region
grouping, consistent alignment, Hick's law for choices, Fitts's law for primary
targets, and visible system status. These principles are checks, not decoration.

Only explanatory body copy may wrap by default. Product titles, control labels,
state names, numeric units, and compact action names stay on one line or use an
intentional alternate label at narrow sizes; they must never disappear, become
vertical text, overlap, or silently clip. Browser zoom may scale the interface,
but it must not change information order, hide functions, or break layout.

Preserve highest-priority liquid-glass surfaces and both light and dark themes.
Do not turn every section into a card, nest cards for visual padding, or mix
unrelated glass depths. Parent modules and simultaneously opened child modules
must use a deliberate shared grid and consistent dimensions. Real-time sensor
and output visualizations must fill their available track, include the number
and unit, and avoid duplicate textual readouts.

Do not expose internal prompts, implementation notes, route intervals, protocol
terminology, or developer self-talk as user copy. Use concise branded language
that a first-time user can act on without knowing Git, MQTT, BLE, REST, or model
tool terminology. The SillyTavern HUD and the control-terminal companion may
share data contracts but maintain independent display preferences and layouts.

Before calling UI work complete, capture real browser screenshots at the size
matrix above in both themes. Check clipping, disappearing text, unintended title
wrap, overlap, horizontal overflow, nested scroll, abrupt breakpoint movement,
z-index, touch target size, focus order, reduced motion, loading shifts, and
sticky/floating behavior while scrolling. Build success alone is not UI proof.

## Installation And Runtime

The beginner path must start from a single platform entry and must install the
plugin, UI extension, control runtime, frontend build, and BLE runtime or report
which exact stage failed. Never ignore dependency failures. Never print a final
success message when any required stage failed.

Installer acceptance must include an empty temporary SillyTavern-shaped folder,
real plugin dependency installation, copied UI files, enabled server plugins,
port 8001 preservation, runtime import checks, and an idempotent redeploy. A
test using `--skip-npm-install` is only a copy-layout test.

Before a fresh SillyTavern run, offline build, or release red team, record `df`
and the existing `st-iot-*` temporary inventory. Keep at most one current
SillyTavern installation plus one protected migration backup that may contain
the user's characters, chats, settings, or plugins. Do not create a third
persistent copy. Large offline assets and dependency trees must live under one
run-specific temporary root with guaranteed cleanup; retain only the selected
release candidate, and delete superseded generated bundles after hashes and
reports are recorded. A successful run that leaves an unowned temporary tree
is a failed hygiene check and blocks the checkpoint.

## Git And Delivery

Before integration, inventory branches and worktrees and compare merge bases.
Do not merge or replace `main` until all commission gates are accepted. Never
discard or rewrite user changes. Create a recoverable checkpoint before risky
operations.

After each clean milestone: run focused tests, inspect `git diff --check`, review
the diff, then create a non-amended checkpoint commit. Before push: run
`npm run verify:delivery:full`, perform a code review, scan for secrets, and
ensure the verification matrix matches the evidence. Explain Git terms in plain
Chinese in user-facing reports. A failed gate blocks push/merge but does not
block continued local diagnosis and repair.

Do not expose keys in UI, logs, screenshots, fixtures, commits, or reports. Do
not hardcode credentials. Built-in credentials are never rendered as input
values, including masked values.

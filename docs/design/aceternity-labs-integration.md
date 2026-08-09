# Aceternity Labs + UI UX Pro Max

Status: installed as reference tooling on 2026-08-10. This is not a production
React/Tailwind dependency and must not override the XiaoNian Vue/Electron
information architecture.

## What Is Installed

The project has a `components.json` registry entry for `@aceternity`, pointing
to the official Aceternity registry. The project also has `shadcn` as a
development-only CLI dependency for registry search, preview and MCP support.
The local Codex config has the official shadcn MCP server entry:

```toml
[mcp_servers.shadcn]
command = "npx"
args = ["shadcn@latest", "mcp"]
```

Restart Codex after the config change if the MCP server does not appear in a
new task. A timestamped backup of the previous local config was created outside
the repository.

Project commands:

```bash
npm run design:aceternity:list
npm run design:aceternity:search -- -q "timeline"
npm run design:aceternity:view -- @aceternity/timeline
```

Note: `shadcn search` requires the query flag. `npm run design:aceternity:search
-- timeline` is invalid because `timeline` is parsed as another registry.

## Current Registry Evidence

2026-08-10 live tooling check:

- `npm run design:aceternity:list` returned 276 items and displayed entries
  1-100.
- `npm run design:aceternity:list -- --offset 100` displayed entries 101-200.
- `npm run design:aceternity:list -- --offset 200` displayed entries 201-276.
- Viewed representative candidates: `@aceternity/timeline`,
  `@aceternity/bento-grid`, `@aceternity/tabs`,
  `@aceternity/floating-dock`, `@aceternity/file-upload`,
  `@aceternity/focus-cards`, `@aceternity/stateful-button`,
  `@aceternity/background-lines` and `@aceternity/draggable-card`.

This evidence proves the reference library is reachable and broad enough to
mine. It does not prove the XiaoNian UI is mature, and it does not authorize
copying React/Tailwind code into production.

## Required Workflow

Use `ui-ux-pro-max` first, then Aceternity. The order matters because
`ui-ux-pro-max` supplies product-fit, accessibility, responsive, form,
navigation, motion and stack rules, while Aceternity supplies high-quality
visual and interaction references.

For each UI round:

1. Reread `ui-ux-pro-max/SKILL.md`, the directed references and project rules.
2. Run a relevant `ui-ux-pro-max` rule search and record selected/rejected rules
   in `docs/agent/quality-decay-ledger.md`.
3. Inspect Aceternity breadth first, then view focused candidates for the
   current problem. At minimum cover layout/bento, timeline/progress,
   tabs/active capsules, dock/quick anchors, material/file intake, focus cards,
   stateful buttons, draggable/resizable affordances, background ambience,
   loading and empty/error-state categories when they affect the surface.
4. Translate the useful idea into Vue, semantic HTML and project CSS.
5. Record why each candidate family was adopted, adapted or rejected.
6. Verify with focused unit/static checks plus current browser or Electron
   visual evidence before claiming anything beyond `implemented`.

## Allowed Use

Good Aceternity uses for XiaoNian include layered depth, ambient lighting,
direct-manipulation affordances, stateful button feedback, meaningful loading,
spatial continuity, timeline/card polish, subtle pointer tracking and reusable
motion timing ideas.

For the waveform workspace, the translation target is not "more decorative
cards." It is one silkier operational surface: material intake feels like a
drop zone or library shelf, concrete devices feel like selectable track cards,
each A/B or typed channel can be edited independently, timeline/progress is
visible, buttons show loading/success/blocked state, quick anchors move within
the same page, and draggable/resize handles have keyboard alternatives and
visible bounds.

Hero references are not banned. Use them when they become a functional focus
surface: a polished current-scene overview, active device group, total
countdown, STOP/status projection, next action and emotional XiaoNian identity
can live together as a strong hero-like composition. Reject only hero blocks
that behave like marketing decoration, push required controls below the fold,
or substitute a slogan for direct manipulation.

2026-08-10 correction: the component-library requirement is a durable acceptance
gate, not a reminder for the current chat. A UI round is blocked unless its
ledger names the Aceternity pages/families inspected, the `ui-ux-pro-max` rules
selected first, what was adapted into Vue/CSS, what was rejected, and why the
final composition improves the user's actual task. "All use" means extracting
all useful transferable principles across the relevant families. It does not
mean importing every component, and it also does not permit timid use that
leaves the workspace looking like a raw numeric form, a table of device/channel
rows, a few feature-reduced presets, or a generated card pile.

Do not copy React, Next.js, Tailwind, shadcn, Radix or Motion code directly into
production Vue files unless a separate architecture decision explicitly chooses
that stack change. Do not install React, `motion` or other runtime dependencies
merely to use an Aceternity effect. Do not let Aceternity visuals reintroduce a
control center, brand page, backend terminal, plugin HUD, duplicate waveform
editor or hidden advanced state.

Reject any candidate when it relies on hover-only discovery, demands pixel
precision, creates nested scroll traps, hides required capability in an expert
drawer, turns engineering numbers into the primary working surface, blocks the
global STOP/status strip, or makes the page feel like a component gallery rather
than a finished client.

## XiaoNian-Specific Fit Rules

Aceternity is a polish source, not the product owner. XiaoNian still opens on
conversation, keeps `全局高级判断与快捷控制` as the shared status/repair strip,
uses `工作区` for waveform and scene orchestration, uses `设置 / 设备与控制` for
persistent permission and safety settings, and keeps diagnostics separate.

For the waveform workspace, prefer Aceternity candidates that help users see
material, device instances, channel tracks, clip duration, loop, countdown,
preview, stop and blocked reasons in one natural arrangement. Reject candidates
that add decorative movement, hide controls in hover-only interactions, require
precision gestures, cause z-index interception or make engineering parameters
look like the primary user task.

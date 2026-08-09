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

## Required Workflow

Use `ui-ux-pro-max` first, then Aceternity. The order matters because
`ui-ux-pro-max` supplies product-fit, accessibility, responsive, form,
navigation, motion and stack rules, while Aceternity supplies high-quality
visual and interaction references.

For each UI round:

1. Reread `ui-ux-pro-max/SKILL.md`, the directed references and project rules.
2. Run a relevant `ui-ux-pro-max` rule search and record selected/rejected rules
   in `docs/agent/quality-decay-ledger.md`.
3. Search or view Aceternity candidates only for the current problem.
4. Translate the useful idea into Vue, semantic HTML and project CSS.
5. Record why the candidate was adopted, adapted or rejected.
6. Verify with focused unit/static checks plus current browser or Electron
   visual evidence before claiming anything beyond `implemented`.

## Allowed Use

Good Aceternity uses for XiaoNian include layered depth, ambient lighting,
direct-manipulation affordances, stateful button feedback, meaningful loading,
spatial continuity, timeline/card polish, subtle pointer tracking and reusable
motion timing ideas.

Do not copy React, Next.js, Tailwind, shadcn, Radix or Motion code directly into
production Vue files unless a separate architecture decision explicitly chooses
that stack change. Do not install React, `motion` or other runtime dependencies
merely to use an Aceternity effect. Do not let Aceternity visuals reintroduce a
control center, brand page, backend terminal, plugin HUD, duplicate waveform
editor or hidden advanced state.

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

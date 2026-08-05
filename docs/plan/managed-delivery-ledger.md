# Managed Delivery Ledger

Updated: 2026-08-05.

## Unfinished

| Priority | Item | Required evidence |
| --- | --- | --- |
| P0 | Validate an installed Windows build | Clean install, launch, graceful quit, uninstall and final zero-state readback |
| P0 | Complete dependency vulnerability audit | A registry endpoint must return a valid `npm audit --omit=dev` result |
| P1 | Complete browser/runtime acceptance | Dual-theme 320/375/768/1024/1440/1920 matrix, browser speech and a fresh SillyTavern HUD run |
| P1 | Publish the new remote and retire the old remote | New hosted release plus rollback bundle; no new remote was supplied |
| P2 | Restore provisioning | Independent control-panel provision interface, not yet available |

## Before Action

- Base commit: `05584ed`.
- Rollback tag: `xiaonian-client-migration-base-20260805`.
- Source branch was ahead 3 and behind 16 relative to its old remote; extraction
  did not merge, rebase, force-push or rewrite that remote.
- The accepted architecture keeps HTTP/SSE device knowledge in
  `controlPanelClient`; frontend and plugin callers use only the XiaoNian
  backend.
- An explicit `CONTROL_PANEL_URL` is the sole target. Default `5278 -> 3000`
  discovery runs only when that variable is unset.
- One-step rollback remains the migration tag; the old remote cannot be
  retired until the new hosted release and rollback bundle exist.

## Completed

- Created the full-history independent repository and preserved the source in
  annotated tag `xiaonian-client-migration-base-20260805`.
- Removed the embedded control panel, device transports, old root plugin mirror,
  legacy installers, offline runtime and device-layer tests from this product.
- Implemented the independent backend, HTTP/in-memory adapters, shared watchdog,
  output scheduler, settings/audit, chat, proactive turns, browser voice,
  waveforms, game state and Tavern compatibility routes.
- Reduced the SillyTavern integration to one loopback-only thin proxy and one
  canonical source directory, with a transactional installer that preserves
  the user's port `8001`.
- Delivered the responsive frontend and isolated Electron shell, including a
  fixed Vite document check, environment whitelist, single-instance ownership,
  denied navigation/permissions and bounded shutdown.
- Fixed hostile-review findings: expired active leases fail closed; automatic
  stop failure escalates to all-stop; safety reductions stop active output;
  waveform stop failures retain their handle; responsive commands stay visible.
- Added a deterministic Lucide Waves application icon in SVG, 512px PNG and
  256px ICO formats and wired it into Windows packaging.
- Hardened the delivery verifier to scan actual build selections, every file
  size, key containers, symlinks, unpacked `app.asar` and extraResources. Known
  `js-tokens` and GitHub secret-expression false positives have negative tests.
- Passed 100 automated tests, the production Vite build, unpacked packaging,
  NSIS packaging, artifact inspection, credential/device-boundary scanning and
  `git diff --check`.
- Launched the unpacked executable through Playwright, verified the XiaoNian
  renderer, visible emergency stop, no horizontal overflow and offline backend,
  then closed it with no remaining process or `5280` listener.
- Isolated virtual integration proved strength/shock target readback, short
  automatic stop, watchdog-expiry all-stop and normal-shutdown all-stop. Both
  test devices ended with every output field at zero; test processes and files
  were removed.

## Residual

- No new hosted Git remote or release destination was supplied. The original
  `st-iot-bridge` remote remains untouched and must not be deleted yet.
- The NSIS artifact was generated and inspected but not installed on a clean
  machine in this round.
- The attached Edge instance ignored requested viewport changes. Wide light and
  dark states passed, but the complete responsive browser matrix is not claimed.
- No runtime DeepSeek key was available, so no real model response is claimed.
- Public audit endpoints timed out and the available local endpoint rejected
  audit requests; dependency vulnerability status remains unknown.
- No physical-device test was authorized or performed.

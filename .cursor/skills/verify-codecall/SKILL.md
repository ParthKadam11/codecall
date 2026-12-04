---
name: verify-codecall
description: Verify CodeCall's HTTP/WS API surface — health, GitHub tarball index, code tools, and text session. Use when proving a change to ingest, tools, session, or providers before claiming done.
---

# verify-codecall

Drive the **real CodeCall server** the way an agent should: isolated port + data dir, HTTP/WS recipes, JSON proof artifacts. Primary surface is the API (not the Vite UI). Web UI on `:5173` is secondary and not required for these proofs.

Repo root: workspace containing `apps/server` and `apps/web`.

## Launch

Use a dedicated run id and non-default port so you never fight a developer server on `:8787`.

```bash
export CODECALL_VERIFY_RUN_ID="run-$(date -u +%Y%m%dT%H%M%SZ)"
export CODECALL_VERIFY_PORT=18787   # change if busy
cd <repo-root>
node .cursor/skills/verify-codecall/scripts/launch.mjs
```

Ready when stdout JSON has `"ok": true` and `artifacts/launch-health.json` exists for that run. The script waits until `GET /health` returns `{ ok: true, service: "codecall-server" }`.

Env inherited from the repo `.env` (via server dotenv) for optional `GROQ_API_KEY` / `GITHUB_TOKEN`. Text-session proof works with the **stub LLM** when Groq is unset.

Teardown: see **Cleanup** (do not kill by process name).

## Doctor

Read-only check — run whenever anything looks off:

```bash
export CODECALL_VERIFY_RUN_ID=<same-as-launch>
export CODECALL_VERIFY_PORT=<same-as-launch>
node .cursor/skills/verify-codecall/scripts/doctor.mjs
```

Expect exit `0` and `doctor.json` with `ok: true`. Fail if health is down, wrong service name, or port/meta mismatch.

## Drive

Always set the same `CODECALL_VERIFY_RUN_ID` and `CODECALL_VERIFY_PORT` as launch. Prefer the feature map under `features/` for full journeys. Quick commands:

**Index a public repo** (default `https://github.com/sindresorhus/is`):

```bash
node .cursor/skills/verify-codecall/scripts/drive-index.mjs
```

**Code tools** (requires a prior successful index for that `repoId` on this server instance):

```bash
export CODECALL_VERIFY_REPO_ID=sindresorhus/is
node .cursor/skills/verify-codecall/scripts/drive-tools.mjs
```

**Text session over WebSocket** (assistant transcript required; stub LLM OK):

```bash
export CODECALL_VERIFY_REPO_ID=sindresorhus/is
node .cursor/skills/verify-codecall/scripts/drive-session-text.mjs
```

**Latency harness** (`GET /api/metrics/latency` + optional text probes; hosted p50 needs voice keys):

```bash
export CODECALL_VERIFY_REPO_ID=sindresorhus/is
node .cursor/skills/verify-codecall/scripts/drive-latency.mjs
```

Stable handles: route paths `/health`, `/api/repos`, `/api/tools/*`, `/ws/session`. Do not use pixel coordinates. Do not call internal setters.

## Evidence

Proof artifacts live under:

`.cursor/skills/verify-codecall/artifacts/<CODECALL_VERIFY_RUN_ID>/`

| File | Meaning |
|---|---|
| `launch-health.json` | Server became usable |
| `doctor.json` | Instance worth driving |
| `load-repo.json` | Index action + response (`status=ready`, `fileCount>0`) |
| `code-tools.json` | list/search/read succeeded |
| `text-session.json` | WS user message → assistant transcript |
| `cleanup.json` | Teardown record |

Proof standards:

- Exercise real HTTP/WS user paths, not test-only hooks.
- Capture the request and the resulting JSON (action + state).
- Side effects: indexed files appear under the run's `DATA_DIR` scratch tree; tools read that index.
- Mocks only at vendor boundaries already stubbed by missing API keys (LLM stub).

**Cleanup must not delete this artifacts directory.**

## Cleanup

Stops only the PID recorded for this run and removes scratch data (`DATA_DIR` + pid/log/meta). Preserves `artifacts/`.

```bash
export CODECALL_VERIFY_RUN_ID=<same-as-launch>
node .cursor/skills/verify-codecall/scripts/cleanup.mjs
```

Confirm `artifacts/<run-id>/` still exists afterward (including `cleanup.json`).

## Helpers

All helpers are Node ESM scripts (Windows/macOS/Linux via repo `pnpm`):

| Script | Invocation |
|---|---|
| Launch | `node .cursor/skills/verify-codecall/scripts/launch.mjs` |
| Doctor | `node .cursor/skills/verify-codecall/scripts/doctor.mjs` |
| Index | `node .cursor/skills/verify-codecall/scripts/drive-index.mjs` |
| Tools | `node .cursor/skills/verify-codecall/scripts/drive-tools.mjs` |
| Text WS | `node .cursor/skills/verify-codecall/scripts/drive-session-text.mjs` |
| Cleanup | `node .cursor/skills/verify-codecall/scripts/cleanup.mjs` |

Shared path/port helpers: `scripts/lib.mjs`.

## Isolate

Two verify runs can coexist if they use different `CODECALL_VERIFY_PORT` and `CODECALL_VERIFY_RUN_ID` values. Never drive a server you did not launch for this run (doctor + meta pid). Do not use the developer's `:8787` instance for proofs.

## Feature map

See [`features/README.md`](features/README.md).

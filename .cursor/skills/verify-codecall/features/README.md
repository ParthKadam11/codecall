# CodeCall verification map

Maintained source for verifying user-facing CodeCall behavior. Read this index, then the matching feature file.

## Baseline preconditions

- Launch via `node .cursor/skills/verify-codecall/scripts/launch.mjs` with a unique `CODECALL_VERIFY_RUN_ID` and free `CODECALL_VERIFY_PORT` (default `18787`).
- Run `doctor.mjs` and require `ok: true`.
- Never drive an instance that was not started by this verification run.
- Optional: set `GITHUB_TOKEN` / `GROQ_API_KEY` in repo `.env`. Index works without a token at low rate; text works with stub LLM when Groq is unset.

## Driving conventions

- Prefer HTTP/WS routes over the Vite UI for proofs.
- Treat commands as literal; keep env vars for the same run.
- Restore nothing global — each run uses disposable `DATA_DIR` under `.scratch/<run-id>/`.
- Do not delete `artifacts/<run-id>/` during cleanup.

## Proof and skip reporting

- Capture request + response bodies in the named JSON artifacts.
- Mutation proof for index: `fileCount > 0` and tools can list paths.
- Report unreachable paths with the unmet precondition (e.g. index not run before tools).

## Features

- [Health](./health.md) — server liveness and identity.
- [Load repo](./load-repo.md) — paste/public URL ingest via tarball index.
- [Code tools](./code-tools.md) — list, search, read against the index.
- [Text session](./text-session.md) — WebSocket text chat with optional tools/LLM.

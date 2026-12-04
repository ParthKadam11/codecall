# Health

Health tells the user (and agents) that the CodeCall server is up and which providers/budgets are active.

## Sub-features

- `health-ok` returns `{ ok: true, service: "codecall-server" }`.
- `health-providers` includes provider path names and budget snapshot fields.

## How to get to it (user POV)

- Open the app; the UI fetches `/health` for the status line.
- Call `GET /health` directly.

## Driving it with verify-codecall scripts

Preconditions:

- Server launched for this `CODECALL_VERIFY_RUN_ID` / port.

- **Doctor.** Run `node .cursor/skills/verify-codecall/scripts/doctor.mjs`. Exit code `0`. Artifact `doctor.json` has `ok: true` and `checks.health.service` is `codecall-server`.

## Gotchas

- A process on `:8787` is not this verify instance unless you launched it with the verify port.
- `doctor` without a prior `launch` for the same run id still can pass if something else owns the port — always compare `meta.json` pid/port when present.

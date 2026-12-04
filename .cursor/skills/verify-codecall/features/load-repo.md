# Load repo

Load repo accepts a public GitHub URL, downloads the commit tarball, unpacks it safely, and indexes files for later tools/chat.

## Sub-features

- `index-public` indexes a public repo and returns `status: ready`.
- `index-cache-hit` returns `cacheHit: true` on a second identical index in the same process/data dir.
- `index-reject-invalid` rejects non-GitHub or malformed URLs with 400.

## How to get to it (user POV)

- Paste a URL and choose **Load repo** in the web UI.
- `POST /api/repos` with `{ "url": "https://github.com/owner/repo" }`.

## Driving it with verify-codecall scripts

Preconditions:

- Verify server healthy (`doctor.mjs` ok).
- Network access to GitHub/codeload.

- **Index fixture.** Run `node .cursor/skills/verify-codecall/scripts/drive-index.mjs`. Exit `0`. Artifact `load-repo.json` has `ok: true`, `body.status` is `ready`, `body.fileCount` > 0, `body.repoId` is `sindresorhus/is`.
- **Cache hit.** Run `drive-index.mjs` again against the same server. `body.cacheHit` is `true`.
- **Invalid URL.** `POST /api/repos` with `{ "url": "not-a-repo" }`. HTTP 400 and an error payload (manual curl is fine).

## Gotchas

- GitHub unauthenticated rate limits can fail index; set `GITHUB_TOKEN` if you see 429.
- Very large repos hit size/file caps — use the small fixture for smoke proofs.
- In-memory latest meta is per process; a new launch with empty `DATA_DIR` still can cache-hit from disk for the same sha.

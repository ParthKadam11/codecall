# Code tools

Code tools let the agent (and HTTP clients) list, search, and read files from the indexed repo without inventing paths.

## Sub-features

- `list-files` returns indexed paths.
- `search` returns path/line/snippet hits.
- `read-file` returns a bounded line range and content.

## How to get to it (user POV)

- Ask a text/voice question that triggers tools after a repo is loaded.
- Call `GET /api/tools/list_files|search|read_file` with `repoId`.

## Driving it with verify-codecall scripts

Preconditions:

- Verify server healthy.
- Successful `drive-index.mjs` for `sindresorhus/is` on this instance.

- **Tools bundle.** `export CODECALL_VERIFY_REPO_ID=sindresorhus/is` then `node .cursor/skills/verify-codecall/scripts/drive-tools.mjs`. Exit `0`. Artifact `code-tools.json` shows non-empty `list.body.paths`, successful `search`, and `read.body.content` string.

## Gotchas

- Tools return 404 if the repo was never indexed in this server process / cache.
- `repoId` is lowercase `owner/repo`.
- Search is case-insensitive substring, not regex.

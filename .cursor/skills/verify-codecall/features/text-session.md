# Text session

Text session lets a user chat about the loaded repo over the session WebSocket without taking a voice slot.

## Sub-features

- `text-reply` returns an assistant transcript for a user `text_message`.
- `text-with-repo` passes `repoId` so tools can run when an LLM key is configured.
- `text-stub` still replies when `GROQ_API_KEY` is unset (stub provider).

## How to get to it (user POV)

- Type in the text box and choose **Send** (or press Enter).
- Send JSON `{ "type": "text_message", "text": "...", "repoId": "owner/repo" }` on `/ws/session`.

## Driving it with verify-codecall scripts

Preconditions:

- Verify server healthy.
- Prefer a prior index so `repoId` is meaningful.

- **WS text.** `export CODECALL_VERIFY_REPO_ID=sindresorhus/is` then `node .cursor/skills/verify-codecall/scripts/drive-session-text.mjs`. Exit `0`. Artifact `text-session.json` has `ok: true` and non-empty `assistantText`.

## Gotchas

- Voice slots are unrelated; text must work even when voice budget is exhausted.
- With Groq configured, tool rounds may emit `tool_start` / `tool_end` / `cite` before the assistant transcript — wait for assistant `transcript`, not merely `thinking`.
- Browser `WebSocket` vs Node: the drive script uses the runtime WebSocket global (Node 20+).

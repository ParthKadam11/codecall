#!/usr/bin/env node
/**
 * Drive text chat over /ws/session with an optional repoId.
 * Works with stub LLM (no GROQ_API_KEY) — expects an assistant transcript.
 */
import { ensureDirs, runId, writeJson, wsUrl, defaultPort } from "./lib.mjs";

const id = runId();
const paths = await ensureDirs(id);
const repoId = process.env.CODECALL_VERIFY_REPO_ID ?? "sindresorhus/is";
const text =
  process.env.CODECALL_VERIFY_TEXT ??
  "In one short sentence, what is this repository about?";

const events = [];
const url = wsUrl(defaultPort());

const proof = await new Promise((resolve) => {
  const ws = new WebSocket(url);
  let settled = false;
  const timer = setTimeout(() => {
    if (!settled) {
      settled = true;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      resolve({
        feature: "text-session",
        ok: false,
        error: "timeout waiting for assistant transcript",
        events,
      });
    }
  }, 45_000);

  ws.addEventListener("open", () => {
    ws.send(
      JSON.stringify({
        type: "text_message",
        text,
        repoId,
      }),
    );
  });

  ws.addEventListener("message", (msg) => {
    let parsed;
    try {
      parsed = JSON.parse(String(msg.data));
    } catch {
      return;
    }
    events.push(parsed);
    if (
      parsed?.type === "transcript" &&
      parsed.role === "assistant" &&
      parsed.final !== false
    ) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        ws.close();
        resolve({
          feature: "text-session",
          ok: true,
          repoId,
          userText: text,
          assistantText: parsed.text,
          events,
        });
      }
    }
  });

  ws.addEventListener("error", () => {
    if (!settled) {
      settled = true;
      clearTimeout(timer);
      resolve({
        feature: "text-session",
        ok: false,
        error: "websocket error",
        events,
      });
    }
  });
});

await writeJson(`${paths.artifacts}/text-session.json`, proof);
console.log(JSON.stringify(proof, null, 2));
process.exit(proof.ok ? 0 : 1);

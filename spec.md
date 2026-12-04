# CodeCall — Product & System Spec

## 1. Purpose

CodeCall lets a user paste a **public GitHub repo URL**, then **talk or text** with an agent that can search and cite real files. Answers are short spoken sentences, not code dumps. Built as a portfolio-grade voice + code-RAG system: owned orchestrator, provider interfaces, cost/latency control — not a managed voice-agent wrapper.

## 2. Goals

| Goal | Target |
|---|---|
| No-tool voice first audio | ~**800 ms p50** (Deepgram endpoint → first Cartesia audio) |
| Tool / search turns | Prerecorded filler by ~**700 ms**; answer when ready |
| Index ~500 files | Under ~**30 s** on cache miss; near-instant on SHA cache hit |
| Cost | Hard daily voice + LLM budgets; degrade instead of surprise spend |
| Safety | Never execute repo code; public repos only; grounded paths only |
| UX | Chrome desktop; no signup; text always available; voice slot-limited |

## 3. Non-goals (v1)

- Managed platforms as the product core (OpenAI Realtime, Vapi, Bland, etc.)
- Running, building, or importing code from user archives
- Auth / multi-tenant accounts
- Holding self-hosted CPU Whisper to the 800 ms SLA
- Unlimited concurrent hosted voice on one VPS

## 4. Architecture

```text
Browser                         VPS                              Vendors
───────                         ───                              ───────
UI, VAD, barge-in, playback     API gateway                      Deepgram (live STT)
Session orchestrator (client)   Provider router + budgets        Cartesia (stream TTS)
                                 Tarball FTS cache + tools        Fast LLM (e.g. Groq)
                                 LLM proxy (keys server-side)     GitHub (tarball@sha)
                                 Cold Whisper/Piper (fallback)
```

### Placement rules

| Concern | Where |
|---|---|
| Mic capture, barge-in, playback queue, turn UI | Client |
| API keys, STT/TTS/LLM calls, budgets, slots | Server |
| Repo ingest + search index + code tools | Server (shared cache) |
| Text Q&A (no STT/TTS) | Same tools/LLM; cheapest scale path |

## 5. Functional requirements

### 5.1 Repo ingest

1. User pastes `https://github.com/owner/repo`.
2. Server validates public GitHub URL; rejects private/invalid/too large with clear errors.
3. Resolve default branch → commit SHA → download **tarball** (not full `git clone`).
4. Hostile unpack: size/file caps (~500 indexed files), skip binaries/`node_modules`/media, reject symlink escapes, **never exec**.
5. Build SQLite FTS index + file tree + light symbol map; optional short LLM summary.
6. Cache key: `owner/repo@sha`. TTL + disk LRU. Progress events to UI.

### 5.2 Modes

- **Text (always on):** same index/tools/memory/citations; no voice slot or STT/TTS spend.
- **Voice (queued / slot-limited):** Deepgram live STT → LLM → Cartesia stream TTS.

### 5.3 Agent behavior

- Spoken answers: **1–2 short sentences**, no markdown/code dumps.
- Tools: `list_files`, `search`, `read_file`, `find_definition` — return real paths/lines only; if empty, say so.
- Emit `cite` for UI highlight while speaking/replying.
- Follow-up memory within the session (“where is that called?”).
- On tool/search > ~700 ms without audio: play prerecorded “Let me look…” filler.
- Barge-in: client cancels playback + aborts in-flight LLM/TTS immediately.

### 5.4 Call states

`idle → listening → endpointed → thinking → tool_pending → speaking`  
(+ `queued`, `error`)

## 6. Voice pipeline (hot path)

1. Browser streams PCM to server WS; server proxies to **Deepgram live** WebSocket.
2. Use Deepgram **endpointing** as user-turn end (`t0` for latency).
3. Client energy VAD primarily for **barge-in while agent speaks**.
4. Fast LLM streams tokens; **sentence-flush** to Cartesia (~first `.`/`?`/`!` or 80–100 chars).
5. Play first TTS audio chunk ASAP; continue streaming.
6. Log turn timings + estimated cost.

### Latency definitions

- **No-tool TTFB:** `t_deepgram_endpoint` → `t_first_cartesia_audio` (p50 target ~800 ms).
- **Tool turn:** filler by ~700 ms; final-answer TTFB measured separately.
- **Fallback (Whisper/Piper):** measured and labeled; not held to 800 ms.

## 7. Cost & capacity control

- Daily **voice** budget (STT time + TTS chars) and **LLM** token budget.
- Max concurrent voice sessions (e.g. 1–2 on a single VPS).
- Max call duration (e.g. 5 minutes).
- On budget/slot exhaustion: degrade to **text** (preferred) or cold self-hosted voice; never crash.
- Per-turn cost + timing logs.
- Whisper/Piper containers stay **cold** until fallback is needed.

## 8. Provider interfaces

All vendor calls behind swapable interfaces:

- `SttProvider` — live streaming STT  
- `TtsProvider` — streaming / chunked TTS  
- `LlmProvider` — chat stream + tools  
- `Retriever` / code tools — against cached index  

**Launch default:** Deepgram + Cartesia + fast LLM (e.g. Groq).  
**Fallback:** faster-whisper + Piper when budget/config requires.

## 9. Security

- Secrets only in server env; never ship keys to the client.
- Public repos only.
- Hostile archive handling (see §5.1).
- Read-only tools; no shell against repo contents.
- Rate-limit index and voice starts by IP.

## 10. Stack

- TypeScript end-to-end monorepo (`pnpm`): `apps/web`, `apps/server`, `packages/shared`.
- Shared Zod schemas for client/server session events.
- Deploy: Docker Compose + Caddy on a single VPS; data volume for index cache.

## 11. Repo layout

```text
codecall/
  apps/web/                 # UI, capture, barge-in, playback
  apps/server/              # API, WS, router, budgets, cache, tools
  packages/shared/          # Zod events + shared types
  services/whisper/         # cold fallback (later)
  services/piper/           # cold fallback (later)
  spec.md
  cursor.rules
  .cursor/rules/            # Cursor agent rules
  .env.example
```

## 12. Build sequence

1. Scaffold + session stubs + budgets  
2. LLM text path  
3. Tarball cache + tools + cites  
4. Deepgram + Cartesia voice vertical slice + barge-in + timings  
5. Text/voice parity, fillers, slots, budget router + fallback  
6. Harden unpack/limits, deploy, latency/cost table  

## 12b. Deploy (VPS)

```bash
cp .env.example .env   # fill GROQ / Deepgram / Cartesia (+ optional GITHUB_TOKEN)
docker compose up -d --build
# UI + API via Caddy: http://<host>:8080
# Cold fallback only if needed:
#   set WHISPER_URL=http://whisper:8000 PIPER_URL=http://piper:5000
#   docker compose --profile fallback up -d
```

Data volume: `codecall-data` → `/data` (tarball tree + FTS + symbols).

## 12c. Latency & cost table (targets / estimates)

| Path | Metric | Target / note | Rough cost driver |
|---|---|---|---|
| Hosted no-tool voice | Deepgram endpoint → first Cartesia audio | **p50 ~800 ms** | STT stream + LLM first token + TTS first chunk |
| Hosted tool turn | Time-to-filler | **≤700 ms** then answer | Filler TTS + tool I/O + LLM |
| Text turn | Tools + LLM, no STT/TTS | n/a (cheap scale) | LLM tokens only |
| Index cache miss | Tarball → FTS + symbols | **≤30 s** (~500 files) | GitHub bandwidth + CPU |
| Index cache hit | Same SHA | Near-instant | Disk read |
| Cold Whisper/Piper | Utterance → reply audio | Measured, **not** held to 800 ms | Local CPU; containers stay cold until used |
| Daily caps | Voice + LLM USD | Soft-hard via ledger; degrade to text | `VOICE_DAILY_BUDGET_USD`, `LLM_DAILY_BUDGET_USD` |
| Capacity | Concurrent voice | Default **2** slots / process | `MAX_CONCURRENT_VOICE_SESSIONS` |

Turn `timing` events log `tLlmFirstMs`, `tTtsFirstMs`, `tToolMs`, `estimatedCostUsd`, and `path` (`hosted` \| `fallback` \| `text`).

## 13. Success criteria

- [x] Paste public URL → index (or cache hit) → text and/or voice Q&A (verified hosted path with keys)  
- [x] Citations point at real files/lines; never invent paths (tool cites grounded against index)  
- [ ] No-tool hosted voice meets ~800 ms p50 under defined timer  
- [x] Tool turns never silent (filler)  
- [x] Budgets/slots enforce degrade-to-text  
- [x] No execution of ingested repo code (read-only path-jailed tools; no spawn/eval/import from tree)  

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
Browser                         Server (keys / budgets)           Pluggable backends
───────                         ───────────────────────           ──────────────────
UI, VAD, barge-in, playback     API + WS session                  STT: Deepgram | Whisper | BYOK…
Session client                  Provider router                   TTS: Cartesia | Piper | BYOK…
                                 Tarball FTS + code tools          LLM: Groq | OpenAI-compat | Sarvam…
                                 Budget + slot ledger              GitHub tarball@sha
```

Default hot path remains **Deepgram → fast LLM → Cartesia**. Other backends plug in behind the same interfaces (§8).

### Placement rules

| Concern | Where |
|---|---|
| Mic capture, barge-in, playback queue, turn UI | Client |
| API keys (including BYOK), STT/TTS/LLM calls, budgets, slots | Server |
| Repo ingest + search index + code tools | Server (shared cache) |
| Text Q&A (no STT/TTS) | Same tools/LLM; cheapest scale path |
| Local models | User-run sidecar (Ollama / Whisper / Piper); server calls URLs — not browser WASM in v1 |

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

All vendor calls behind swappable interfaces in `apps/server/src/providers`:

- `SttProvider` — live / chunked STT  
- `TtsProvider` — streaming / chunked TTS  
- `LlmProvider` — chat stream + tools  
- `Retriever` / code tools — against cached index  

**Launch default:** Deepgram + Cartesia + fast LLM (e.g. Groq).  
**Cold fallback (already):** Whisper HTTP + Piper when hosted voice is unavailable or budget forces degrade.

Turn / health path labels: `hosted` | `byok` | `local` | `fallback` | `text`.  
The **800 ms p50** SLA applies only to measured hosted Deepgram→Cartesia unless a path is re-benchmarked.

## 8b. Next: BYOK + local (reduce vendor lock-in)

**Product goal:** users can bring their own keys or run models on their machine so CodeCall is not locked to Deepgram / Cartesia / Groq. The orchestrator stays owned; vendors stay pluggable.

### Principles

1. New vendors = new provider classes + router/env — never special-case inside `textTurn` / session.
2. **Mix-and-match** allowed (BYOK STT + local LLM + Piper TTS).
3. **Keys stay server-side** (env or server-held session vault). No long-lived user keys in the browser.
4. **Local** = user-run sidecar (Ollama, Whisper HTTP, Piper). Browser WASM / WebLLM is optional later, not the v1 path.
5. LLM-only BYOK can still power **text** when voice providers are missing.
6. Budgets: platform keys → USD ledger; BYOK → rate limits + max call duration (soft/$ optional); local → `path=local`, best-effort latency.

### Phased plan (implement in order)

| Phase | Ship | Done when |
|---|---|---|
| **P0** | OpenAI-compatible `LlmProvider` (`baseURL` + `apiKey` + `model`) | One adapter covers Groq-compatible, OpenRouter, Ollama, LM Studio, Together via env |
| **P1** | Provider picker (env profiles first; session UI next) | ✅ `STT_PROVIDER` / `TTS_PROVIDER` / `LLM_PROVIDER`; session `set_providers` + UI; `/health` + `/api/providers` catalog |
| **P2** | Voice BYOK pack (e.g. OpenAI STT + OpenAI TTS; keep Piper) | ✅ OpenAI Whisper STT + OpenAI TTS via `OPENAI_API_KEY`; mix with Deepgram/Cartesia/Piper |
| **P3** | Sarvam adapters (LLM first; STT/TTS if APIs fit) | ✅ Sarvam LLM (`/v2/chat/completions`) + Saaras STT + Bulbul TTS via `SARVAM_API_KEY` |
| **P4** | Local pack: Ollama + Whisper + Piper on the user machine | ✅ Documented offline path — see §8c |
| **P5** | Optional browser lite (Web Speech / WebLLM) | ✅ Session **Lite** button — Web Speech STT + speechSynthesis TTS; labeled non-SLA |

### Env shape (land with each phase)

```text
LLM_PROVIDER=groq|openai|openrouter|ollama|openai_compatible|anthropic|gemini|sarvam|…
LLM_BASE_URL=           # openai_compatible / optional ollama override
LLM_API_KEY=
LLM_MODEL=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=

STT_PROVIDER=deepgram|openai|assemblyai|whisper_http|sarvam|browser_lite|…
TTS_PROVIDER=cartesia|openai|elevenlabs|piper_http|sarvam|browser_lite|…
ASSEMBLYAI_API_KEY=
ELEVENLABS_API_KEY=
```

### Agent notes

- One provider or one picker slice per commit.
- Reuse Whisper/Piper HTTP before adding browser WASM.
- Do not promise 800 ms for BYOK/local without measurement.
- Do not invent Excalidraw / diagram assets unless explicitly asked.

## 8c. Local pack (offline / cheap)

Run models on the operator machine. **Not** held to the hosted ~800 ms SLA. `/health` path should read `local` or `fallback`.

### 1. LLM — Ollama (or LM Studio)

```bash
# Install Ollama, then:
ollama pull llama3.2
# OpenAI-compatible API on :11434
```

```text
LLM_PROVIDER=openai_compatible
LLM_BASE_URL=http://127.0.0.1:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=llama3.2
```

LM Studio: same shape with its local OpenAI base URL (often `http://127.0.0.1:1234/v1`).

### 2. STT + TTS — Compose sidecars

```bash
docker compose --profile local up -d whisper piper
# Whisper → http://127.0.0.1:8000
# Piper   → http://127.0.0.1:5000
```

```text
STT_PROVIDER=whisper_http
TTS_PROVIDER=piper_http
WHISPER_URL=http://127.0.0.1:8000
PIPER_URL=http://127.0.0.1:5000
```

From Docker network (server container), use `http://whisper:8000` and `http://piper:5000` instead.

### 3. Verify

```bash
curl -s http://127.0.0.1:8787/health | jq .providers
# expect llm=openai_compatible, stt=whisper-http, tts=piper-http, path=local|fallback
```

Copy `.env.local.example` → `.env` for a ready-made local profile (no Deepgram/Cartesia/Groq required for text+voice).

## 9. Security

- Secrets only in server env (or server vault for BYOK); never ship keys to the client.
- Public repos only.
- Hostile archive handling (see §5.1).
- Read-only tools; no shell against repo contents.
- Rate-limit index, voice starts, and settings writes by IP.
- **Settings writes:** when `ADMIN_TOKEN` is set (or `NODE_ENV=production`), `PUT /api/settings` requires `Authorization: Bearer <ADMIN_TOKEN>`. Production without a token denies writes until configured. UI keeps the token in tab `sessionStorage` only.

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
  services/whisper/         # cold fallback sidecar
  services/piper/           # cold fallback sidecar
  spec.md                   # product + system source of truth
  cursor.rules
  .cursor/rules/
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
cp .env.example .env   # ADMIN_TOKEN + GROQ / Deepgram / Cartesia (+ optional GITHUB_TOKEN)
docker compose up -d --build
# UI + API via Caddy: http://<host>:8080  (CODECALL_HTTP_PORT)
# Local / cold voice sidecars (optional):
#   docker compose --profile local up -d whisper piper
#   # + Ollama on host — see §8c / .env.local.example
```

Data volume: `codecall-data` → `/data` (tarball tree + FTS + symbols + settings vault).  
Compose: pruned server image (`pnpm deploy --prod`), healthchecks, mem/CPU caps (server ~768 MB / 1 CPU), log rotation. Details: `DEPLOY.md`.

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

Turn `timing` events log `tLlmFirstMs`, `tTtsFirstMs`, `tToolMs`, `estimatedCostUsd`, and `path` (`hosted` \| `byok` \| `local` \| `fallback` \| `text`).

## 13. Success criteria

### Hosted v0 (done / remaining)

- [x] Paste public URL → index (or cache hit) → text and/or voice Q&A (verified hosted path with keys)  
- [x] Citations point at real files/lines; never invent paths (tool cites grounded against index)  
- [ ] No-tool hosted voice meets ~800 ms p50 under defined timer  
- [x] Tool turns never silent (filler)  
- [x] Budgets/slots enforce degrade-to-text  
- [x] No execution of ingested repo code (read-only path-jailed tools; no spawn/eval/import from tree)  

### Provider flexibility (§8b)

- [x] OpenAI-compatible LLM via `LLM_BASE_URL` (Ollama / OpenRouter / etc.)  
- [x] Explicit OpenRouter + Ollama LLM presets (plus Anthropic Messages + Gemini OpenAI-compat)  
- [x] Ops/user can pick STT + TTS + LLM source (hosted / BYOK / local) without code edits beyond env/UI  
- [x] Voice possible without Deepgram **or** without Cartesia (BYOK or Piper/Whisper)  
- [x] AssemblyAI STT + ElevenLabs TTS BYOK adapters  
- [x] Sarvam (or equivalent regional) BYOK for at least LLM  
- [x] Documented local sidecar path (Ollama + Whisper + Piper)  
- [x] Optional browser lite demo (Web Speech) clearly labeled non-SLA — session picker + settings  

### Deploy readiness

- [x] Docker Compose + Caddy (SPA + `/api` `/health` `/ws`) with healthchecks  
- [x] `ADMIN_TOKEN` gate + rate limit on settings writes; CORS via `CORS_ORIGIN`  
- [x] README + DEPLOY.md runbooks  



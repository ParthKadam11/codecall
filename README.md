# CodeCall

![CodeCall](docs/demo-1.png)

Talk or text with any **public GitHub repo**. Paste a URL, index the tarball at a commit SHA, ask by voice or text, and get short answers with real file cites — not hallucinated paths.

**Live demo:** [https://codecall.parthkadam.tech](https://codecall.parthkadam.tech)

Open the app → leave **Auto** on (or paste your own keys in **Settings**) → paste a public repo → ask.

---

## What actually happens

```text
Browser                         Server                              Backends
───────                         ──────                              ────────
Mic / typed question            WebSocket session vault             STT  Deepgram | OpenAI | …
PCM + barge-in                  Provider router (Auto / pinned)     LLM  Groq | OpenAI-compat | …
Playback queue                  Tarball ingest → SQLite FTS         TTS  Cartesia | ElevenLabs | …
Cite highlights                 Code tools + short answer           GitHub tarball @ SHA
                                Budgets, voice slots, timings
```

1. **Index** — Server resolves `owner/repo` → default branch → commit SHA, downloads the **tarball** (not a full `git clone`), unpacks with size/file caps, builds an FTS index + file tree + light symbols. Cache key: `owner/repo@sha` (hit ≈ instant; miss ≈ tens of seconds for ~500 files).
2. **Ask** — Text skips STT/TTS. Voice streams PCM over the same session WS.
3. **Tools** — The LLM may call `list_files`, `search`, `read_file`, `find_definition`. Tools only return paths that exist in the index; empty → the agent says so. The UI gets `cite` events for highlights.
4. **Answer** — 1–2 short sentences (voice-friendly). No markdown dumps. Turn timings + estimated cost are logged; path labeled `hosted` | `byok` | `local` | `fallback` | `text`.

Ingested repo code is **never executed**, built, or imported. Tools are read-only and path-jailed.

---

## Keys, Auto, and who pays

CodeCall is an **owned orchestrator** with pluggable vendors — not a managed voice wrapper. Keys never live long-term in the client bundle.

| Mode | How | Who pays |
|---|---|---|
| **Auto (demo)** | `LLM/STT/TTS_PROVIDER=auto`. Router picks whatever is configured (operator env and/or your pasted keys). | Operator env if present; otherwise your BYOK keys |
| **BYOK** | Settings → paste keys → Save. Sent as `set_credentials` into a **per-WebSocket session vault** (trimmed; wiped on disconnect). | You |
| **Signed-in wallet** | Optional Google sign-in. Secrets encrypted in SQLite (`users.sqlite`) under `WALLET_MASTER_KEY`; loaded into the session vault automatically. | You |
| **Operator-hosted** | Ops put `GROQ_API_KEY` / `DEEPGRAM_API_KEY` / `CARTESIA_API_KEY` (etc.) in server `.env`. | Operator (demo SLA path) |

**Important behaviors the UI relies on:**

- Paste a key with the wrong provider still selected → server **normalizes** the pin to `auto` so the turn still runs.
- Leading/trailing whitespace on keys is trimmed.
- **Mix-and-match** is allowed (e.g. Groq LLM + Deepgram STT + Cartesia TTS, or OpenAI for all three).
- LLM-only BYOK is enough for **text**. Voice needs an STT + TTS pair (or **Browser lite** Web Speech — labeled non-SLA).
- Session BYOK **overlays** operator env for that connection; a bad pasted key fails that session instead of silently falling back to env for that vendor.

The live demo may run with operator-hosted keys so visitors can try without signing up. For your own deploy, omit those keys and require BYOK — see [DEPLOY.md](./DEPLOY.md).

---

## Voice hot path

Default hosted path (when Deepgram + fast LLM + Cartesia are configured):

```text
Mic PCM → server WS → Deepgram live STT
       → endpointing (user turn end = t0)
       → fast LLM (tools if needed; sentence-flush)
       → Cartesia streaming TTS → first audio ASAP
```

| Concern | Behavior |
|---|---|
| Hosted latency | Measured ~**563 ms p50** / ~**694 ms p90** (utterance → first Cartesia audio on Deepgram → Groq → Cartesia). Aim under ~**800 ms p50**. BYOK/local not held to this. Probe + raw samples: [`scripts/measure-hosted-latency.mjs`](./scripts/measure-hosted-latency.mjs), [`scripts/latency-hosted-2026-12-07.json`](./scripts/latency-hosted-2026-12-07.json). |
| Slow tools | Prerecorded “Let me look…” filler by ~**700 ms** |
| Barge-in | Client energy VAD cancels playback and aborts in-flight LLM/TTS |
| Slots | Concurrent voice capped (`MAX_CONCURRENT_VOICE_SESSIONS`, default 2) |
| Budgets | Daily voice + LLM USD ledgers; on exhaustion → **degrade to text** (or cold Whisper/Piper), never fail-open on spend |
| Call length | Hard cap (`MAX_CALL_DURATION_SEC`, default 5 min) |

Text mode uses the **same** index, tools, memory, and citations — cheapest scale path, no voice slot.

---

## Providers (pluggable)

All vendors sit behind `SttProvider` / `TtsProvider` / `LlmProvider` in `apps/server/src/providers`. New vendors = new adapter + router/env — not special cases inside the turn loop.

| Kind | Options |
|---|---|
| **LLM** | Auto, Groq, OpenAI, OpenRouter, Anthropic, Gemini, Sarvam, Ollama / any OpenAI-compatible `baseURL` |
| **STT** | Auto, Deepgram, OpenAI Whisper, AssemblyAI, Sarvam Saaras, Whisper HTTP sidecar, Browser lite |
| **TTS** | Auto, Cartesia, OpenAI TTS, ElevenLabs, Sarvam Bulbul, Piper HTTP sidecar, Browser lite |

**Local pack** (not held to the 800 ms SLA): Ollama (or LM Studio) + `docker compose --profile local` Whisper/Piper. Copy `.env.local.example` → `.env`, or see [spec.md §8c](./spec.md).

`GET /health` and `GET /api/providers` expose what is configured and the active path label.

---

## Quick start (local)

```bash
cp .env.example .env
# Minimum for text: one LLM key (e.g. GROQ_API_KEY) — or leave empty and paste in Settings
# Voice: DEEPGRAM_API_KEY + CARTESIA_API_KEY (or BYOK / Browser lite)
pnpm install
pnpm --filter @codecall/shared build
pnpm dev               # API :8787 · Vite :5173
```

Then: open the Vite URL → **Settings** (Auto is fine) → paste keys if the server has none → open a session → paste `https://github.com/owner/repo` → ask in text first, then try voice.

### Scripts

| Command | What |
|---|---|
| `pnpm dev` | Server + web in parallel |
| `pnpm build` | Build shared, server, web |
| `pnpm typecheck` | Strict TypeScript across packages |

### Deploy (VPS)

Docker Compose + Caddy: one public URL for UI + `/api` `/health` `/ws`.

```bash
cp .env.example .env   # ADMIN_TOKEN, CORS_ORIGIN; optional hosted keys
docker compose up -d --build
# UI: http://<host>:8080  (CODECALL_HTTP_PORT)
```

Full runbook (TLS, Google wallet, smoke checklist): [DEPLOY.md](./DEPLOY.md).

---

## Layout

```text
apps/web/          UI, capture, barge-in, playback, Settings / wallet
apps/server/       API, WS session vault, router, budgets, ingest, tools
packages/shared/   Zod schemas (client ↔ server session events)
services/whisper/  cold STT sidecar (compose profile `local`)
services/piper/    cold TTS sidecar (compose profile `local`)
docs/              README assets
spec.md            product + system source of truth
```

---

## Non-goals (v1)

- Managed platforms as the product core (Realtime / Vapi / Bland wrappers)
- Private repos, auth accounts as a multi-tenant SaaS, or running user code
- Holding self-hosted Whisper/Piper or Browser lite to the hosted ~800 ms SLA
- Unlimited concurrent hosted voice on a small VPS

Product / system detail, latency table, and success criteria: **[spec.md](./spec.md)**.

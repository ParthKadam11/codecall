# CodeCall

<!-- Screenshot: drop the hero image at docs/hero.png (shown below the title). -->
![CodeCall](docs/demo-1.png)

Talk or text with any **public GitHub repo**. Paste a URL, index the tarball `@` SHA, ask by voice or text, and get short answers with real file cites.

**Bring your own keys.** CodeCall does not host model spend. Keys stay in your browser tab draft and on the server only for the open WebSocket session.

Live demo: [https://codecall.parthkadam.tech](https://codecall.parthkadam.tech)

## What you get

- Voice or text on the same RAG / tools path
- Index via GitHub tarball `@` SHA (no reckless full clones)
- Grounded cites only — real paths and lines
- BYOK LLM + voice providers (Deepgram / Cartesia / OpenAI / Sarvam / …)
- Local sidecars optional (Ollama, Whisper, Piper)
- Light theme by default; dark toggle in the app chrome

## Quick start (dev)

```bash
cp .env.example .env   # optional ADMIN_TOKEN / ops knobs; keys can stay in Settings
pnpm install
pnpm --filter @codecall/shared build
pnpm dev               # API :8787, Vite :5173
```

Open http://127.0.0.1:5173 → **Settings** → paste provider keys → **Open session**.

## Deploy on a VPS

Requires **Docker + Git**. Full BYOK runbook: [DEPLOY.md](./DEPLOY.md).

```bash
git clone https://github.com/ParthKadam11/codecall.git && cd codecall
cp .env.example .env
# Set ADMIN_TOKEN (+ optional CORS_ORIGIN). No provider keys required for BYOK.
docker compose up -d --build
# Open https://codecall.parthkadam.tech → Settings → your keys → Start
```

**Minimum VPS:** 2 GB RAM · 1–2 vCPU · 20 GB SSD (Ubuntu 22.04).

## How it is hosted

One public URL serves both parts:

| Piece | Role |
|---|---|
| **Web** (`codecall-caddy`) | Static UI |
| **Server** (`codecall-server`) | API, WebSocket session, ingest, providers, budgets |
| **Caddy** | Front door — UI + `/api` `/health` `/ws` proxy |

## Scripts

| Command | What |
|---|---|
| `pnpm dev` | Server + web in parallel |
| `pnpm build` | Build shared, server, web |
| `pnpm typecheck` | Strict TS across packages |

## Layout

```text
apps/web/          UI, capture, barge-in, playback
apps/server/       API, WS, providers, budgets, cache, tools
packages/shared/   Zod schemas + shared types
services/whisper/  cold STT sidecar (compose profile local)
services/piper/    cold TTS sidecar (compose profile local)
docs/              README assets (hero screenshot)
```

Product / system source of truth: [spec.md](./spec.md).

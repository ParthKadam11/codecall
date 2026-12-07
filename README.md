# CodeCall

Talk or text with a public GitHub repo. Paste a URL, index the tarball, ask questions with grounded file cites. **Bring your own provider keys** — CodeCall does not host model spend. Default voice adapters: Deepgram → fast LLM → Cartesia when you supply those keys; mix-and-match BYOK and local sidecars are pluggable.

## Quick start (dev)

```bash
cp .env.example .env   # optional ADMIN_TOKEN / ops knobs; keys can stay in Settings
pnpm install
pnpm --filter @codecall/shared build
pnpm dev               # API :8787, Vite :5173
```

Open http://127.0.0.1:5173 → **Settings** to add your provider keys → Start a session. Keys stay in the tab draft and on the server only for the open WebSocket.

## Deploy on a VPS

Requires **Docker + Git**. Full BYOK platform runbook: [DEPLOY.md](./DEPLOY.md).

```bash
git clone https://github.com/<your-org>/codecall.git && cd codecall
cp .env.example .env
# Edit .env — set ADMIN_TOKEN (+ optional CORS_ORIGIN). No provider keys required.
docker compose up -d --build
# Open http://<vps-ip>:8080 → Settings → bring your own keys → Start
```

**Minimum VPS:** 2 GB RAM · 1–2 vCPU · 20 GB SSD (Ubuntu 22.04).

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
```

Product/system source of truth: [spec.md](./spec.md).

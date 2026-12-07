# CodeCall

Talk or text with a public GitHub repo. Paste a URL, index the tarball, ask questions with grounded file cites. Default voice path: **Deepgram → fast LLM → Cartesia**; BYOK and local sidecars are pluggable.

## Quick start (dev)

```bash
cp .env.example .env   # add GROQ_API_KEY (and voice keys for hosted path)
pnpm install
pnpm --filter @codecall/shared build
pnpm dev               # API :8787, Vite :5173
```

Open http://127.0.0.1:5173 → Settings to add provider keys (stored server-side).

## Deploy on a VPS

Requires **Docker + Git** on the server. Full step-by-step: [DEPLOY.md](./DEPLOY.md).

```bash
git clone https://github.com/<your-org>/codecall.git && cd codecall
cp .env.example .env
# Edit .env — set ADMIN_TOKEN, GROQ_API_KEY, DEEPGRAM_API_KEY, CARTESIA_API_KEY
docker compose up -d --build
# Open http://<vps-ip>:8080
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

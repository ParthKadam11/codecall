# CodeCall

Talk or text with a public GitHub repo. Paste a URL, index the tarball, ask questions with grounded file cites. Default voice path: **Deepgram → fast LLM → Cartesia**; BYOK and local sidecars are pluggable.

## Quick start (dev)

```bash
cp .env.example .env   # add GROQ_API_KEY (and voice keys for hosted path)
pnpm install
pnpm --filter @codecall/shared build
pnpm dev               # API :8787, Vite :5173
```

Open http://127.0.0.1:5173 — Settings for provider keys (stored server-side under `DATA_DIR`).

## Deploy (Compose + Caddy)

Aimed at a **2 GB / 1–2 vCPU / ~20 GB** VPS for the hosted voice path (pruned server image, memory/CPU caps). Whisper/Piper/Ollama need more RAM.

```bash
cp .env.example .env
# Set ADMIN_TOKEN (required to save settings in production)
# Fill GROQ / Deepgram / Cartesia (or BYOK / local alternatives)
docker compose up -d --build
```

UI + API: http://\<host\>:8080 (override with `CODECALL_HTTP_PORT`).

Full notes: [DEPLOY.md](./DEPLOY.md). Product/system source of truth: [spec.md](./spec.md).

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

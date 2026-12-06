# Deploy CodeCall

Single-VPS layout: **Caddy** serves the SPA and reverse-proxies `/api`, `/health`, `/ws` to the Node server. Repo index cache lives on the `codecall-data` volume.

## Sizing (hosted path)

| Resource | Recommended | Notes |
|---|---|---|
| RAM | **2 GB** | Compose caps server at 768 MB (+ Caddy ~64 MB); Node heap `--max-old-space-size=512` |
| CPU | **1–2 vCPU** | Server limited to 1.0 CPU; index spikes briefly |
| Disk | **20 GB** SSD | OS + images + `REPO_CACHE_MAX_GB` (default **4**) |

Whisper / Piper / Ollama (`--profile local`) need a larger box — keep them off the default 1–2 GB host.

## 1. Configure

```bash
cp .env.example .env
```

Minimum for production:

| Variable | Why |
|---|---|
| `ADMIN_TOKEN` | Required for `PUT /api/settings` when `NODE_ENV=production`. Enter the same value in Settings → Admin unlock (stored in tab `sessionStorage` only). |
| `GROQ_API_KEY` (or other LLM keys) | Text + voice reasoning |
| `DEEPGRAM_API_KEY` + `CARTESIA_API_KEY` | Hosted voice hot path (or configure BYOK / Whisper+Piper) |
| `GITHUB_TOKEN` | Optional; higher GitHub rate limits for tarball ingest |

Optional:

| Variable | Default | Notes |
|---|---|---|
| `CODECALL_HTTP_PORT` | `8080` | Host port mapped to Caddy |
| `CORS_ORIGIN` | open (`*`-like) | Comma-separated origins, or `*` |
| `VOICE_DAILY_BUDGET_USD` / `LLM_DAILY_BUDGET_USD` | `5` / `5` | Soft-hard spend caps |
| `MAX_CONCURRENT_VOICE_SESSIONS` | `2` | Voice slot limit |
| `REPO_CACHE_MAX_GB` | `4` | Tarball/FTS disk LRU; raise on bigger disks |

Secrets stay on the server (env + `DATA_DIR/settings.json`). Never put long-lived keys in the client.

Compose also rotates container logs (`max-size` / `max-file`) so disk does not fill from stdout.

## 2. Build & run

```bash
docker compose up -d --build
docker compose ps
curl -sS http://127.0.0.1:8080/health | jq '{ok,ready,version,providers:.providers.path}'
```

Expect `ok: true`, `ready: true`. Open http://127.0.0.1:8080.

### Local / cold voice sidecars

```bash
docker compose --profile local up -d whisper piper
# Point STT/TTS at http://whisper:8000 and http://piper:5000 from the server container
# Ollama on the host: LLM_PROVIDER=ollama + LLM_BASE_URL=http://host.docker.internal:11434/v1
```

See `spec.md` §8c and `.env.local.example`.

## 3. Settings after deploy

1. Open Settings in the UI.
2. When `writeProtected` is true, paste `ADMIN_TOKEN` into **Admin unlock**.
3. Save providers / keys — server writes `DATA_DIR/settings.json` (volume-backed).

Without `ADMIN_TOKEN` in production, settings writes return **401** until the env is set and the stack is recreated.

## 4. Smoke checklist

- [ ] `GET /health` → `ok`, `ready`, `version`
- [ ] Paste a public GitHub URL → index succeeds (or cache hit)
- [ ] Text chat returns a grounded answer with cites
- [ ] (Optional) Voice turn with configured STT/TTS
- [ ] Settings save with Bearer admin token; unauthorized without it
- [ ] `docker compose` healthchecks green for `server` and `caddy`

## 5. Ops notes

- Data volume: `codecall-data` → `/data` (tarball trees, FTS, symbols, settings vault).
- Server image is a **pruned** `pnpm deploy` tree (server + shared prod deps only — no web toolchain).
- Logs: `docker compose logs -f server` (rotated; see compose `logging`).
- Rebuild after code changes: `docker compose up -d --build`
- WebSockets: Caddy proxies `/ws/*` with Host / X-Forwarded-* headers (see `Caddyfile`).
- Static `/assets/*` is long-cached; `index.html` is `no-cache` so deploys pick up new hashes.
- Rate limits apply to index and settings writes by client IP (`X-Forwarded-For` when present).

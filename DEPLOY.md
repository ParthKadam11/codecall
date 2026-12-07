# Deploying CodeCall on a VPS

## Minimum VPS specs (hosted voice path)

| Resource | Minimum | Recommended |
|---|---|---|
| RAM | 1 GB | **2 GB** |
| CPU | 1 vCPU | **2 vCPU** |
| Disk | 15 GB SSD | **20 GB SSD** |
| OS | Ubuntu 22.04 / Debian 12 | Ubuntu 22.04 LTS |

The server container is capped at **768 MB RAM / 1 CPU**; Caddy at **64 MB**. Total steady-state ~900 MB, leaving headroom for the OS, Docker daemon, and index spikes.

Whisper / Piper / Ollama (local sidecars) need **4–8 GB RAM extra** — keep them off a 1–2 GB box.

---

## 1. Provision the VPS

Install Docker + Git on a fresh Ubuntu 22.04:

```bash
# Update & install dependencies
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y git curl

# Install Docker (official script)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # allow running docker without sudo
newgrp docker                   # apply group without logout

# Docker Compose v2 is bundled — verify
docker compose version
```

---

## 2. Clone the repo

```bash
git clone https://github.com/<your-org>/codecall.git
cd codecall
```

---

## 3. Configure environment

```bash
cp .env.example .env
nano .env   # or: vim .env
```

**Required for production:**

| Variable | Where to get it |
|---|---|
| `ADMIN_TOKEN` | Pick any strong random string — required to save Settings in the UI |
| `GROQ_API_KEY` | console.groq.com |
| `DEEPGRAM_API_KEY` | console.deepgram.com |
| `CARTESIA_API_KEY` | play.cartesia.ai |
| `GITHUB_TOKEN` | github.com/settings/tokens (optional; avoids tarball rate limits) |

**Useful optional overrides:**

```bash
CODECALL_HTTP_PORT=80          # expose on port 80 instead of 8080 (needs root or CAP_NET_BIND)
CORS_ORIGIN=https://yourdomain.com   # lock down CORS in production
VOICE_DAILY_BUDGET_USD=5       # hard daily cap on voice spend
LLM_DAILY_BUDGET_USD=5         # hard daily cap on LLM spend
REPO_CACHE_MAX_GB=4            # tarball/FTS disk LRU (default 4; raise on bigger disks)
```

A minimal `.env` for text-only (no voice):

```bash
ADMIN_TOKEN=change-me-to-something-strong
GROQ_API_KEY=gsk_...
```

---

## 4. Build and start

```bash
docker compose up -d --build
```

This builds two images:
- **server** — pruned Node.js API (FastAPI + WS, ~16 MB deps)
- **web** — Caddy serving the static SPA

First build takes 2–4 minutes (downloads deps and compiles TypeScript). Subsequent builds are cached.

---

## 5. Verify it's running

```bash
# Check containers
docker compose ps

# Health check
curl -sS http://127.0.0.1:8080/health | python3 -m json.tool
# expect: "ok": true, "ready": true

# Tail logs
docker compose logs -f server
```

Open `http://<your-vps-ip>:8080` in a browser.

---

## 6. Expose on port 80 / put behind a domain (optional)

**Option A — simple port 80 via Compose:**

```bash
# .env
CODECALL_HTTP_PORT=80
```

Then `docker compose up -d --build`.

**Option B — Nginx/Caddy on the host as a reverse proxy (recommended for a real domain + TLS):**

```nginx
# /etc/nginx/sites-available/codecall
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Then use Certbot for TLS:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

Set `CORS_ORIGIN=https://yourdomain.com` in `.env` and `docker compose restart server`.

---

## 7. Settings in the UI

1. Open the app → click the **Settings** gear.
2. Because `NODE_ENV=production` and `ADMIN_TOKEN` is set, you'll see an **Admin unlock** field.
3. Enter the same value as `ADMIN_TOKEN` in your `.env`.
4. Update LLM/voice provider keys through the UI — they're saved to the data volume (`/data/settings.json`) and never sent to the client.

---

## 8. Ops day-to-day

```bash
# Pull latest code and redeploy
git pull
docker compose up -d --build

# Stop everything
docker compose down

# View live logs
docker compose logs -f

# Restart just the server (e.g. after editing .env)
docker compose restart server

# Check disk usage of the data volume
docker system df -v | grep codecall-data
```

Data survives `docker compose down` — it lives in the named volume `codecall-data` → `/data` (tarballs, FTS, symbols, settings vault).

To reset the index cache (not settings):

```bash
# Remove only cached repos, keep settings.json
docker compose exec server sh -c "rm -rf /data/repos"
docker compose restart server
```

Log files are auto-rotated (server: 10 MB × 3; Caddy: 5 MB × 2).

---

## 9. Smoke checklist

- [ ] `curl http://127.0.0.1:8080/health` returns `{"ok":true,...}`
- [ ] Paste a public GitHub URL in the UI → index completes
- [ ] Text chat returns a grounded answer with file citations
- [ ] (Voice) Start a session → voice works end-to-end if keys are set
- [ ] Settings save with Admin unlock; a wrong token returns 401
- [ ] `docker compose ps` shows both services **healthy**

---

## 10. Troubleshooting

| Symptom | Fix |
|---|---|
| `docker compose ps` shows `unhealthy` | `docker compose logs server` — usually a missing API key or port conflict |
| Settings save returns 401 | Enter the correct `ADMIN_TOKEN` in Admin unlock (must match `.env`) |
| Voice turns fail silently | Check `DEEPGRAM_API_KEY` / `CARTESIA_API_KEY` are set and valid |
| Index errors on large repos | Lower `REPO_CACHE_MAX_GB` or free disk space |
| Out of memory / OOM kill | Upgrade VPS RAM or reduce `MAX_CONCURRENT_VOICE_SESSIONS=1` |
| Port 8080 blocked by firewall | `sudo ufw allow 8080/tcp` (or whichever port you chose) |

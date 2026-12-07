# Deploying CodeCall on a VPS (BYOK platform)

CodeCall is a **bring-your-own-keys** platform. Deploy the UI + API with **ops env only** — visitors open Settings, paste their LLM/voice keys, and talk to a public repo. Keys bind to each WebSocket session and are wiped on disconnect (not written into a shared `settings.json` vault).

## Minimum VPS specs

| Resource | Minimum | Recommended |
|---|---|---|
| RAM | 1 GB | **2 GB** |
| CPU | 1 vCPU | **2 vCPU** |
| Disk | 15 GB SSD | **20 GB SSD** |
| OS | Ubuntu 22.04 / Debian 12 | Ubuntu 22.04 LTS |

The server container is capped at **768 MB RAM / 1 CPU**; Caddy at **64 MB**. Whisper / Piper / Ollama sidecars need **4–8 GB RAM extra** — keep them off a 1–2 GB box.

---

## 1. Provision the VPS

```bash
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y git curl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
docker compose version
```

---

## 2. Clone the repo

```bash
git clone https://github.com/ParthKadam11/codecall.git
cd codecall
```

---

## 3. Configure environment (ops only)

```bash
cp .env.example .env
nano .env
```

**Google sign-in + key wallet (recommended for demos):**

```bash
# Web client ID from Google Cloud Console → APIs & Services → Credentials
# Authorized JavaScript origins must include https://codecall.parthkadam.tech
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
SESSION_SECRET=  # openssl rand -hex 32
WALLET_MASTER_KEY=  # openssl rand -hex 32 (do not rotate lightly)
CORS_ORIGIN=https://codecall.parthkadam.tech
```

Keys are stored encrypted in SQLite (`DATA_DIR/users.sqlite`), not as browser plaintext. After sign-in, Settings → Save writes the wallet; voice sessions load it automatically.

**Required for a BYOK platform deploy:**

| Variable | Purpose |
|---|---|
| `ADMIN_TOKEN` | Strong random string — gates optional operator `PUT /api/settings` (budgets / shared GitHub token). **Not** used for end-user BYOK. |

**Useful optional ops knobs:**

```bash
CORS_ORIGIN=https://codecall.parthkadam.tech
GITHUB_TOKEN=                 # optional; shared rate-limit headroom for tarball ingest
VOICE_DAILY_BUDGET_USD=5
LLM_DAILY_BUDGET_USD=5
MAX_CONCURRENT_VOICE_SESSIONS=2
REPO_CACHE_MAX_GB=4
CODECALL_HTTP_PORT=8080
```

A minimal `.env`:

```bash
ADMIN_TOKEN=change-me-to-something-strong
CORS_ORIGIN=https://codecall.parthkadam.tech
```

Do **not** put Groq / Deepgram / Cartesia keys in `.env` unless you intentionally want an operator-paid hosted path for everyone. Visitors bring their own keys in the UI.

---

## 4. Build and start

```bash
docker compose up -d --build
```

First build takes 2–4 minutes.

---

## 5. Verify

```bash
docker compose ps
curl -sS http://127.0.0.1:8080/health | python3 -m json.tool
docker compose logs -f server
```

Open `https://codecall.parthkadam.tech` (or `http://127.0.0.1:8080` on the host) → **Settings** → paste an LLM key → Start a session → index a public repo → ask in text.

---

## 6. Domain + TLS (optional)

**Option A — port 80 via Compose:** set `CODECALL_HTTP_PORT=80` in `.env`, then `docker compose up -d --build`.

**Option B — host Nginx + Certbot (recommended):**

```nginx
# /etc/nginx/sites-available/codecall
server {
    listen 80;
    server_name codecall.parthkadam.tech;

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

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d codecall.parthkadam.tech
```

Set `CORS_ORIGIN=https://codecall.parthkadam.tech` and `docker compose restart server`.

---

## 7. What users do

1. Open the app → **Settings**.
2. Pick LLM (+ STT/TTS for voice) and paste **their** API keys.
3. Save — keys stay in the browser tab draft, then push to the server only for the open WebSocket session.
4. Start a session, link a public GitHub repo, ask in text or voice.

Browser lite (Web Speech) remains a no-key demo path and is not held to the hosted SLA.

---

## 8. Ops day-to-day

```bash
git pull
docker compose up -d --build

docker compose down
docker compose logs -f
docker compose restart server
```

Data volume `codecall-data` → `/data` holds tarball/FTS cache (and optional operator settings overlay). **Visitor BYOK secrets are not stored there.**

```bash
docker compose exec server sh -c "rm -rf /data/repos"
docker compose restart server
```

---

## 9. Smoke checklist

- [ ] Deploy with only `ADMIN_TOKEN` (+ optional `CORS_ORIGIN`) — no provider keys in `.env`
- [ ] `/health` returns `ok: true`
- [ ] Settings save without Admin unlock; keys apply after session connect
- [ ] Two browsers can use different LLM keys without cross-talk
- [ ] Disconnect clears that session’s keys (reconnect without re-saving → stub / prompt again if tab secrets were cleared)
- [ ] Text chat cites real files; voice works when the user adds voice keys
- [ ] `docker compose ps` shows both services **healthy**

---

## 10. Troubleshooting

| Symptom | Fix |
|---|---|
| “Add your LLM API key in Settings” | User has not saved keys yet, or reconnected after a full reload (secrets are tab-memory) |
| Voice fails, text works | User needs STT + TTS keys (or Browser lite) |
| Settings used to need Admin unlock | End-user BYOK no longer uses `ADMIN_TOKEN`; that token is for operator `PUT /api/settings` only |
| OOM / unhealthy | Raise VPS RAM or lower `MAX_CONCURRENT_VOICE_SESSIONS` |
| Port blocked | `sudo ufw allow 8080/tcp` |

---

## Optional: operator-hosted keys

If **you** want to pay for everyone’s usage, set `GROQ_API_KEY` / `DEEPGRAM_API_KEY` / `CARTESIA_API_KEY` (or other vendors) in `.env` or via authenticated operator settings. Session BYOK still overlays per visitor when they supply their own keys.

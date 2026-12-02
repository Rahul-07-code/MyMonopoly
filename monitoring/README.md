# MyMonopoly Prometheus Monitoring Guide

This directory contains Prometheus integration templates and PromQL documentation for monitoring **MyMonopoly** running on Render from a local Prometheus instance.

## Architecture Overview

- **Backend Endpoint:** `GET /metrics` on the existing Express server ([`server/index.ts`](../server/index.ts)), powered by [`server/metrics.ts`](../server/metrics.ts) (`prom-client`).
- **Cardinality Safety:** All custom metrics only use strictly bounded labels (`map_id`, `status`, `reason`, `source`, `result`, `method`, `route`). Player names, player IDs, room codes, session tokens, IP addresses, roll numbers, and trade contents are **never** placed in labels or metrics output.
- **Session vs. Socket Accuracy:** `mymonopoly_active_players` tracks connected unique human `RoomMember` sessions inside `RoomManager`, not raw WebSocket sockets (`mymonopoly_ws_connections_active`). Reconnecting via `reconnectToken` restores the existing member without incrementing `mymonopoly_player_sessions_created_total` or double-counting active players.
- **Render Hosting & Persistence Notes:**
  - All rooms currently live in single-process memory (`RoomManager`). Metrics represent that single backend instance; scaling horizontally across multiple Render instances would require external shared state (e.g., Redis) for global counts.
  - Because `prom-client` counters reset whenever Render restarts or spins down a sleeping Free-tier service, use `rate(...)` in PromQL for time-windowed rates.
  - **Laptop Scraper Limitation:** Local Prometheus scrapes the public Render HTTPS endpoint only while your laptop and `prometheus.exe` are running and the Render service is reachable (not an always-on cloud alerting server when the laptop is off).

---

## Security & Environment Variables

### Render Environment Variable

Set `METRICS_TOKEN` on your Render Web Service (**Dashboard -> Service -> Environment -> Add Environment Variable**):

- Key: `METRICS_TOKEN`
- Value: Generate a strong random secret (for example in PowerShell):
  ```powershell
  [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
  ```
- **Fail-Closed Behavior in Production:** When `NODE_ENV=production` and `METRICS_TOKEN` is missing, `/metrics` returns `503 Service Unavailable` instead of exposing metrics publicly. When `METRICS_TOKEN` is set, callers must send `Authorization: Bearer <token>` (verified with `crypto.timingSafeEqual`); invalid or missing headers return `401 Unauthorized`.

> Never commit your real `METRICS_TOKEN` or `prometheus-token.txt` to Git. `monitoring/prometheus-token.txt` and `monitoring/*-token.txt` are gitignored in `.gitignore`.

---

## Local Prometheus Setup (Windows)

On Windows (e.g., Prometheus 3.x installed in `C:\monitoring\prometheus\`), preserve any existing scrape jobs already defined in `C:\monitoring\prometheus\prometheus.yml` (such as `prometheus` or `nodejs-backend`).

### 1. Create the Local Token File

Create `C:\monitoring\prometheus\mymonopoly-token.txt` containing **only** your `METRICS_TOKEN` value (single line, no `Bearer ` prefix):

```powershell
Set-Content -Path "C:\monitoring\prometheus\mymonopoly-token.txt" -Value "PASTE_YOUR_METRICS_TOKEN_HERE" -NoNewline
```

*(If running Prometheus directly against the repository template in `monitoring/prometheus.yml`, create `monitoring/prometheus-token.txt` from [`monitoring/prometheus-token.example.txt`](./prometheus-token.example.txt).)*

### 2. Merge the Scrape Job into `C:\monitoring\prometheus\prometheus.yml`

Open `C:\monitoring\prometheus\prometheus.yml` and append the `mymonopoly-production` job under `scrape_configs:` (keeping all existing jobs intact), replacing `YOUR-RENDER-BACKEND.onrender.com` with your verified Render hostname:

```yaml
  - job_name: "mymonopoly-production"
    metrics_path: "/metrics"
    scheme: "https"
    scrape_interval: 15s
    scrape_timeout: 10s

    static_configs:
      - targets:
          - "YOUR-RENDER-BACKEND.onrender.com"

    authorization:
      type: "Bearer"
      credentials_file: "C:/monitoring/prometheus/mymonopoly-token.txt"
```

### 3. Validate Configuration & Restart Prometheus

```powershell
# 1. Verify syntax and token file path before restarting
C:\monitoring\prometheus\promtool.exe check config C:\monitoring\prometheus\prometheus.yml

# 2. Stop any existing prometheus process if running
Get-Process prometheus -ErrorAction SilentlyContinue | Stop-Process

# 3. Start Prometheus with your merged config
C:\monitoring\prometheus\prometheus.exe --config.file=C:\monitoring\prometheus\prometheus.yml --storage.tsdb.path=C:\monitoring\prometheus\data
```

### 4. Verify Target Health & Run Queries

1. Open Prometheus UI: `http://localhost:9090`
2. Navigate to **Status -> Target health** (`http://localhost:9090/targets`).
3. Confirm the `mymonopoly-production` endpoint state is **UP** (`200 OK`). *(Note: On Render Free tier, the first scrape after 15+ minutes of inactivity may take up to ~50s while the instance wakes up, or time out once until warm.)*
4. Go to **Graph** (`http://localhost:9090/graph`) and test queries from [`PROMQL_QUERIES.md`](./PROMQL_QUERIES.md), such as:
   - `mymonopoly_active_players`
   - `mymonopoly_active_rooms`
   - `sort_desc(sum by (map_id) (mymonopoly_games_started_total))`

---

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `401 Unauthorized` on scrape | Token mismatch or whitespace/newline in token file | Re-create token file with `-NoNewline` matching Render `METRICS_TOKEN` exactly. |
| `503 Service Unavailable` | `METRICS_TOKEN` missing on Render (`NODE_ENV=production`) | Add `METRICS_TOKEN` in Render Environment settings and redeploy. |
| `404 Not Found` | Wrong Render hostname or outdated deployment | Verify exact `.onrender.com` URL in Render dashboard and redeploy latest `main`. |
| `context deadline exceeded` | Render Free-tier cold start or temporary sleep | Wait ~30-60s for Render to wake or increase `scrape_timeout` to `30s`. |
| `promtool check config` fails on `credentials_file` | Wrong path separator or missing file | Ensure `mymonopoly-token.txt` exists and use forward slashes (`C:/...`). |

# MyMonopoly – Render Deployment Guide

> **Practical, step-by-step guide for deploying MyMonopoly on [Render](https://render.com).**

---

## A. Prerequisites

| Requirement | Notes |
|---|---|
| **GitHub account** | The repository must be on GitHub |
| **Render account** | Free tier works; sign up at render.com |
| **Node.js 20+** | Only needed for local development |
| **npm** | Bundled with Node.js |
| **No database required** | All game state is in-memory on the server |

No external database, no paid add-ons, no Dockerfile needed.

---

## B. GitHub Setup

1. Push this project to `https://github.com/Rahul-07-code/MyMonopoly` (see §Redeployment below).
2. Log into Render → **New → Blueprint** (if you use `render.yaml`) OR **New → Web Service** (manual).
3. Connect your GitHub account to Render when prompted.
4. Select the **`main`** branch.
5. After the first deploy, every push to `main` triggers an automatic redeploy.

---

## C. Backend Deployment (Web Service)

The project is a **unified full-stack service**: the Express/WebSocket server builds the Vite frontend at deploy time and serves it as static files.  You only need **one Render Web Service**.

### Step-by-step (manual via Render dashboard)

1. Click **New → Web Service** in the Render dashboard.
2. Connect GitHub → select **`Rahul-07-code/MyMonopoly`**.
3. Fill in the fields:

| Field | Value |
|---|---|
| **Name** | `mymonopoly` |
| **Region** | Singapore (or closest to your users) |
| **Branch** | `main` |
| **Root Directory** | *(leave blank – project root)* |
| **Runtime** | `Node` |
| **Build Command** | `npm install && npm run build` |
| **Start Command** | `npm start` |
| **Plan** | Free (upgrades to Starter for no auto-sleep) |

4. Under **Environment Variables** add:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | *(leave blank, or set to your Render URL after first deploy)* |

> **Do NOT set `PORT`** – Render injects it automatically.

5. Click **Create Web Service**.

### Health check

Render will automatically ping `/api/health` (configured in `render.yaml`).  
You can also open it yourself: `https://mymonopoly.onrender.com/api/health`  
Expected response:
```json
{ "ok": true, "port": 10000, "lanIps": [], "roomsCount": 0 }
```

### Alternative: Blueprint deploy (one click)

If you use the `render.yaml` in this repo:
1. Render dashboard → **New → Blueprint**.
2. Connect the GitHub repo.
3. Render reads `render.yaml` and creates the service automatically.

---

## D. Frontend Deployment

**No separate frontend service is needed.**  
The Express server in production mode (`npm start` = `tsx server/index.ts --serve`) serves the pre-built `dist/` folder as static files and handles SPA routing (all non-API, non-WS paths return `index.html`).

The frontend automatically connects to the same origin, so:
- API calls go to `/api/…` (same host, no CORS needed).
- WebSocket connects to `wss://<your-render-domain>/ws` automatically via the `resolveWsUrl()` logic in `src/network/wsClient.ts`.

You don't need to set any frontend API URL environment variable.

### How the frontend resolves backend URLs

In `src/network/wsClient.ts`:
```
// In production the frontend is served from the same origin as the backend.
// window.location.host is the Render domain, so wss://mymonopoly.onrender.com/ws
// is used automatically – no hardcoded URL is needed.
```

---

## E. Database Setup

**MyMonopoly has no database.**  
All game rooms and player state live in server memory.

### Implication for Render Free tier

Render Free Web Services **spin down after 15 minutes of inactivity**.  When the service wakes up, all in-memory rooms are lost.

**Mitigation options:**

| Option | Trade-off |
|---|---|
| Upgrade to **Starter plan** ($7/mo) | Service stays alive; rooms persist as long as the process runs |
| Add a Redis add-on + persist rooms | Additional cost; not currently implemented |
| Tell players to stay connected | Free; works for short gaming sessions |

For casual play the Free tier is fine as long as players don't leave the game idle for >15 minutes.

---

## F. Final Testing Checklist

After deploying, verify each item:

1. **Website opens** → `https://mymonopoly.onrender.com`
2. **Backend reachable** → `https://mymonopoly.onrender.com/api/health` returns `{ "ok": true }`
3. **Create room** → Click **Create Room**, choose any map, fill name → **Create Room & Open Lobby** → room code appears.
4. **Join room** → Open the same URL in a second browser/tab, click **Join Room**, enter the room code → both players see each other in the lobby.
5. **Game starts** → Host clicks **Start Game** → both browsers show the 2D board with correct map.
6. **Synchronized updates** → Roll dice, buy property → both players see identical board state instantly.
7. **Out-of-turn trading** → Non-active player clicks **Trade** → creates offer → active player sees it and can accept/decline without ending their turn.
8. **Maps & images** → Switch between all 5 maps; verify property thumbnails, board backgrounds, and campus photos load.
9. **KMITIANS-ONLY** → Select the KMITians-Only map → no roll-number prompt → game starts on KMIT campus board.
10. **Reconnect** → Disconnect from Wi-Fi for < 10 s → reconnect → game resumes (reconnect token is used).

---

## G. Common Deployment Errors

### CORS errors (browser console: "blocked by CORS policy")
- Cause: `FRONTEND_URL` is set incorrectly on Render.
- Fix: Either leave `FRONTEND_URL` blank (allows all origins) or set it exactly to `https://mymonopoly.onrender.com` (no trailing slash).

### Backend unavailable / 502 Bad Gateway
- Cause: Build or startup failed.
- Fix: Check **Logs** in the Render dashboard. Common causes:
  - `npm install` failed → check Node version.
  - `npm run build` failed → run `npm run lint` locally first.
  - Port conflict → do NOT set `PORT` in Render env vars.

### WebSocket connection failures (`ws://` on HTTPS page)
- Cause: The browser blocks `ws://` on an HTTPS page.
- Fix: Nothing to do – `src/network/wsClient.ts` automatically uses `wss://` when `window.location.protocol === 'https:'`.

### Wrong API URL / 404 on API calls
- Cause: Frontend is pointing to `localhost:3001` instead of the Render URL.
- Fix: This should not happen with the current architecture (same-origin serving). If you deploy frontend separately, set `VITE_SERVER_URL=https://mymonopoly.onrender.com` as a Render build env var and redeploy.

### Missing environment variables
- Render logs show: `Cannot read properties of undefined`
- Fix: Go to **Render Dashboard → Service → Environment** and add missing variables. Then click **Manual Deploy**.

### Build failure: `tsc --noEmit` errors
- Fix: Run `npm run lint` locally, fix all TypeScript errors, push again.

### Incorrect root directory
- Cause: Root directory was set to `server/` or `src/` in Render.
- Fix: Leave **Root Directory** blank (project root).

### Cold start / service sleeping
- Symptom: First request takes 30–60 s.
- Cause: Render Free tier sleeps after 15 min inactivity.
- Fix: Upgrade to **Starter plan**, or warn players to wait for the initial load.

### Rooms lost after redeploy
- Cause: In-memory state; redeployment restarts the Node process.
- Fix: Expected behavior. Players need to create a new room after a redeploy.

---

## H. Redeployment

Every push to `main` triggers an automatic Render redeploy.

```bash
# Make your changes, then:
git add -A
git commit -m "Describe your change"
git push origin main
```

Render will:
1. Pull the latest code.
2. Run `npm install && npm run build`.
3. Restart the service with `npm start`.
4. Zero-downtime swap (old process continues until new one is healthy).

To redeploy without code changes (e.g., to rotate an env var), click **Manual Deploy → Deploy latest commit** in the Render dashboard.

---

## Architecture Summary

```
┌─────────────────────────────────────────────────────┐
│          Render Web Service (single instance)        │
│                                                      │
│  npm start  →  tsx server/index.ts --serve           │
│                                                      │
│  Express HTTP                                        │
│  ├── GET  /api/health        ← health check          │
│  ├── GET  /api/rooms/:code   ← room lookup           │
│  ├── GET  *                  ← serves dist/index.html │
│  └── static dist/            ← Vite build output     │
│                                                      │
│  WebSocket  ws(s)://…/ws                             │
│  └── RoomManager             ← in-memory game state  │
└─────────────────────────────────────────────────────┘
```

> **Single-instance requirement:** Because game rooms live in Node.js memory, Render must be configured to run **1 instance only** (the default). Do not enable horizontal scaling/replicas without first adding a shared state store (e.g., Redis).

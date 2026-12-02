# MyMonopoly

> A self-contained, online-multiplayer Monopoly-style property-trading board game built with **React 19 + TypeScript + Vite** (frontend) and **Express + WebSockets** (backend). No database required.

---

## 🎮 Overview

MyMonopoly is a full-featured, real-time multiplayer property-trading game playable over a local Wi-Fi network or the internet. Up to 8 players can join a room using a 6-character room code, trade properties at any time (even when it's not their turn), and compete across five unique themed maps.

---

## ✨ Features

| Feature | Detail |
|---|---|
| **Online multiplayer** | Room codes + WebSocket sync, up to 8 players |
| **LAN / Wi-Fi play** | Zero-config local play with shareable LAN URL |
| **5 playable maps** | Metros · India · Neo-Tokyo · Island Resort · KMITians-Only |
| **AI opponents** | Easy / Medium / Hard bots fill empty seats |
| **Anytime trading** | Propose, counter, accept or reject trades at any time, independent of whose turn it is |
| **Live auctions** | Properties go to auction when declined |
| **2D board** | Classic 40-space board with per-map tile art and colour groups |
| **Map-specific mechanics** | Startup Boom, Monsoon Tax, Bullet Train, Neo-Tokyo Freeze/Siphon, Island Resort Crowd Multiplier, KMIT Chaos Engine |
| **In-game chat** | Minimal per-session chat below the standings panel |
| **Leave-game flow** | Player can forfeit mid-match; assets are released and turn advances |
| **Reconnect** | WebSocket reconnect token keeps you in the game after a brief disconnect |

---

## 🗺 Available Maps

| # | Map | Theme | Special Mechanic |
|---|---|---|---|
| 1 | **Metros** | Global city properties | Currency Swing, City Upgrade |
| 2 | **India Circuit** | Indian cities & landmarks | Startup Boom, Monsoon Tax, Bullet Train 1.5× rent |
| 3 | **Neo-Tokyo** | Cyberpunk Tokyo | 1.5× rent, Freeze, Siphon 30%, Firewall |
| 4 | **Island Resort** | Tropical resort properties | Crowd Multiplier (cap 2×), Peak Season |
| 5 | **KMITians-Only** | KMIT campus (Hyderabad) | 32-event KMIT Chaos Engine, Chaos Mode HUD |

---

## 🌐 Multiplayer

- Host creates a room → shares the **6-character room code** or the auto-generated invite link.
- Guests open the URL, click **Join Room**, enter the code.
- The host's browser runs the authoritative game server (**host-authoritative WebSocket architecture**).
- All game state is synced in real-time via WebSocket events.
- Reconnect tokens allow rejoining after a brief disconnection.

> **Internet multiplayer** is fully supported when the app is deployed on Render (see [DEPLOY.md](DEPLOY.md)).

---

## 💱 Trading System

- Any player can open the **Trade** panel at any time — no waiting for your turn.
- Trade cash ↔ property, property ↔ property, or any combination.
- Offers can be countered; both sides must accept for the trade to execute.
- Active trades are cancelled automatically if a party goes bankrupt.
- The trade never interrupts the active player's turn or timer.

---

## 🛠 Technology Stack

| Layer | Technology |
|---|---|
| **Frontend framework** | React 19 + TypeScript |
| **Build tool** | Vite 8 |
| **Styling** | Tailwind CSS v4 |
| **State management** | Zustand |
| **Icons** | Lucide React |
| **Backend** | Node.js + Express + `ws` (WebSocket) |
| **TypeScript runner** | `tsx` (dev & production) |
| **Game engine** | Custom deterministic engine (`mulberry32` PRNG) |
| **Bot AI** | Built-in heuristic bot brain |
| **No database** | All state is in-memory |

---

## 📁 Directory Structure

```
kmitcoons/
├── server/
│   ├── index.ts          # Express HTTP + WebSocket server entry point
│   ├── dev.ts            # Dev runner (backend + Vite together)
│   └── roomManager.ts    # In-memory game room state machine
├── src/
│   ├── App.tsx           # Root React component
│   ├── board/            # 2D board rendering components
│   ├── bots/             # AI bot brain + headless simulator
│   ├── data/             # Map definitions, card decks, constants
│   ├── engine/           # Game rules, reducer, selectors, rent calc
│   ├── kmit/             # KMITians-Only map config & chaos engine
│   ├── mapThemes/        # Per-map background images & property photos
│   ├── network/          # WebSocket client, room codes, message types
│   ├── services/         # Audio, storage, strings
│   ├── store/            # Zustand stores (game, room, UI)
│   ├── types/            # Shared TypeScript types
│   └── ui/               # React UI components (Hud, Leaderboard, Lobby…)
├── public/               # Static assets served as-is (map photos, icons)
├── render.yaml           # Render Blueprint deployment config
├── DEPLOY.md             # Full deployment guide
├── vite.config.ts        # Vite build + dev-proxy config
├── tsconfig.json         # TypeScript config
└── package.json
```

---

## 🚀 Local Development

### Prerequisites

- Node.js 20 or later
- npm 10 or later

### Install

```bash
git clone https://github.com/Rahul-07-code/MyMonopoly.git
cd MyMonopoly
npm install
```

### Run (backend + frontend together)

```bash
npm run dev
```

This starts:
- **Backend** on `http://0.0.0.0:3001` (WebSocket at `/ws`, API at `/api`)
- **Vite frontend** on `http://localhost:3000` (proxies `/api` and `/ws` to the backend)

Open `http://localhost:3000` to play locally.  
Friends on the same Wi-Fi can open `http://<your-LAN-IP>:3000`.

### Individual commands

```bash
npm run dev          # Both backend + frontend (recommended)
npm run dev:client   # Vite only (requires backend already running)
npm run server       # Backend only (tsx server/index.ts)
npm run build        # Production frontend build → dist/
npm start            # Production server (serves dist/ + API + WS)
npm run lint         # TypeScript type-check (tsc --noEmit)
npm test             # Run all test suites
```

---

## ⚙️ Environment Variables

Copy `.env.example` to `.env` for local dev:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | Backend port (Render injects this automatically) |
| `NODE_ENV` | `development` | Set to `production` on Render |
| `FRONTEND_URL` | *(blank)* | Restrict CORS to this origin in production. Leave blank to allow all origins. |
| `METRICS_TOKEN` | *(blank)* | Bearer token required for `GET /metrics` (required in production; fails closed with `503` if unset). |

> **Never commit a `.env` file.** It is listed in `.gitignore`.

---

## ☁️ Render Deployment

MyMonopoly deploys as a **single Render Web Service** — no separate database or frontend service needed.

Quick setup:
1. Push this repo to GitHub.
2. Create a **Render Web Service** connected to the repo.
3. Set **Build Command**: `npm install && npm run build`
4. Set **Start Command**: `npm start`
5. Set env var `NODE_ENV=production`.
6. Deploy.

👉 **See [DEPLOY.md](DEPLOY.md) for the complete step-by-step guide**, including environment variables, health checks, CORS setup, WebSocket configuration, and troubleshooting.

---

## 📊 Monitoring (Prometheus)

The Express backend exposes Prometheus metrics at `GET /metrics` (`prom-client`) tracking active human player sessions, rooms, matches per map, dice rolls, property purchases, auctions, trades, HTTP latency, WebSocket health, and Node.js runtime metrics.

- In production (`NODE_ENV=production`), set `METRICS_TOKEN` in Render so scrapes require `Authorization: Bearer <METRICS_TOKEN>` (without it, `/metrics` returns `503` rather than exposing data publicly).
- A local Prometheus instance on your machine can scrape your deployed Render backend over HTTPS while your laptop and Prometheus process are running.
- 👉 **See [monitoring/README.md](monitoring/README.md) and [monitoring/PROMQL_QUERIES.md](monitoring/PROMQL_QUERIES.md)** for Windows setup, merging into an existing Prometheus config, and ready-to-use PromQL queries.

---

## 🧪 Tests

```bash
npm test
```

Runs the full test suite (36 tests):

| Suite | Tests |
|---|---|
| `engine.test.ts` | Game rules, rent, auctions, bots, invariants |
| `multiplayer.test.ts` | WebSocket room lifecycle, reconnect |
| `mapThemes.test.ts` | Per-map image assets on disk |
| `kmitiansOnly.test.ts` | KMIT chaos engine, map integrity |
| `anytimeTrading.test.ts` | Out-of-turn trading across 3 players |

---

## ⚠️ Known Limitations

1. **In-memory state only** – All game rooms live in Node.js RAM. A server restart (or Render redeploy) clears all active rooms. Players must start a new room after a restart.
2. **Single instance required** – Horizontal scaling (multiple server replicas) is not supported without a shared state store (Redis etc.). Render must run exactly 1 instance.
3. **Render Free tier sleeps** – After 15 minutes of inactivity the Free tier spins down, losing all rooms. Upgrade to Starter ($7/mo) to stay awake, or warn players to expect a cold-start delay.
4. **No authentication** – Player identity is based on the WebSocket reconnect token stored in `localStorage`. It is not tied to any account system.

---

## 📄 License

MIT

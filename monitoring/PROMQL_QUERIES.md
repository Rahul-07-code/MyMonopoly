# MyMonopoly PromQL Queries Reference

All queries below match the exact metrics registered in [`server/metrics.ts`](../server/metrics.ts) and exposed at `GET /metrics`. Use these directly in Prometheus's built-in Graph/Query UI (`http://localhost:9090/graph`).

---

## 1. User & Session Activity

### Current active players
```promql
mymonopoly_active_players
```
- **Purpose:** Shows how many unique human player sessions are currently connected right now (excluding bots and forfeited players, without double-counting page refreshes).
- **Interpretation:** Compare against `mymonopoly_ws_connections_active` to spot tabs that haven't entered a room yet.

### Maximum concurrent players since last restart
```promql
mymonopoly_max_concurrent_players
```
- **Purpose:** Peak concurrent connected human players observed since the Node process started.
- **Interpretation:** Useful for tracking peak session load on Render Free/Starter tiers (resets when Render restarts or sleeps).

### Total player sessions created (unique joins, excludes reconnects)
```promql
mymonopoly_player_sessions_created_total
```
- **Purpose:** Cumulative human sessions created since startup. Does not increment when an existing player reconnects with their `reconnectToken`.

### Total player joins across all maps
```promql
sum(mymonopoly_player_joins_total)
```
- **Purpose:** Cumulative fresh room entries (room creators + joining guests).

### Rate of player disconnections per minute
```promql
rate(mymonopoly_player_disconnects_total[5m]) * 60
```
- **Purpose:** Unexpected WebSocket disconnects per minute by active human players.
- **Interpretation:** Spikes may indicate Render instance restarts, client Wi-Fi drops, or mobile backgrounding.

### Player reconnection outcomes (attempt vs success vs failed)
```promql
sum by (status) (mymonopoly_player_reconnections_total)
```
- **Purpose:** Breaks down `attempt`, `success`, and `failed` token reconnections.
- **Reconnection success ratio:**
```promql
sum(mymonopoly_player_reconnections_total{status="success"}) / clamp_min(sum(mymonopoly_player_reconnections_total{status="attempt"}), 1)
```

### Room exit reasons (lobby leave, forfeit, kicked, expired)
```promql
sum by (reason) (mymonopoly_room_exits_total)
```

### Average player session duration (seconds)
```promql
rate(mymonopoly_session_duration_seconds_sum[15m]) / clamp_min(rate(mymonopoly_session_duration_seconds_count[15m]), 1e-9)
```
- **Purpose:** Mean completed session duration over the last 15 minutes in seconds.

---

## 2. Multiplayer Rooms & Matches

### Active game rooms
```promql
mymonopoly_active_rooms
```
- **Purpose:** Total rooms currently in memory (`lobby`, `playing`, or `gameover`).

### Current games actively in progress
```promql
sum(mymonopoly_active_games)
```
- **Purpose:** Total live matches currently in `playing` phase across all six maps.

### Total rooms created
```promql
sum(mymonopoly_rooms_created_total)
```

### Total games started
```promql
sum(mymonopoly_games_started_total)
```

### Total games completed
```promql
sum(mymonopoly_games_completed_total)
```

### Average players per started game
```promql
sum(mymonopoly_players_per_game_sum) / clamp_min(sum(mymonopoly_players_per_game_count), 1)
```
- **Purpose:** Average total table size (humans + AI bots) across started games since process start.

### Room join failure rate by reason
```promql
sum by (reason) (mymonopoly_room_join_failures_total)
```
- **Purpose:** Shows counts for `invalid_code`, `not_found`, `match_started`, and `room_full`.

---

## 3. Map Popularity & Usage Statistics

Controlled `map_id` values: `metros`, `india`, `neotokyo`, `island`, `kmitians-only`, `ipl-cricket-universe`.

### Current active games by map
```promql
mymonopoly_active_games
```

### Games started by map (Map popularity ranking)
```promql
sort_desc(sum by (map_id) (mymonopoly_games_started_total))
```
- **Purpose:** Ranks all six maps by how many matches have started on each.

### Games completed by map and win reason
```promql
sum by (map_id, reason) (mymonopoly_games_completed_total)
```

### Player joins by map
```promql
sort_desc(sum by (map_id) (mymonopoly_player_joins_total))
```

---

## 4. Gameplay & Trading Activity

### Total dice rolls
```promql
sum(mymonopoly_dice_rolls_total)
```

### Dice roll rate per minute by map
```promql
sum by (map_id) (rate(mymonopoly_dice_rolls_total[5m])) * 60
```

### Property purchases by source (`buy` vs `auction`)
```promql
sum by (source) (mymonopoly_property_purchases_total)
```

### Auction outcomes (`sold` vs `unsold`)
```promql
sum by (result) (mymonopoly_auctions_total)
```

### Rent transactions and bankruptcies
```promql
sum(mymonopoly_rent_transactions_total)
```
```promql
sum by (map_id, reason) (mymonopoly_player_eliminations_total)
```

### Average game duration (overall, seconds)
```promql
sum(mymonopoly_game_duration_seconds_sum) / clamp_min(sum(mymonopoly_game_duration_seconds_count), 1)
```
- **Rolling 30-minute average by map:**
```promql
sum by (map_id) (rate(mymonopoly_game_duration_seconds_sum[30m])) / clamp_min(sum by (map_id) (rate(mymonopoly_game_duration_seconds_count[30m])), 1e-9)
```

### Successful property trades
```promql
sum(mymonopoly_trades_total{result="accepted"})
```

### All trade outcomes (`proposed`, `countered`, `accepted`, `rejected`, `cancelled`, `failed`)
```promql
sum by (result) (mymonopoly_trades_total)
```

---

## 5. Backend Health, HTTP & WebSockets

### HTTP request rate (requests/sec)
```promql
sum(rate(mymonopoly_http_requests_total[5m]))
```

### HTTP request rate by route and status code
```promql
sum by (route, status) (rate(mymonopoly_http_requests_total[5m]))
```

### HTTP error rate (4xx & 5xx responses/sec)
```promql
sum by (route, status) (rate(mymonopoly_http_errors_total[5m]))
```

### 95th percentile HTTP API latency (seconds)
```promql
histogram_quantile(0.95, sum by (le, route) (rate(mymonopoly_http_request_duration_seconds_bucket[5m])))
```

### Active WebSocket connections vs failures & disconnections
```promql
mymonopoly_ws_connections_active
```
```promql
sum by (reason) (mymonopoly_ws_connection_failures_total)
```
```promql
rate(mymonopoly_ws_disconnections_total[5m]) * 60
```

### Backend exceptions & process uptime
```promql
sum by (source) (mymonopoly_backend_exceptions_total)
```
```promql
mymonopoly_process_uptime_seconds
```

### Node.js memory & CPU usage
```promql
process_resident_memory_bytes / 1024 / 1024
```
```promql
rate(process_cpu_seconds_total[1m])
```

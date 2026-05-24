# Nexus FPS

A real-time 3D multiplayer first-person shooter game built with Three.js and Socket.io — playable in the browser with private room-based matchmaking.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API + game server (port 8080)
- `pnpm --filter @workspace/fps-game run dev` — run the game frontend (port 19237)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- **Game Frontend:** Three.js (3D rendering), PointerLockControls, raycaster shooting, client-side interpolation
- **Multiplayer:** Socket.io (real-time WebSocket state sync, 20 tick/s server loop)
- **Backend:** Express 5 + Socket.io Server
- **UI:** React + Vite, custom glassmorphism CSS, Orbitron font
- **Physics:** Custom WASD + gravity + jump + AABB collision detection
- DB: PostgreSQL + Drizzle ORM (for future persistent leaderboards)

## Where things live

- `artifacts/fps-game/src/` — React + Three.js game frontend
  - `game/Game.ts` — Three.js orchestrator, render loop, input, network handlers
  - `game/Player.ts` — Local player FPS controls, camera, physics
  - `game/RemotePlayer.ts` — Enemy capsule models with lerp interpolation
  - `game/Arena.ts` — Cyberpunk map with platforms, pillars, neon lights
  - `game/Effects.ts` — Laser trails, hit particles, muzzle flash
  - `game/Network.ts` — Socket.io client wrapper
  - `src/App.tsx` — Lobby / waiting room / in-game HUD (React)
  - `src/index.css` — Full glassmorphism + cyberpunk UI theme
- `artifacts/api-server/src/socket/gameServer.ts` — Socket.io game server (rooms, state, hit detection, respawn)

## Architecture decisions

- Socket.io path is `/api/socket.io` so it routes through the shared proxy under the `/api` prefix — no separate WebSocket port needed.
- Server is authoritative for health, scores, kills — clients send inputs, server validates and broadcasts.
- Client-side interpolation (lerp) smooths remote player movement at any network quality.
- Three.js raycaster fires from camera center for hit-scan shooting with per-player bounding volumes.
- Arena objects are converted to `THREE.Box3` colliders for AABB player physics.

## Product

- Glassmorphism dark-mode lobby to create or join private rooms via shareable URL
- Waiting room with live player list, host controls, 2-player minimum to start
- 3D cyberpunk arena with neon accents, platforms, pillars, fog depth
- FPS controls: WASD movement, mouse look, Space to jump, click to shoot
- Laser trail + hit spark visual effects, muzzle flash
- 100 HP health system, kill feed, TAB scoreboard, 3-second respawn
- 20-tick server loop with client-side lerp for smooth multiplayer feel

## Deployment

⚠️ **Vercel and Netlify do NOT support persistent WebSocket connections** — they are serverless. Deploy to **Render.com** or **Railway** instead (both support Node.js long-running processes). The code is ready: `PORT` env var, `node artifacts/api-server/dist/index.mjs` as the start command, and the frontend is a static Vite build.

## Gotchas

- Always restart the API server after changing `gameServer.ts` (it requires a build step)
- The `/api/socket.io` path must be listed in `artifacts/api-server/.replit-artifact/artifact.toml` for the proxy to forward WebSocket upgrades
- PointerLock only works after a user gesture (click) — the "Click to Play" overlay handles this

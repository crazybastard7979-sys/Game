# EON ARENA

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
- **UI:** React + Vite, bright sunny glassmorphism theme, Orbitron font
- **Physics:** Custom WASD + gravity + jump + AABB collision detection
- **Mobile:** Virtual joystick + swipe-to-look + FIRE/JUMP touch buttons

## Where things live

- `artifacts/fps-game/src/` — React + Three.js game frontend
  - `game/Game.ts` — Three.js orchestrator, render loop, input, network handlers
  - `game/Player.ts` — Local player FPS controls, camera, physics, mobile input
  - `game/RemotePlayer.ts` — Enemy capsule models with lerp interpolation
  - `game/Arena.ts` — Cyberpunk map with platforms, pillars, neon lights
  - `game/Effects.ts` — Laser trails, hit particles, muzzle flash
  - `game/Network.ts` — Socket.io client wrapper
  - `src/App.tsx` — Lobby / waiting room / in-game HUD + mobile controls (React)
  - `src/index.css` — Bright sunny theme: sky blues, warm oranges, white cards
- `artifacts/api-server/src/socket/gameServer.ts` — Socket.io game server (rooms, state, hit detection, respawn)
- `artifacts/api-server/src/app.ts` — Express app; serves `/api` routes + frontend static files in production
- `render.yaml` — One-click Render.com deployment config

## Architecture decisions

- Socket.io path is `/api/socket.io` — works through the Replit proxy in dev, and directly via Express in production.
- Server is authoritative for health, scores, kills — clients send inputs, server validates and broadcasts.
- Client-side interpolation (lerp) smooths remote player movement at any network quality.
- Three.js raycaster fires from camera center for hit-scan shooting with per-player bounding volumes.
- Arena objects are converted to `THREE.Box3` colliders for AABB player physics.
- In production, Express serves both the API and the Vite-built frontend — one process, one port, one Render service.

## Product

- Bright sunny lobby to create or join private rooms via shareable URL
- Waiting room with live player list, host controls, 2-player minimum to start
- 3D cyberpunk arena with neon accents, platforms, pillars, fog depth
- Desktop: WASD movement, mouse look, Space to jump, click to shoot
- Mobile: Virtual joystick (left), swipe-to-look (right), FIRE + JUMP buttons
- Laser trail + hit spark visual effects, muzzle flash
- 100 HP health system, kill feed, TAB scoreboard, 3-second respawn
- 20-tick server loop with client-side lerp for smooth multiplayer feel

## Deploying to Render.com (one service, covers everything)

The `render.yaml` at the project root automates all of this, but here are the manual steps:

1. Push your code to a **GitHub repository**
2. Go to [render.com](https://render.com) → **New +** → **Web Service**
3. Connect your GitHub repo
4. Fill in these settings:

| Setting | Value |
|---|---|
| **Runtime** | Node |
| **Build Command** | `npm install -g pnpm && pnpm install --frozen-lockfile && NODE_ENV=production BASE_PATH=/ pnpm --filter @workspace/fps-game run build && pnpm --filter @workspace/api-server run build` |
| **Start Command** | `node artifacts/api-server/dist/index.mjs` |
| **Environment Variable** | `NODE_ENV = production` |
| **Environment Variable** | `PORT = 8080` |
| **Environment Variable** | `SESSION_SECRET = (any random string)` |

5. Click **Deploy** — Render builds both the frontend and backend, then starts one Node.js process that serves everything.

That's it. One Web Service, one URL, both frontend and backend covered. Socket.io connects to the same domain with path `/api/socket.io`.

⚠️ **Do NOT use Vercel or Netlify** — they are serverless and cannot hold persistent WebSocket connections. Render free tier works perfectly.

## Gotchas

- Always restart the API server after changing `gameServer.ts` (it requires a build step)
- PointerLock only works after a user gesture (click) — the "Click to Play" overlay handles this on desktop
- On mobile, pointer lock is skipped entirely — touch controls activate automatically

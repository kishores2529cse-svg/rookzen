# RookZen

A calm, fast real-time multiplayer chess website and installable PWA. Start a game in under 10 seconds with no signup, share one link with a friend, or play six levels of single-threaded Stockfish offline.

## Features (Version 1)
- **Board & rules:** All legal moves (castling, en passant, promotion), checkmate and all draw rules (stalemate, threefold repetition, 50-move, insufficient material), drag & tap moves, legal-move dots, last-move/check highlights, premoves, board flip, captured pieces & material diff, move list navigation, synthesized Web Audio sounds.
- **Vs Computer (offline ready):** 6 original bot levels powered by single-threaded Stockfish WASM in a Web Worker.
- **Online multiplayer:** Private one-link invites, rematch with swapped sides, quick match by time control (`1+0`, `3+2`, `5+0`, `10+0`, `15+10`) with expanding rating range and a clearly labelled bot offer after 20s, reconnect after refresh/network drop, 60s abandonment timer, resign, draw offer, abort, and profanity-filtered chat with mute & report.
- **Accounts & ratings:** Instant guest sessions, optional Google OAuth upgrade that preserves all past games and ratings, Glicko-2 ratings per time category, public profile, game history, PGN download.
- **Winter Mode in chat:** Layered snowfall behind messages, interactive snow pile above the message box that brushes away, draggable rolling snowball that rotates and grows, stacks 3 balls into a pushable snowman with face and scarf — non-blocking, toggleable, respects reduced motion, pauses on hidden tabs, adapts for weak devices.
- **PWA & launch:** Install prompt, update toast, offline vs-computer play, dark/light themes, mobile-first from 360px, SEO tags, `robots.txt`, `sitemap.xml`, Privacy & Terms pages.

## Monorepo Structure
```
rookzen/
├── shared/   # Shared TS types, Zod v4 schemas, clock math, Glicko-2, chess utils + unit tests
├── server/   # Express 5, Socket.IO 4, Mongoose 9, Helmet, rate limiting, MongoDB models + tests
├── client/   # React 19, Vite 6, Tailwind 4, Zustand 5, react-router 7, react-chessboard 5, PWA
└── e2e/      # Playwright two-browser E2E tests (with mid-game refresh)
```

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Copy `.env.example` to `.env`:**
   ```bash
   cp .env.example .env
   ```
   Fill in `MONGODB_URI` (see [MONGODB_GUIDE.md](./MONGODB_GUIDE.md) for Atlas + Compass setup) and generate random values for `JWT_SECRET`, `SOCKET_TOKEN_SECRET`, and `OAUTH_STATE_SECRET`.
3. **Copy Stockfish WASM assets into `client/public/stockfish/`:**
   ```bash
   npm run copy-stockfish --workspace=client
   ```
4. **Build shared package:**
   ```bash
   npm run build --workspace=shared
   ```
5. **Run server & client:**
   ```bash
   npm run dev
   ```
   (Or run `npm run dev:server` and `npm run dev:client` in separate terminals.)
   Open `http://localhost:5173`.

## Testing
```bash
# Unit tests (chess rules, clocks, Glicko-2, accuracy math) + Server logic & HTTP tests
npm test

# MongoDB integration tests (uses mongodb-memory-server)
npm run test:integration --workspace=server

# Client ESLint (includes react-hooks/rules-of-hooks)
npm run lint --workspace=client

# Typecheck all workspaces
npm run typecheck

# Production build all workspaces
npm run build

# Playwright two-browser E2E test (expects running client & server)
npm run test:e2e
```

## Deployment (Vercel + Render + MongoDB Atlas)

### 1. MongoDB Atlas
Follow [MONGODB_GUIDE.md](./MONGODB_GUIDE.md) to create a free M0 cluster, allow access from `0.0.0.0/0`, and copy `MONGODB_URI`.

### 2. Render (Backend API + Socket.IO)
- Create a Blueprint or Web Service connected to this repo using `render.yaml`.
- Set environment variables:
  - `MONGODB_URI` — your Atlas connection string
  - `CLIENT_ORIGIN` — your Vercel URL (e.g., `https://rookzen.vercel.app`)
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (optional; enables Google Sign-In)
  - `GOOGLE_CALLBACK_URL` — `https://<your-vercel-domain>/api/auth/google/callback`
- Health check endpoint: `/health`.

### 3. Vercel (Frontend PWA + First-Party `/api/*` Rewrite)
- Import the repo in Vercel.
- Update the destination URL in `vercel.json` if your Render service name differs from `rookzen-api.onrender.com`.
- Set `VITE_SOCKET_URL` to your direct Render URL (`https://rookzen-api.onrender.com`) and leave `VITE_API_BASE_URL` empty (or unset) so `/api/*` stays first-party through Vercel's rewrite (including Google OAuth callback cookies).

### 4. Google OAuth Callback Setup
In Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID:
- Authorized JavaScript origins: `https://<your-vercel-domain>` and `http://localhost:5173`
- Authorized redirect URIs:
  - `https://<your-vercel-domain>/api/auth/google/callback`
  - `http://localhost:5173/api/auth/google/callback`

## Attributions & Licenses
See [LICENSES.md](./LICENSES.md). Offline computer play uses [Stockfish](https://stockfishchess.org/) compiled to WebAssembly under **GPL-3.0**.

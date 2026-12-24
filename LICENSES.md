# Third-Party Licenses & Attributions

RookZen uses the following open-source libraries. Original branding, UI design, SVG rook emblem, Web Audio synthesized chess sounds, and Winter Mode canvas physics are created specifically for RookZen.

| Package | License | Purpose |
| --- | --- | --- |
| `stockfish` (lite-single WASM) | **GPL-3.0** | Single-threaded browser chess engine for offline vs-computer play. Because Stockfish is GPLv3, RookZen's root `package.json` declares `GPL-3.0-only` and includes Stockfish's original license text in `client/public/stockfish/` when built. |
| `chess.js` | BSD-2-Clause | Legal move generation, FEN/PGN parsing, checkmate & draw detection. |
| `react-chessboard` | MIT | Interactive drag-and-drop chessboard UI component (v5). |
| `react`, `react-dom` | MIT | UI rendering. |
| `react-router` | MIT | Client-side routing. |
| `zustand` | MIT | Client state management. |
| `lucide-react` | ISC | Line icons. |
| `tailwindcss` | MIT | Utility CSS framework. |
| `vite`, `vite-plugin-pwa` | MIT | Build tooling & service worker / PWA manifest generation. |
| `express`, `cors`, `helmet`, `cookie-parser` | MIT | Node.js HTTP server & security middleware. |
| `express-rate-limit` | MIT | Rate limiting. |
| `socket.io`, `socket.io-client` | MIT | Real-time bidirectional game sync & chat. |
| `mongoose` | MIT | MongoDB ODM & schema validation. |
| `zod` | MIT | Runtime schema validation (shared between client & server). |
| `jsonwebtoken` | MIT | Signed httpOnly session & short-lived socket tokens. |
| `google-auth-library` | Apache-2.0 | Google OAuth 2.0 ID token verification. |
| `leo-profanity` | MIT | Profanity filtering for in-game chat. |
| `dotenv` | BSD-2-Clause | Environment variable loading. |

## Glicko-2 Formula Attribution
The pure TypeScript Glicko-2 rating implementation in `shared/src/glicko2.ts` follows Mark Glickman's published Glicko-2 algorithm (publicly documented at http://www.glicko.net/glicko/glicko2.pdf).

## Audio & Artwork
- **Chess sounds** (`client/src/lib/sound.ts`): Original procedural Web Audio API synthesis. No third-party audio samples.
- **Logo & PWA icons**: Original geometric SVG/PNG artwork created for RookZen.
- **Winter Mode** (`client/src/components/chat/WinterCanvas.tsx`): Original HTML5 Canvas snowfall, heightfield snow bank, rolling snowball, and 3-ball snowman physics.

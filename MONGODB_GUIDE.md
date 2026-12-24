# RookZen MongoDB Guide (For Beginners)

Welcome! This guide explains how RookZen stores chess games, players, moves, chat, and ratings in **MongoDB** using **Mongoose**, in simple everyday language.

---

## 1. MongoDB Atlas Setup (Free Cloud Database)

1. Go to https://www.mongodb.com/atlas and create a free account.
2. Click **Build a Database** → choose **M0 Free** tier → pick a region close to your Render server (e.g., `us-west-2` / Oregon).
3. Create a database user:
   - Username: `rookzen_app`
   - Password: generate a strong random password and save it safely.
4. Under **Network Access**, click **Add IP Address** → **Allow Access from Anywhere** (`0.0.0.0/0`) so Render (which uses dynamic IPs) can connect.
5. Click **Connect** → **Drivers** → copy the connection string:
   ```
   mongodb+srv://rookzen_app:<PASSWORD>@cluster0.xxxxx.mongodb.net/rookzen?retryWrites=true&w=majority
   ```
6. Put that URL in your `.env` file as `MONGODB_URI` (and in Render's Environment Variables). Never commit `.env` to Git!

---

## 2. MongoDB Compass Setup (Visual Database Browser)

**MongoDB Compass** is the official free desktop app that lets you inspect your database visually (like a spreadsheet for JSON documents).

1. Download Compass from https://www.mongodb.com/products/compass.
2. Paste the **exact same `MONGODB_URI`** string into Compass and click **Connect**.
3. On the left sidebar, click the **`rookzen`** database to see all 6 collections:
   - `users`
   - `games`
   - `moves`
   - `chat_messages`
   - `reports`
   - `matchmaking_entries`

---

## 3. Collections & Sample Documents

In MongoDB, a **collection** is like a table, and each row is a JSON-like **document**.

### `users` — Players (Guests & Google Accounts)
```json
{
  "_id": { "$oid": "676ab1234567890abcdef001" },
  "handle": "sage_rook_4821",
  "displayName": "Sage Rook",
  "isGuest": true,
  "avatarUrl": null,
  "guestSessionHash": "9f8e7d6c5b4a...",
  "ratings": {
    "bullet": { "rating": 1500, "rd": 350, "volatility": 0.06, "games": 0 },
    "blitz": { "rating": 1524, "rd": 291.4, "volatility": 0.0599, "games": 1 },
    "rapid": { "rating": 1500, "rd": 350, "volatility": 0.06, "games": 0 },
    "classical": { "rating": 1500, "rd": 350, "volatility": 0.06, "games": 0 }
  },
  "stats": { "wins": 1, "losses": 0, "draws": 0 },
  "createdAt": "2026-12-24T10:00:00.000Z",
  "updatedAt": "2026-12-24T10:12:00.000Z"
}
```
> When a guest upgrades with Google Sign-In, RookZen **updates this same document in place**: `isGuest` becomes `false`, and `googleId`, `email`, and `avatarUrl` are added. Because `_id` never changes, all past games and ratings stay linked automatically!

---

### `games` — Live & Finished Matches
```json
{
  "_id": { "$oid": "676ab1234567890abcdef101" },
  "publicId": "aB3x9Z2k",
  "inviteCode": "k9P2mQ",
  "mode": "invite",
  "timeControl": {
    "label": "5+0",
    "initialMs": 300000,
    "incrementMs": 0,
    "category": "blitz",
    "name": "Blitz"
  },
  "status": "active",
  "white": {
    "userId": { "$oid": "676ab1234567890abcdef001" },
    "handle": "sage_rook_4821",
    "displayName": "Sage Rook",
    "ratingBefore": 1500,
    "ratingAfter": null,
    "ratingDelta": null,
    "isBot": false,
    "connected": true,
    "disconnectedAt": null
  },
  "black": {
    "userId": { "$oid": "676ab1234567890abcdef002" },
    "handle": "cedar_knight_9102",
    "displayName": "Cedar Knight",
    "ratingBefore": 1500,
    "ratingAfter": null,
    "ratingDelta": null,
    "isBot": false,
    "connected": true,
    "disconnectedAt": null
  },
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
  "turn": "b",
  "plyCount": 1,
  "lastMove": { "from": "e2", "to": "e4", "san": "e4", "uci": "e2e4" },
  "whiteTimeMs": 300000,
  "blackTimeMs": 300000,
  "turnStartedAt": "2026-12-24T10:01:00.000Z",
  "result": "*",
  "termination": null,
  "rated": true,
  "ratingsUpdated": false
}
```

---

### `moves` — Every Single Move (One Document per Half-Move)
```json
{
  "_id": { "$oid": "676ab1234567890abcdef201" },
  "gameId": { "$oid": "676ab1234567890abcdef101" },
  "ply": 1,
  "color": "w",
  "uci": "e2e4",
  "san": "e4",
  "fenAfter": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
  "timeLeftMs": 300000,
  "playedAt": "2026-12-24T10:01:00.000Z"
}
```
Why store moves separately instead of only inside `games`?
- Every move can be inserted safely with a **unique `(gameId, ply)` index** so a duplicate or racing move is impossible.
- If the server restarts mid-game, we replay `moves` sorted by `ply` to restore threefold repetition and 50-move rule accuracy.

---

### `chat_messages` — In-Game Chat
```json
{
  "_id": { "$oid": "676ab1234567890abcdef301" },
  "gameId": { "$oid": "676ab1234567890abcdef101" },
  "senderId": { "$oid": "676ab1234567890abcdef001" },
  "senderHandle": "sage_rook_4821",
  "senderColor": "w",
  "text": "Good luck, have fun!",
  "flagged": false,
  "createdAt": "2026-12-24T10:00:12.000Z"
}
```

---

### `reports` — Moderation Reports
```json
{
  "_id": { "$oid": "676ab1234567890abcdef401" },
  "gameId": { "$oid": "676ab1234567890abcdef101" },
  "gamePublicId": "aB3x9Z2k",
  "messageId": "676ab1234567890abcdef301",
  "reporterId": { "$oid": "676ab1234567890abcdef002" },
  "reportedUserId": "676ab1234567890abcdef001",
  "reason": "profanity",
  "details": "Repeated rude messages",
  "createdAt": "2026-12-24T10:04:00.000Z"
}
```

---

### `matchmaking_entries` — Temporary Queue (Auto-Deleted!)
```json
{
  "_id": { "$oid": "676ab1234567890abcdef501" },
  "userId": { "$oid": "676ab1234567890abcdef001" },
  "socketId": "s8f92kdj...",
  "timeControlLabel": "5+0",
  "category": "blitz",
  "rating": 1500,
  "rd": 350,
  "joinedAt": "2026-12-24T10:00:00.000Z"
}
```

---

## 4. Every Index & Why It Exists

In Compass, click any collection → **Indexes** tab to verify these.

| Collection | Index | Options | Why it exists |
| --- | --- | --- | --- |
| `users` | `{ handle: 1 }` | `unique` | Fast profile lookup `/u/:handle` and prevents duplicate handles. |
| `users` | `{ googleId: 1 }` | `unique`, `sparse` | Fast OAuth login; `sparse` lets guests have no `googleId`. |
| `users` | `{ email: 1 }` | `unique`, `sparse` | Prevents duplicate Google accounts by email while allowing guests with no email. |
| `users` | `{ guestSessionHash: 1 }` | `sparse` | Tracks guest session tokens cleanly. |
| `games` | `{ publicId: 1 }` | `unique` | Fast lookup for `/game/:publicId`. |
| `games` | `{ inviteCode: 1 }` | `unique`, `sparse` | Fast lookup for `/join/:inviteCode`; `sparse` ignores matched games with no invite code. |
| `games` | `{ status: 1, "white.disconnectedAt": 1 }` | — | Speeds up the 1-second abandonment sweeper. |
| `games` | `{ status: 1, "black.disconnectedAt": 1 }` | — | Same for Black player disconnections. |
| `games` | `{ status: 1, turnStartedAt: 1 }` | — | Speeds up the 1-second clock timeout sweeper. |
| `games` | `{ "white.userId": 1, endedAt: -1 }` | — | Fast player game history sorted newest-first. |
| `games` | `{ "black.userId": 1, endedAt: -1 }` | — | Same when player played Black. |
| `moves` | `{ gameId: 1, ply: 1 }` | `unique` | Guarantees strictly ordered, duplicate-free moves for every game. |
| `chat_messages` | `{ gameId: 1, createdAt: 1 }` | — | Loads chat messages for a game in chronological order. |
| `reports` | `{ createdAt: -1 }` | — | Lets moderators review newest reports first. |
| `reports` | `{ gameId: 1, reporterId: 1 }` | — | Quick lookup of reports per game/player. |
| `matchmaking_entries` | `{ userId: 1 }` | `unique` | Ensures a player can only wait in the queue once. |
| `matchmaking_entries` | `{ timeControlLabel: 1, rating: 1 }` | — | Fast matchmaking lookup by time control and nearby rating. |
| `matchmaking_entries` | `{ joinedAt: 1 }` | `expireAfterSeconds: 180` | **TTL index**: MongoDB automatically deletes stale queue entries after 3 minutes! |

---

## 5. Every Main Query in Compass

You can paste these directly into the **Filter** bar in Compass:

1. **Find a user by handle** (`users` collection):
   ```json
   { "handle": "sage_rook_4821" }
   ```
2. **Find all currently active games** (`games` collection):
   ```json
   { "status": "active" }
   ```
3. **Find a player's finished games** (`games` collection, replace ObjectId):
   ```json
   {
     "status": "finished",
     "$or": [
       { "white.userId": ObjectId("...") },
       { "black.userId": ObjectId("...") }
     ]
   }
   ```
4. **Check if a game's ratings were updated exactly once** (`games` collection):
   ```json
   { "publicId": "aB3x9Z2k" }
   ```
   Look at `ratingsUpdated: true` and `white.ratingDelta` / `black.ratingDelta`.
5. **View every move of a game in order** (`moves` collection):
   Filter: `{ "gameId": ObjectId("...") }`, Sort: `{ "ply": 1 }`
6. **View flagged profanity chat messages** (`chat_messages` collection):
   ```json
   { "flagged": true }
   ```

---

## 6. What to Check in Compass After Each Phase

- **After Phase 1 (Board & Rules):** Phase 1 runs purely in the browser (plus Stockfish WASM offline), so no MongoDB documents are created yet.
- **After Phase 2 (Online):**
  - Open `users` → confirm two guest accounts were created with random handles and `isGuest: true`.
  - Open `games` → open an active game and watch `fen`, `plyCount`, `whiteTimeMs`, `blackTimeMs`, and `lastMove` update after every move!
  - Open `moves` → filter by the game's `_id` and confirm every move has sequential `ply: 1, 2, 3...`.
  - Disconnect a tab → check `white.connected: false` and `white.disconnectedAt` set; after 60s it switches to `status: "finished"`, `termination: "abandonment"`.
  - Send a chat message with a swear word → check `chat_messages` to verify `text` is masked (`****`) and `flagged: true`.
- **After Phase 3 (Accounts & Ratings):**
  - Play a rated game to completion → check `games` for `ratingsUpdated: true`, `ratingBefore`, `ratingAfter`, and `ratingDelta`.
  - Open `users` → verify both players' `ratings.blitz` (or bullet/rapid/classical) and `stats` (`wins`/`losses`/`draws`) updated accurately.
  - Upgrade a guest with Google → refresh `users` in Compass and confirm the **same `_id`** now has `isGuest: false`, `googleId`, and `email`, while all past games stay linked!
- **After Phase 4 (Polish & Launch):**
  - Check `reports` after submitting a report from the chat flag icon.
  - Verify `matchmaking_entries` stays empty when no one is searching (TTL cleans up any orphaned docs within ~3 minutes).

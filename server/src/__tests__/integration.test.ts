import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { connectDb, disconnectDb } from '../db.js';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { Game } from '../models/Game.js';
import { Move } from '../models/Move.js';
import { applyGameRatingsOnce } from '../services/ratingService.js';
import { createMatchedGame, finalizeGame, processMove } from '../services/gameService.js';
import { createGuestUser, upsertGoogleUser } from '../services/authService.js';
import { filterProfanity } from '../services/profanity.js';

let mongod: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDb(mongod.getUri());
}, 60_000);

afterAll(async () => {
  await disconnectDb();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Game.deleteMany({}),
    Move.deleteMany({}),
  ]);
});

describe('RookZen Server Integration', () => {
  it('returns healthy status from /health and /api/health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.db).toBe('connected');

    const res2 = await request(app).get('/api/health');
    expect(res2.status).toBe(200);
    expect(res2.body.ok).toBe(true);
  });

  it('creates guest session with httpOnly cookie and issues short-lived socket token', async () => {
    const agent = request.agent(app);
    const guestRes = await agent.post('/api/auth/guest');
    expect(guestRes.status).toBe(201);
    expect(guestRes.body.user.isGuest).toBe(true);

    const setCookies = guestRes.headers['set-cookie'];
    expect(setCookies).toBeDefined();
    expect(String(setCookies)).toContain('HttpOnly');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.handle).toBe(guestRes.body.user.handle);

    const tokRes = await agent.post('/api/auth/socket-token');
    expect(tokRes.status).toBe(200);
    expect(typeof tokRes.body.token).toBe('string');
  });

  it('creates an invite game, lets a second guest join, and downloads PGN', async () => {
    const alice = request.agent(app);
    const bob = request.agent(app);
    await alice.post('/api/auth/guest');
    await bob.post('/api/auth/guest');

    const createRes = await alice
      .post('/api/games')
      .send({ timeControlLabel: '3+2', colorPref: 'white', mode: 'invite' });
    expect(createRes.status).toBe(201);
    const { publicId, inviteCode } = createRes.body.game;
    expect(inviteCode).toBeTruthy();

    const joinRes = await bob.post(`/api/games/join/${inviteCode}`);
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.game.status).toBe('active');

    const pgnRes = await alice.get(`/api/games/${publicId}/pgn`);
    expect(pgnRes.status).toBe(200);
    expect(pgnRes.text).toContain('[Event "RookZen 3+2 Game"]');
  });

  it('persists moves authoritatively, rejects illegal/out-of-turn moves, and updates ratings STRICTLY ONCE', async () => {
    const u1 = await createGuestUser();
    const u2 = await createGuestUser();
    const game = await createMatchedGame({
      playerA: u1,
      playerB: u2,
      timeControlLabel: '5+0',
      rated: true,
    });

    const whiteId = game.white.userId!.toString();
    const blackId = game.black.userId!.toString();

    // Fool's mate: 1. f3 e5 2. g4 Qh4#
    const badTurn = await processMove({
      publicId: game.publicId,
      userId: blackId,
      from: 'e7',
      to: 'e5',
    });
    expect(badTurn.ok).toBe(false);

    const m1 = await processMove({ publicId: game.publicId, userId: whiteId, from: 'f2', to: 'f3' });
    expect(m1.ok).toBe(true);
    const m2 = await processMove({ publicId: game.publicId, userId: blackId, from: 'e7', to: 'e5' });
    expect(m2.ok).toBe(true);
    const m3 = await processMove({ publicId: game.publicId, userId: whiteId, from: 'g2', to: 'g4' });
    expect(m3.ok).toBe(true);
    const m4 = await processMove({ publicId: game.publicId, userId: blackId, from: 'd8', to: 'h4' });
    expect(m4.ok).toBe(true);
    expect(m4.snapshot?.status).toBe('finished');
    expect(m4.snapshot?.result).toBe('0-1');
    expect(m4.snapshot?.termination).toBe('checkmate');

    const storedMoves = await Move.find({ gameId: game._id }).sort({ ply: 1 });
    expect(storedMoves.map((m) => m.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#']);

    // Verify ratings updated once and calling applyGameRatingsOnce again is a strict no-op
    const whiteAfter1 = await User.findById(whiteId);
    const blackAfter1 = await User.findById(blackId);
    expect(whiteAfter1!.ratings.blitz.games).toBe(1);
    expect(blackAfter1!.ratings.blitz.games).toBe(1);
    expect(blackAfter1!.ratings.blitz.rating).toBeGreaterThan(1500);
    expect(whiteAfter1!.ratings.blitz.rating).toBeLessThan(1500);

    const dup = await applyGameRatingsOnce(game._id.toString());
    expect(dup.applied).toBe(false);

    const whiteAfter2 = await User.findById(whiteId);
    const blackAfter2 = await User.findById(blackId);
    expect(whiteAfter2!.ratings.blitz.rating).toBe(whiteAfter1!.ratings.blitz.rating);
    expect(blackAfter2!.ratings.blitz.rating).toBe(blackAfter1!.ratings.blitz.rating);

    // Calling finalizeGame again is also idempotent
    const gReloaded = await Game.findById(game._id);
    await finalizeGame(gReloaded!, '1-0', 'resignation');
    const gFinal = await Game.findById(game._id);
    expect(gFinal!.result).toBe('0-1');
  });

  it('upgrades a guest account to Google in-place without losing past games or ratings', async () => {
    const guest = await createGuestUser();
    const opp = await createGuestUser();
    const game = await createMatchedGame({
      playerA: guest,
      playerB: opp,
      timeControlLabel: '3+2',
      rated: true,
    });

    const upgraded = await upsertGoogleUser({
      googleId: 'google-sub-12345',
      email: 'player@example.com',
      name: 'Ada Lovelace',
      picture: 'https://example.com/ada.png',
      currentGuestUserId: guest._id.toString(),
    });

    expect(upgraded._id.equals(guest._id)).toBe(true);
    expect(upgraded.isGuest).toBe(false);
    expect(upgraded.googleId).toBe('google-sub-12345');

    const gamesLinked = await Game.find({
      $or: [{ 'white.userId': upgraded._id }, { 'black.userId': upgraded._id }],
    });
    expect(gamesLinked.some((g) => g.publicId === game.publicId)).toBe(true);
  });

  it('filters profanity cleanly in game chat', () => {
    const clean = filterProfanity('Good game, well played!');
    expect(clean.flagged).toBe(false);
    expect(clean.text).toBe('Good game, well played!');

    const profane = filterProfanity('you are a damn idiot');
    expect(profane.flagged).toBe(true);
    expect(profane.text).not.toContain('damn');
  });
});

import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import request from 'supertest';
import { createApp } from '../app.js';
import { filterProfanity } from '../services/profanity.js';
import { chooseServerBotMove } from '../services/botService.js';
import { signSessionToken, signSocketToken, verifySessionToken, verifySocketToken } from '../middleware/auth.js';
import mongoose from 'mongoose';

describe('Server pure logic & HTTP hardening', () => {
  const app = createApp();

  it('sets Helmet security headers and returns JSON 404 on unknown routes', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found', code: 'NOT_FOUND' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  it('reports 503 disconnected on /health when MongoDB is not connected', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.ok).toBe(false);
    expect(res.body.db).toBe('disconnected');
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await request(app).post('/api/auth/socket-token');
    expect(res.status).toBe(401);

    const createRes = await request(app).post('/api/games').send({ timeControlLabel: '5+0' });
    expect(createRes.status).toBe(401);
  });

  it('signs and verifies separate session and short-lived socket tokens', () => {
    const id = new mongoose.Types.ObjectId();
    const sessionToken = signSessionToken({ _id: id, isGuest: true });
    const socketToken = signSocketToken({ _id: id, handle: 'sage_rook_42' });

    const sDecoded = verifySessionToken(sessionToken);
    expect(sDecoded?.sub).toBe(id.toString());
    expect(sDecoded?.isGuest).toBe(true);
    // Socket token cannot be used as session cookie token
    expect(verifySessionToken(socketToken)).toBeNull();

    const sockDecoded = verifySocketToken(socketToken);
    expect(sockDecoded?.sub).toBe(id.toString());
    expect(sockDecoded?.handle).toBe('sage_rook_42');
    // Session token cannot be used as socket handshake token
    expect(verifySocketToken(sessionToken)).toBeNull();
  });

  it('filters profanity cleanly and preserves clean messages', () => {
    const ok = filterProfanity('Great endgame, well played!');
    expect(ok.flagged).toBe(false);
    expect(ok.text).toBe('Great endgame, well played!');

    const bad = filterProfanity('that was a Damn blunder');
    expect(bad.flagged).toBe(true);
    expect(bad.text.toLowerCase()).not.toContain('damn');
    expect(bad.text).toContain('****');
  });

  it('selects legal moves across all 6 server bot levels', () => {
    const chess = new Chess();
    for (let level = 1; level <= 6; level += 1) {
      const move = chooseServerBotMove(chess.fen(), level);
      expect(move).not.toBeNull();
      const copy = new Chess(chess.fen());
      const applied = copy.move(move!);
      expect(applied).toBeTruthy();
    }
  });
});

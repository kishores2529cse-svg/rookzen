import { Router } from 'express';
import {
  createGameSchema,
  formatPgnWithHeaders,
  inviteCodeSchema,
  publicIdSchema,
  type GameResult,
  type GameTermination,
} from '@rookzen/shared';
import { requireUser, type AuthedRequest } from '../middleware/auth.js';
import { createGameLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../middleware/error.js';
import { Game } from '../models/Game.js';
import { Move } from '../models/Move.js';
import {
  createInviteGame,
  createOnlineBotGame,
  joinInviteGame,
  loadFullGameSnapshot,
  toGameSnapshot,
} from '../services/gameService.js';

export const gamesRouter = Router();

gamesRouter.post('/', requireUser, createGameLimiter, async (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const input = createGameSchema.parse(req.body);
  const user = req.user!;

  const game =
    input.mode === 'bot_online'
      ? await createOnlineBotGame({
          player: user,
          timeControlLabel: input.timeControlLabel,
          botLevel: input.botLevel ?? 3,
          colorPref: input.colorPref,
        })
      : await createInviteGame({
          creator: user,
          timeControlLabel: input.timeControlLabel,
          colorPref: input.colorPref,
          rated: input.rated ?? false,
        });

  res.status(201).json({ game: toGameSnapshot(game) });
});

gamesRouter.post('/join/:inviteCode', requireUser, async (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const inviteCode = inviteCodeSchema.parse(req.params.inviteCode);
  const game = await joinInviteGame(inviteCode, req.user!);
  const io = req.app.get('io');
  const snapshot = toGameSnapshot(game);
  if (io && game.status === 'active') {
    io.to(`game:${game.publicId}`).emit('game:state', snapshot);
  }
  res.json({ game: snapshot });
});

gamesRouter.get('/:publicId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const publicId = publicIdSchema.parse(req.params.publicId);
  const snapshot = await loadFullGameSnapshot(publicId);
  if (!snapshot) {
    throw new HttpError(404, 'Game not found', 'NOT_FOUND');
  }
  res.json({ game: snapshot });
});

gamesRouter.get('/:publicId/pgn', async (req, res) => {
  const publicId = publicIdSchema.parse(req.params.publicId);
  const game = await Game.findOne({ publicId });
  if (!game) {
    throw new HttpError(404, 'Game not found', 'NOT_FOUND');
  }

  let pgn = game.pgn;
  if (!pgn) {
    const moves = await Move.find({ gameId: game._id }).sort({ ply: 1 }).select('san');
    pgn = formatPgnWithHeaders({
      whiteName: game.white.displayName,
      blackName: game.black.displayName,
      whiteRating: game.white.ratingBefore,
      blackRating: game.black.ratingBefore,
      result: (game.result as GameResult) ?? '*',
      timeControlLabel: game.timeControl.label,
      initialSeconds: Math.round(game.timeControl.initialMs / 1000),
      incrementSeconds: Math.round(game.timeControl.incrementMs / 1000),
      movesSan: moves.map((m) => m.san),
      termination: (game.termination as GameTermination | null) ?? null,
      date: game.startedAt ?? game.createdAt,
    });
  }

  res.setHeader('Content-Type', 'application/x-chess-pgn; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="rookzen-${game.publicId}.pgn"`);
  res.send(pgn);
});

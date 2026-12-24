import { Router } from 'express';
import {
  handleSchema,
  type GameHistoryItem,
  type GameMode,
  type GameResult,
  type GameStatus,
  type GameTermination,
  type TimeControl,
} from '@rookzen/shared';
import { User } from '../models/User.js';
import { Game } from '../models/Game.js';
import { HttpError } from '../middleware/error.js';
import { toPublicProfile } from '../services/authService.js';

export const usersRouter = Router();

usersRouter.get('/:handle', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const handle = handleSchema.parse(req.params.handle);
  const user = await User.findOne({ handle });
  if (!user) {
    throw new HttpError(404, 'Player not found', 'NOT_FOUND');
  }
  res.json({ profile: toPublicProfile(user) });
});

usersRouter.get('/:handle/games', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const handle = handleSchema.parse(req.params.handle);
  const limitRaw = Number(req.query.limit ?? 20);
  const skipRaw = Number(req.query.skip ?? 0);
  const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.floor(limitRaw))) : 20;
  const skip = Number.isFinite(skipRaw) ? Math.max(0, Math.floor(skipRaw)) : 0;

  const user = await User.findOne({ handle });
  if (!user) {
    throw new HttpError(404, 'Player not found', 'NOT_FOUND');
  }

  const filter = {
    $or: [{ 'white.userId': user._id }, { 'black.userId': user._id }],
    status: { $in: ['active', 'finished', 'aborted'] },
  };

  const [games, total] = await Promise.all([
    Game.find(filter).sort({ endedAt: -1, createdAt: -1 }).skip(skip).limit(limit),
    Game.countDocuments(filter),
  ]);

  const items: GameHistoryItem[] = games.map((g) => ({
    publicId: g.publicId,
    mode: g.mode as GameMode,
    timeControl: {
      label: g.timeControl.label as TimeControl['label'],
      initialMs: g.timeControl.initialMs,
      incrementMs: g.timeControl.incrementMs,
      category: g.timeControl.category as TimeControl['category'],
      name: g.timeControl.name,
    },
    status: g.status as GameStatus,
    result: (g.result as GameResult | null) ?? '*',
    termination: (g.termination as GameTermination | null) ?? null,
    rated: g.rated,
    white: {
      handle: g.white.handle,
      displayName: g.white.displayName,
      ratingBefore: g.white.ratingBefore,
      ratingDelta: g.white.ratingDelta ?? null,
      isBot: g.white.isBot,
    },
    black: {
      handle: g.black.handle,
      displayName: g.black.displayName,
      ratingBefore: g.black.ratingBefore,
      ratingDelta: g.black.ratingDelta ?? null,
      isBot: g.black.isBot,
    },
    plyCount: g.plyCount,
    endedAt: g.endedAt ? g.endedAt.toISOString() : null,
    createdAt: g.createdAt.toISOString(),
  }));

  res.json({ games: items, total, skip, limit });
});

import { Router } from 'express';
import { reportCreateSchema } from '@rookzen/shared';
import { requireUser, type AuthedRequest } from '../middleware/auth.js';
import { reportLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../middleware/error.js';
import { Game } from '../models/Game.js';
import { Report } from '../models/Report.js';

export const reportsRouter = Router();

reportsRouter.post('/', requireUser, reportLimiter, async (req: AuthedRequest, res) => {
  const data = reportCreateSchema.parse(req.body);
  const game = await Game.findOne({ publicId: data.gameId });
  if (!game) {
    throw new HttpError(404, 'Game not found', 'NOT_FOUND');
  }

  const report = await Report.create({
    gameId: game._id,
    gamePublicId: game.publicId,
    messageId: data.messageId ?? null,
    reporterId: req.user!._id,
    reportedUserId: data.reportedUserId ?? null,
    reason: data.reason,
    details: data.details ?? '',
  });

  res.status(201).json({ ok: true, reportId: report._id.toString() });
});

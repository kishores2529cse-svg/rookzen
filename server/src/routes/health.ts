import { Router } from 'express';
import { isDbConnected } from '../db.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const dbOk = isDbConnected();
  res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    service: 'rookzen-server',
    db: dbOk ? 'connected' : 'disconnected',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

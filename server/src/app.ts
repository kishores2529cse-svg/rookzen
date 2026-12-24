import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { gamesRouter } from './routes/games.js';
import { usersRouter } from './routes/users.js';
import { reportsRouter } from './routes/reports.js';

export function createApp() {
  const app = express();

  // Trust Vercel/Render proxy hops for accurate rate limiting and secure cookies
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (config.allowedOrigins.includes(normalized) || !config.isProd) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '64kb' }));

  app.use('/health', healthRouter);
  app.use('/api/health', healthRouter);

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api/games', gamesRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/reports', reportsRouter);

  // Express 5 catch-all route syntax
  app.all('/{*splat}', notFoundHandler);
  app.use(errorHandler);

  return app;
}

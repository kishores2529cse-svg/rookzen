import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import http from 'node:http';
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { createSocketServer } from './socket/index.js';
import { startClockSweeper, stopClockSweeper } from './services/clockSweeper.js';
import { startMatchmakerSweeper, stopMatchmakerSweeper } from './services/matchmaker.js';

async function bootstrap() {
  if (!config.MONGODB_URI) {
    console.error(
      '[server] MONGODB_URI is not set. Add your MongoDB Atlas connection string to .env before starting the server.',
    );
    process.exit(1);
  }

  console.log('[server] Connecting to MongoDB...');
  await connectDb(config.MONGODB_URI);
  console.log('[server] MongoDB connected.');

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = createSocketServer(httpServer);
  app.set('io', io);

  startClockSweeper(io);
  startMatchmakerSweeper(io);

  httpServer.listen(config.PORT, () => {
    console.log(`[server] RookZen API & Socket.IO listening on http://localhost:${config.PORT}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    stopClockSweeper();
    stopMatchmakerSweeper();
    io.close();
    httpServer.close();
    await disconnectDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});

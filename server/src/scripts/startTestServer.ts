import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../db.js';
import { createApp } from '../app.js';
import { createSocketServer } from '../socket/index.js';
import { startClockSweeper, stopClockSweeper } from '../services/clockSweeper.js';
import { startMatchmakerSweeper, stopMatchmakerSweeper } from '../services/matchmaker.js';

async function main() {
  const mongod = await MongoMemoryServer.create();
  await connectDb(mongod.getUri());
  console.log('[test-server] Ephemeral MongoDB started.');

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = createSocketServer(httpServer);
  app.set('io', io);

  startClockSweeper(io);
  startMatchmakerSweeper(io);

  const port = Number(process.env.PORT ?? 4000);
  httpServer.listen(port, () => {
    console.log(`[test-server] Ready on http://localhost:${port}`);
  });

  const stop = async () => {
    stopClockSweeper();
    stopMatchmakerSweeper();
    io.close();
    httpServer.close();
    await disconnectDb();
    await mongod.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

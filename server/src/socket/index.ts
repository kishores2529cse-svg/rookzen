import type http from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  chatSendSchema,
  drawRespondSchema,
  gameIdPayloadSchema,
  movePayloadSchema,
  queueJoinSchema,
  rematchRespondSchema,
  type ChatMessageDTO,
  type Color,
} from '@rookzen/shared';
import { config } from '../config.js';
import { verifySocketToken } from '../middleware/auth.js';
import { allowSocketEvent } from '../middleware/rateLimit.js';
import { Game } from '../models/Game.js';
import { User } from '../models/User.js';
import { ChatMessage } from '../models/ChatMessage.js';
import {
  abortGame,
  computeAbandonDeadlineMs,
  createMatchedGame,
  createOnlineBotGame,
  finalizeGame,
  getPlayerColor,
  loadFullGameSnapshot,
  processMove,
  resignGame,
  scheduleBotMoveIfNeeded,
  toGameSnapshot,
  withGameLock,
} from '../services/gameService.js';
import { joinMatchQueue, leaveMatchQueue } from '../services/matchmaker.js';
import { filterProfanity } from '../services/profanity.js';

interface AuthedSocket extends Socket {
  data: {
    userId: string;
    handle: string;
    gameRooms: Set<string>;
  };
}

// Track active socket count per (gamePublicId:userId) so multiple tabs don't mark user disconnected
const presenceCounts = new Map<string, number>();

function presenceKey(publicId: string, userId: string): string {
  return `${publicId}:${userId}`;
}

async function markPlayerPresence(
  io: Server,
  publicId: string,
  userId: string,
  connected: boolean,
): Promise<void> {
  await withGameLock(publicId, async () => {
    const game = await Game.findOne({ publicId });
    if (!game) return;
    const color = getPlayerColor(game, userId);
    if (!color) return;

    const slot = color === 'w' ? game.white : game.black;
    if (connected) {
      slot.connected = true;
      slot.disconnectedAt = null;
    } else {
      slot.connected = false;
      slot.disconnectedAt = new Date();
    }
    await game.save();

    io.to(`game:${publicId}`).emit('game:presence', {
      whiteConnected: game.white.isBot ? true : game.white.connected,
      blackConnected: game.black.isBot ? true : game.black.connected,
      abandonDeadlineMs: computeAbandonDeadlineMs(game),
    });
  });
}

export function createSocketServer(httpServer: http.Server): Server {
  const io = new Server(httpServer, {
    cors: {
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
        callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Short-lived JWT handshake auth (fetched via /api/auth/socket-token)
  io.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
    const payload = verifySocketToken(token);
    if (!payload) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    const s = socket as AuthedSocket;
    s.data.userId = payload.sub;
    s.data.handle = payload.handle;
    s.data.gameRooms = new Set();
    next();
  });

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as AuthedSocket;
    const { userId, handle } = socket.data;

    socket.on('game:join', async (raw) => {
      const parsed = gameIdPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      const { publicId } = parsed.data;
      const room = `game:${publicId}`;

      await socket.join(room);
      if (!socket.data.gameRooms.has(publicId)) {
        socket.data.gameRooms.add(publicId);
        const key = presenceKey(publicId, userId);
        const count = (presenceCounts.get(key) ?? 0) + 1;
        presenceCounts.set(key, count);
        if (count === 1) {
          await markPlayerPresence(io, publicId, userId, true);
        }
      }

      const snapshot = await loadFullGameSnapshot(publicId);
      if (!snapshot) {
        socket.emit('error:notice', { code: 'NOT_FOUND', message: 'Game not found' });
        return;
      }
      socket.emit('game:state', snapshot);

      // If it's a bot game and bot has the first move (e.g. player chose Black), kick it off
      if (snapshot.status === 'active' && snapshot.plyCount === 0 && snapshot.white.isBot) {
        scheduleBotMoveIfNeeded(publicId, io);
      }
    });

    socket.on('game:leave', async (raw) => {
      const parsed = gameIdPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      const { publicId } = parsed.data;
      await socket.leave(`game:${publicId}`);
      if (socket.data.gameRooms.delete(publicId)) {
        const key = presenceKey(publicId, userId);
        const count = Math.max(0, (presenceCounts.get(key) ?? 1) - 1);
        if (count === 0) {
          presenceCounts.delete(key);
          await markPlayerPresence(io, publicId, userId, false);
        } else {
          presenceCounts.set(key, count);
        }
      }
    });

    socket.on('game:move', async (raw) => {
      if (!allowSocketEvent(`move:${userId}`, 12, 6)) {
        socket.emit('error:notice', { code: 'RATE_LIMITED', message: 'Too many moves sent.' });
        return;
      }
      const parsed = movePayloadSchema.safeParse(raw);
      if (!parsed.success) {
        socket.emit('game:move_rejected', { reason: 'Invalid move payload' });
        return;
      }
      const result = await processMove({
        publicId: parsed.data.publicId,
        userId,
        from: parsed.data.from,
        to: parsed.data.to,
        promotion: parsed.data.promotion,
        clientPly: parsed.data.clientPly,
        io,
      });

      if (!result.ok) {
        const snap = result.snapshot ?? (await loadFullGameSnapshot(parsed.data.publicId));
        socket.emit('game:move_rejected', {
          reason: result.reason ?? 'Illegal move',
          fen: snap?.fen,
          plyCount: snap?.plyCount,
          snapshot: snap,
        });
        return;
      }

      if (result.snapshot?.status === 'active') {
        const nextSlot =
          result.snapshot.turn === 'w' ? result.snapshot.white : result.snapshot.black;
        if (nextSlot.isBot) {
          scheduleBotMoveIfNeeded(parsed.data.publicId, io);
        }
      }
    });

    socket.on('game:resign', async (raw) => {
      const parsed = gameIdPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      try {
        await resignGame(parsed.data.publicId, userId, io);
      } catch (err) {
        socket.emit('error:notice', {
          code: 'RESIGN_FAILED',
          message: err instanceof Error ? err.message : 'Unable to resign',
        });
      }
    });

    socket.on('game:abort', async (raw) => {
      const parsed = gameIdPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      try {
        await abortGame(parsed.data.publicId, userId, io);
      } catch (err) {
        socket.emit('error:notice', {
          code: 'ABORT_FAILED',
          message: err instanceof Error ? err.message : 'Unable to abort game',
        });
      }
    });

    socket.on('game:draw_offer', async (raw) => {
      const parsed = gameIdPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      await withGameLock(parsed.data.publicId, async () => {
        const game = await Game.findOne({ publicId: parsed.data.publicId });
        if (!game || game.status !== 'active') return;
        const myColor = getPlayerColor(game, userId);
        if (!myColor) return;
        const oppSlot = myColor === 'w' ? game.black : game.white;
        if (oppSlot.isBot) {
          socket.emit('game:draw_declined', { by: myColor === 'w' ? 'b' : 'w' });
          return;
        }
        game.drawOfferBy = myColor;
        await game.save();
        io.to(`game:${game.publicId}`).emit('game:draw_offer', { by: myColor });
      });
    });

    socket.on('game:draw_respond', async (raw) => {
      const parsed = drawRespondSchema.safeParse(raw);
      if (!parsed.success) return;
      await withGameLock(parsed.data.publicId, async () => {
        const game = await Game.findOne({ publicId: parsed.data.publicId });
        if (!game || game.status !== 'active') return;
        const myColor = getPlayerColor(game, userId);
        if (!myColor || !game.drawOfferBy || game.drawOfferBy === myColor) return;

        if (parsed.data.accept) {
          await finalizeGame(game, '1/2-1/2', 'draw_agreement', io);
        } else {
          game.drawOfferBy = null;
          await game.save();
          io.to(`game:${game.publicId}`).emit('game:draw_declined', { by: myColor });
        }
      });
    });

    socket.on('game:rematch_offer', async (raw) => {
      const parsed = gameIdPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      await withGameLock(parsed.data.publicId, async () => {
        const game = await Game.findOne({ publicId: parsed.data.publicId });
        if (!game || (game.status !== 'finished' && game.status !== 'aborted')) return;
        const myColor = getPlayerColor(game, userId);
        if (!myColor) return;

        if (game.nextGamePublicId) {
          socket.emit('game:rematch_created', { nextPublicId: game.nextGamePublicId });
          return;
        }

        const oppSlot = myColor === 'w' ? game.black : game.white;
        if (oppSlot.isBot) {
          const me = await User.findById(userId);
          if (!me) return;
          const next = await createOnlineBotGame({
            player: me,
            timeControlLabel: game.timeControl.label as '1+0' | '3+2' | '5+0' | '10+0' | '15+10',
            botLevel: oppSlot.botLevel ?? game.botLevel ?? 3,
            colorPref: myColor === 'w' ? 'black' : 'white',
          });
          game.nextGamePublicId = next.publicId;
          await game.save();
          io.to(`game:${game.publicId}`).emit('game:rematch_created', {
            nextPublicId: next.publicId,
          });
          return;
        }

        // If opponent already offered rematch, accept automatically
        if (game.rematchOfferBy && game.rematchOfferBy !== myColor) {
          const [whiteUser, blackUser] = await Promise.all([
            game.white.userId ? User.findById(game.white.userId) : null,
            game.black.userId ? User.findById(game.black.userId) : null,
          ]);
          if (!whiteUser || !blackUser) return;
          const next = await createMatchedGame({
            playerA: whiteUser,
            playerB: blackUser,
            timeControlLabel: game.timeControl.label as '1+0' | '3+2' | '5+0' | '10+0' | '15+10',
            rated: game.rated,
            mode: game.mode === 'invite' ? 'invite' : 'online_rated',
            swapSidesFromGame: game,
          });
          game.rematchOfferBy = null;
          game.nextGamePublicId = next.publicId;
          await game.save();
          io.to(`game:${game.publicId}`).emit('game:rematch_created', {
            nextPublicId: next.publicId,
          });
          return;
        }

        game.rematchOfferBy = myColor;
        await game.save();
        io.to(`game:${game.publicId}`).emit('game:rematch_offer', { by: myColor });
      });
    });

    socket.on('game:rematch_respond', async (raw) => {
      const parsed = rematchRespondSchema.safeParse(raw);
      if (!parsed.success) return;
      await withGameLock(parsed.data.publicId, async () => {
        const game = await Game.findOne({ publicId: parsed.data.publicId });
        if (!game) return;
        const myColor = getPlayerColor(game, userId);
        if (!myColor || !game.rematchOfferBy || game.rematchOfferBy === myColor) return;

        if (!parsed.data.accept) {
          game.rematchOfferBy = null;
          await game.save();
          io.to(`game:${game.publicId}`).emit('game:rematch_declined', { by: myColor });
          return;
        }

        if (game.nextGamePublicId) {
          io.to(`game:${game.publicId}`).emit('game:rematch_created', {
            nextPublicId: game.nextGamePublicId,
          });
          return;
        }

        const [whiteUser, blackUser] = await Promise.all([
          game.white.userId ? User.findById(game.white.userId) : null,
          game.black.userId ? User.findById(game.black.userId) : null,
        ]);
        if (!whiteUser || !blackUser) return;
        const next = await createMatchedGame({
          playerA: whiteUser,
          playerB: blackUser,
          timeControlLabel: game.timeControl.label as '1+0' | '3+2' | '5+0' | '10+0' | '15+10',
          rated: game.rated,
          mode: game.mode === 'invite' ? 'invite' : 'online_rated',
          swapSidesFromGame: game,
        });
        game.rematchOfferBy = null;
        game.nextGamePublicId = next.publicId;
        await game.save();
        io.to(`game:${game.publicId}`).emit('game:rematch_created', {
          nextPublicId: next.publicId,
        });
      });
    });

    socket.on('chat:send', async (raw) => {
      if (!allowSocketEvent(`chat:${userId}`, 6, 1.5)) {
        socket.emit('error:notice', {
          code: 'CHAT_RATE_LIMIT',
          message: 'Please wait a moment before sending another message.',
        });
        return;
      }
      const parsed = chatSendSchema.safeParse(raw);
      if (!parsed.success) return;
      const game = await Game.findOne({ publicId: parsed.data.publicId });
      if (!game) return;
      const myColor = getPlayerColor(game, userId);
      if (!myColor) {
        socket.emit('error:notice', { code: 'FORBIDDEN', message: 'Only players may chat.' });
        return;
      }

      const filtered = filterProfanity(parsed.data.text);
      if (!filtered.text) return;

      const doc = await ChatMessage.create({
        gameId: game._id,
        senderId: userId,
        senderHandle: handle,
        senderColor: myColor,
        text: filtered.text,
        flagged: filtered.flagged,
      });

      const dto: ChatMessageDTO = {
        id: doc._id.toString(),
        gameId: game.publicId,
        senderId: userId,
        senderHandle: handle,
        senderColor: myColor as Color,
        text: doc.text,
        flagged: doc.flagged,
        createdAt: doc.createdAt.toISOString(),
      };

      io.to(`game:${game.publicId}`).emit('chat:message', dto);
    });

    socket.on('queue:join', async (raw) => {
      const parsed = queueJoinSchema.safeParse(raw);
      if (!parsed.success) return;
      await joinMatchQueue({
        userId,
        socketId: socket.id,
        timeControlLabel: parsed.data.timeControlLabel,
        io,
      });
    });

    socket.on('queue:leave', async () => {
      await leaveMatchQueue(userId);
    });

    socket.on('queue:accept_bot', async (raw) => {
      const parsed = queueJoinSchema.safeParse(raw);
      if (!parsed.success) return;
      await leaveMatchQueue(userId);
      const user = await User.findById(userId);
      if (!user) return;
      const game = await createOnlineBotGame({
        player: user,
        timeControlLabel: parsed.data.timeControlLabel,
        botLevel: 3,
        colorPref: 'random',
      });
      socket.emit('queue:matched', { publicId: game.publicId });
      // Also emit initial state helper if client joins immediately
      const snap = toGameSnapshot(game);
      if (snap.white.isBot) {
        scheduleBotMoveIfNeeded(game.publicId, io);
      }
    });

    socket.on('disconnect', () => {
      void leaveMatchQueue(userId);
      for (const publicId of socket.data.gameRooms) {
        const key = presenceKey(publicId, userId);
        const count = Math.max(0, (presenceCounts.get(key) ?? 1) - 1);
        if (count === 0) {
          presenceCounts.delete(key);
          void markPlayerPresence(io, publicId, userId, false);
        } else {
          presenceCounts.set(key, count);
        }
      }
      socket.data.gameRooms.clear();
    });
  });

  return io;
}

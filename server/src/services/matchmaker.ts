import type { Server } from 'socket.io';
import { BOT_OFFER_AFTER_MS, TIME_CONTROL_MAP, getBotLevel, type TimeControl } from '@rookzen/shared';
import { MatchmakingEntry } from '../models/MatchmakingEntry.js';
import { User } from '../models/User.js';
import { createMatchedGame } from './gameService.js';

interface Waiter {
  userId: string;
  socketId: string;
  timeControlLabel: TimeControl['label'];
  joinedAtMs: number;
  offeredBot: boolean;
}

const activeWaiters = new Map<string, Waiter>();
let sweepHandle: ReturnType<typeof setInterval> | null = null;

function allowedRatingRange(elapsedMs: number): number {
  // Starts at ±150 and expands smoothly up to ±800
  return Math.min(800, 150 + Math.floor(elapsedMs / 3000) * 100);
}

export async function joinMatchQueue(params: {
  userId: string;
  socketId: string;
  timeControlLabel: TimeControl['label'];
  io: Server;
}): Promise<{ matchedPublicId?: string }> {
  const user = await User.findById(params.userId);
  if (!user) return {};

  const tc = TIME_CONTROL_MAP[params.timeControlLabel];
  const rating = user.ratings?.[tc.category]?.rating ?? 1500;
  const rd = user.ratings?.[tc.category]?.rd ?? 350;

  // Clean up any existing entry for this user first
  await MatchmakingEntry.deleteMany({ userId: user._id });

  const candidates = await MatchmakingEntry.find({
    timeControlLabel: params.timeControlLabel,
    userId: { $ne: user._id },
  }).sort({ joinedAt: 1 });

  const nowMs = Date.now();
  for (const cand of candidates) {
    const waitMs = nowMs - cand.joinedAt.getTime();
    const range = allowedRatingRange(waitMs);
    if (Math.abs(cand.rating - rating) <= range) {
      // Atomically remove candidate so two players cannot double-match it
      const removed = await MatchmakingEntry.findOneAndDelete({ _id: cand._id });
      if (!removed) continue;

      const oppUser = await User.findById(removed.userId);
      if (!oppUser) continue;

      activeWaiters.delete(removed.userId.toString());
      activeWaiters.delete(params.userId);

      const game = await createMatchedGame({
        playerA: user,
        playerB: oppUser,
        timeControlLabel: params.timeControlLabel,
        rated: true,
        mode: 'online_rated',
      });

      params.io.to(removed.socketId).emit('queue:matched', { publicId: game.publicId });
      params.io.to(params.socketId).emit('queue:matched', { publicId: game.publicId });
      return { matchedPublicId: game.publicId };
    }
  }

  await MatchmakingEntry.create({
    userId: user._id,
    socketId: params.socketId,
    timeControlLabel: params.timeControlLabel,
    category: tc.category,
    rating,
    rd,
    joinedAt: new Date(nowMs),
  });

  activeWaiters.set(params.userId, {
    userId: params.userId,
    socketId: params.socketId,
    timeControlLabel: params.timeControlLabel,
    joinedAtMs: nowMs,
    offeredBot: false,
  });

  params.io.to(params.socketId).emit('queue:waiting', {
    elapsedMs: 0,
    range: allowedRatingRange(0),
    timeControlLabel: params.timeControlLabel,
  });

  return {};
}

export async function leaveMatchQueue(userId: string): Promise<void> {
  activeWaiters.delete(userId);
  await MatchmakingEntry.deleteMany({ userId });
}

export function startMatchmakerSweeper(io: Server): void {
  if (sweepHandle) return;

  sweepHandle = setInterval(() => {
    void (async () => {
      const nowMs = Date.now();
      for (const [userId, waiter] of activeWaiters.entries()) {
        const elapsedMs = nowMs - waiter.joinedAtMs;
        const sock = io.sockets.sockets.get(waiter.socketId);
        if (!sock) {
          activeWaiters.delete(userId);
          await MatchmakingEntry.deleteMany({ userId });
          continue;
        }

        const range = allowedRatingRange(elapsedMs);
        sock.emit('queue:waiting', {
          elapsedMs,
          range,
          timeControlLabel: waiter.timeControlLabel,
        });

        // After 20 seconds, offer a clearly labelled bot opponent
        if (!waiter.offeredBot && elapsedMs >= BOT_OFFER_AFTER_MS) {
          waiter.offeredBot = true;
          const bot = getBotLevel(3);
          sock.emit('queue:bot_offer', {
            timeControlLabel: waiter.timeControlLabel,
            botLevel: bot.level,
            botName: `${bot.name} (Bot)`,
            approxRating: bot.approxRating,
          });
        }
      }
    })().catch((err) => {
      console.error('[matchmaker] sweep error:', err);
    });
  }, 2000);
  sweepHandle.unref();
}

export function stopMatchmakerSweeper(): void {
  if (sweepHandle) {
    clearInterval(sweepHandle);
    sweepHandle = null;
  }
}

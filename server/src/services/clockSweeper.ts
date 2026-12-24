import type { Server } from 'socket.io';
import { ABANDONMENT_TIMEOUT_MS, computeEffectiveClocks, type Color } from '@rookzen/shared';
import { Game } from '../models/Game.js';
import { finalizeGame, withGameLock } from './gameService.js';

let sweeperHandle: ReturnType<typeof setInterval> | null = null;

/**
 * Runs every second to enforce authoritative server-side timeouts and
 * 60-second abandonment forfeits even when clients close their tabs.
 */
export function startClockSweeper(io: Server): void {
  if (sweeperHandle) return;

  sweeperHandle = setInterval(() => {
    void (async () => {
      const nowMs = Date.now();
      const abandonCutoff = new Date(nowMs - ABANDONMENT_TIMEOUT_MS);

      const candidates = await Game.find({
        status: 'active',
        $or: [
          { plyCount: { $gte: 1 }, turnStartedAt: { $ne: null } },
          { 'white.isBot': false, 'white.connected': false, 'white.disconnectedAt': { $lte: abandonCutoff } },
          { 'black.isBot': false, 'black.connected': false, 'black.disconnectedAt': { $lte: abandonCutoff } },
        ],
      }).limit(100);

      for (const doc of candidates) {
        await withGameLock(doc.publicId, async () => {
          const game = await Game.findOne({ publicId: doc.publicId });
          if (!game || game.status !== 'active') return;

          // 1. Check clock timeout
          const effective = computeEffectiveClocks(
            {
              whiteTimeMs: game.whiteTimeMs,
              blackTimeMs: game.blackTimeMs,
              turn: game.turn as Color,
              turnStartedAtMs: game.turnStartedAt ? game.turnStartedAt.getTime() : null,
              incrementMs: game.timeControl.incrementMs,
              plyCount: game.plyCount,
              status: 'active',
            },
            nowMs,
          );

          if (effective.flagged) {
            game.whiteTimeMs = effective.whiteTimeMs;
            game.blackTimeMs = effective.blackTimeMs;
            await finalizeGame(game, effective.flagged === 'w' ? '0-1' : '1-0', 'timeout', io);
            return;
          }

          // 2. Check 60s abandonment timeout
          const whiteAbandoned =
            !game.white.isBot &&
            !game.white.connected &&
            game.white.disconnectedAt &&
            nowMs - game.white.disconnectedAt.getTime() >= ABANDONMENT_TIMEOUT_MS;
          const blackAbandoned =
            !game.black.isBot &&
            !game.black.connected &&
            game.black.disconnectedAt &&
            nowMs - game.black.disconnectedAt.getTime() >= ABANDONMENT_TIMEOUT_MS;

          if (whiteAbandoned || blackAbandoned) {
            if (game.plyCount < 2) {
              await finalizeGame(game, '*', 'abort', io);
            } else {
              await finalizeGame(game, whiteAbandoned ? '0-1' : '1-0', 'abandonment', io);
            }
          }
        });
      }
    })().catch((err) => {
      console.error('[clockSweeper] error:', err);
    });
  }, 1000);
  sweeperHandle.unref();
}

export function stopClockSweeper(): void {
  if (sweeperHandle) {
    clearInterval(sweeperHandle);
    sweeperHandle = null;
  }
}

import crypto from 'node:crypto';
import { Chess } from 'chess.js';
import type { Server } from 'socket.io';
import {
  ABANDONMENT_TIMEOUT_MS,
  STARTING_FEN,
  TIME_CONTROL_MAP,
  applyMoveToClock,
  computeEffectiveClocks,
  detectDrawOrMate,
  formatPgnWithHeaders,
  getBotLevel,
  type ChatMessageDTO,
  type Color,
  type GameMode,
  type GameMoveRecord,
  type GameResult,
  type GameSnapshot,
  type GameTermination,
  type PromotionPiece,
  type TimeControl,
} from '@rookzen/shared';
import { Game, type GameDoc } from '../models/Game.js';
import { Move } from '../models/Move.js';
import { ChatMessage } from '../models/ChatMessage.js';
import type { UserDoc } from '../models/User.js';
import { applyGameRatingsOnce } from './ratingService.js';
import { chooseServerBotMove } from './botService.js';
import { HttpError } from '../middleware/error.js';

// Per-game in-process mutex so moves, resignations, timeouts, and draws execute strictly sequentially
const gameLocks = new Map<string, Promise<unknown>>();

export async function withGameLock<T>(publicId: string, fn: () => Promise<T>): Promise<T> {
  const prev = gameLocks.get(publicId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  gameLocks.set(publicId, prev.then(() => current));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (gameLocks.get(publicId) === current) {
      gameLocks.delete(publicId);
    }
  }
}

function generatePublicId(): string {
  return crypto.randomBytes(6).toString('base64url');
}

function generateInviteCode(): string {
  return crypto.randomBytes(4).toString('base64url');
}

export function getPlayerColor(game: GameDoc, userId: string): Color | null {
  if (game.white.userId && game.white.userId.toString() === userId) return 'w';
  if (game.black.userId && game.black.userId.toString() === userId) return 'b';
  return null;
}

export function computeAbandonDeadlineMs(game: GameDoc): number | null {
  if (game.status !== 'active') return null;
  const deadlines: number[] = [];
  if (!game.white.isBot && !game.white.connected && game.white.disconnectedAt) {
    deadlines.push(game.white.disconnectedAt.getTime() + ABANDONMENT_TIMEOUT_MS);
  }
  if (!game.black.isBot && !game.black.connected && game.black.disconnectedAt) {
    deadlines.push(game.black.disconnectedAt.getTime() + ABANDONMENT_TIMEOUT_MS);
  }
  if (deadlines.length === 0) return null;
  return Math.min(...deadlines);
}

export function toGameSnapshot(
  game: GameDoc,
  options?: {
    moves?: GameMoveRecord[];
    chat?: ChatMessageDTO[];
  },
): GameSnapshot {
  const nowMs = Date.now();
  const effective = computeEffectiveClocks(
    {
      whiteTimeMs: game.whiteTimeMs,
      blackTimeMs: game.blackTimeMs,
      turn: game.turn as Color,
      turnStartedAtMs: game.turnStartedAt ? game.turnStartedAt.getTime() : null,
      incrementMs: game.timeControl.incrementMs,
      plyCount: game.plyCount,
      status: game.status as GameSnapshot['status'],
    },
    nowMs,
  );

  return {
    publicId: game.publicId,
    inviteCode: game.inviteCode ?? null,
    mode: game.mode as GameMode,
    timeControl: {
      label: game.timeControl.label as TimeControl['label'],
      initialMs: game.timeControl.initialMs,
      incrementMs: game.timeControl.incrementMs,
      category: game.timeControl.category as TimeControl['category'],
      name: game.timeControl.name,
    },
    status: game.status as GameSnapshot['status'],
    white: {
      userId: game.white.userId ? game.white.userId.toString() : null,
      handle: game.white.handle,
      displayName: game.white.displayName,
      avatarUrl: game.white.avatarUrl ?? null,
      ratingBefore: game.white.ratingBefore,
      ratingAfter: game.white.ratingAfter ?? null,
      ratingDelta: game.white.ratingDelta ?? null,
      isBot: game.white.isBot,
      botLevel: game.white.botLevel ?? null,
      connected: game.white.isBot ? true : game.white.connected,
      disconnectedAt: game.white.disconnectedAt ? game.white.disconnectedAt.toISOString() : null,
    },
    black: {
      userId: game.black.userId ? game.black.userId.toString() : null,
      handle: game.black.handle,
      displayName: game.black.displayName,
      avatarUrl: game.black.avatarUrl ?? null,
      ratingBefore: game.black.ratingBefore,
      ratingAfter: game.black.ratingAfter ?? null,
      ratingDelta: game.black.ratingDelta ?? null,
      isBot: game.black.isBot,
      botLevel: game.black.botLevel ?? null,
      connected: game.black.isBot ? true : game.black.connected,
      disconnectedAt: game.black.disconnectedAt ? game.black.disconnectedAt.toISOString() : null,
    },
    creatorColorPref: game.creatorColorPref as GameSnapshot['creatorColorPref'],
    fen: game.fen,
    pgn: game.pgn ?? '',
    turn: game.turn as Color,
    plyCount: game.plyCount,
    lastMove: game.lastMove
      ? {
          from: game.lastMove.from,
          to: game.lastMove.to,
          san: game.lastMove.san,
          uci: game.lastMove.uci,
        }
      : null,
    whiteTimeMs: effective.whiteTimeMs,
    blackTimeMs: effective.blackTimeMs,
    turnStartedAt: game.turnStartedAt ? game.turnStartedAt.toISOString() : null,
    drawOfferBy: (game.drawOfferBy as Color | null) ?? null,
    rematchOfferBy: (game.rematchOfferBy as Color | null) ?? null,
    nextGamePublicId: game.nextGamePublicId ?? null,
    result: (game.result as GameResult | null) ?? '*',
    termination: (game.termination as GameTermination | null) ?? null,
    rated: game.rated,
    botLevel: game.botLevel ?? null,
    createdAt: game.createdAt.toISOString(),
    startedAt: game.startedAt ? game.startedAt.toISOString() : null,
    endedAt: game.endedAt ? game.endedAt.toISOString() : null,
    serverNowMs: nowMs,
    abandonDeadlineMs: computeAbandonDeadlineMs(game),
    moves: options?.moves,
    chat: options?.chat,
  };
}

export async function loadFullGameSnapshot(publicId: string): Promise<GameSnapshot | null> {
  const game = await Game.findOne({ publicId });
  if (!game) return null;

  const [moveDocs, chatDocs] = await Promise.all([
    Move.find({ gameId: game._id }).sort({ ply: 1 }),
    ChatMessage.find({ gameId: game._id }).sort({ createdAt: 1 }).limit(200),
  ]);

  const moves: GameMoveRecord[] = moveDocs.map((m) => ({
    ply: m.ply,
    color: m.color as Color,
    uci: m.uci,
    san: m.san,
    fenAfter: m.fenAfter,
    timeLeftMs: m.timeLeftMs,
    playedAt: m.playedAt.toISOString(),
  }));

  const chat: ChatMessageDTO[] = chatDocs.map((c) => ({
    id: c._id.toString(),
    gameId: game.publicId,
    senderId: c.senderId.toString(),
    senderHandle: c.senderHandle,
    senderColor: c.senderColor as Color,
    text: c.text,
    flagged: c.flagged,
    createdAt: c.createdAt.toISOString(),
  }));

  return toGameSnapshot(game, { moves, chat });
}

export async function createInviteGame(params: {
  creator: UserDoc;
  timeControlLabel: TimeControl['label'];
  colorPref: 'white' | 'black' | 'random';
  rated?: boolean;
}): Promise<GameDoc> {
  const tc = TIME_CONTROL_MAP[params.timeControlLabel];
  const creatorIsWhite =
    params.colorPref === 'white'
      ? true
      : params.colorPref === 'black'
        ? false
        : Math.random() < 0.5;

  const rating = params.creator.ratings?.[tc.category]?.rating ?? 1500;
  const creatorSlot = {
    userId: params.creator._id,
    handle: params.creator.handle,
    displayName: params.creator.displayName,
    avatarUrl: params.creator.avatarUrl ?? null,
    ratingBefore: rating,
    isBot: false,
    botLevel: null,
    connected: false,
    disconnectedAt: null,
  };

  const emptySlot = {
    userId: null,
    handle: 'waiting',
    displayName: 'Waiting for opponent',
    avatarUrl: null,
    ratingBefore: 1500,
    isBot: false,
    botLevel: null,
    connected: false,
    disconnectedAt: null,
  };

  return Game.create({
    publicId: generatePublicId(),
    inviteCode: generateInviteCode(),
    mode: 'invite',
    timeControl: tc,
    status: 'waiting',
    white: creatorIsWhite ? creatorSlot : emptySlot,
    black: creatorIsWhite ? emptySlot : creatorSlot,
    creatorColorPref: params.colorPref,
    fen: STARTING_FEN,
    turn: 'w',
    plyCount: 0,
    whiteTimeMs: tc.initialMs,
    blackTimeMs: tc.initialMs,
    rated: params.rated ?? false,
    ratingsUpdated: false,
  });
}

export async function createMatchedGame(params: {
  playerA: UserDoc;
  playerB: UserDoc;
  timeControlLabel: TimeControl['label'];
  rated?: boolean;
  mode?: GameMode;
  swapSidesFromGame?: GameDoc;
}): Promise<GameDoc> {
  const tc = TIME_CONTROL_MAP[params.timeControlLabel];
  let whiteUser: UserDoc;
  let blackUser: UserDoc;

  if (params.swapSidesFromGame) {
    const prevWhiteId = params.swapSidesFromGame.white.userId?.toString();
    if (prevWhiteId === params.playerA._id.toString()) {
      whiteUser = params.playerB;
      blackUser = params.playerA;
    } else {
      whiteUser = params.playerA;
      blackUser = params.playerB;
    }
  } else {
    const aWhite = Math.random() < 0.5;
    whiteUser = aWhite ? params.playerA : params.playerB;
    blackUser = aWhite ? params.playerB : params.playerA;
  }

  return Game.create({
    publicId: generatePublicId(),
    mode: params.mode ?? 'online_rated',
    timeControl: tc,
    status: 'active',
    white: {
      userId: whiteUser._id,
      handle: whiteUser.handle,
      displayName: whiteUser.displayName,
      avatarUrl: whiteUser.avatarUrl ?? null,
      ratingBefore: whiteUser.ratings?.[tc.category]?.rating ?? 1500,
      isBot: false,
      botLevel: null,
      connected: true,
      disconnectedAt: null,
    },
    black: {
      userId: blackUser._id,
      handle: blackUser.handle,
      displayName: blackUser.displayName,
      avatarUrl: blackUser.avatarUrl ?? null,
      ratingBefore: blackUser.ratings?.[tc.category]?.rating ?? 1500,
      isBot: false,
      botLevel: null,
      connected: true,
      disconnectedAt: null,
    },
    creatorColorPref: 'random',
    fen: STARTING_FEN,
    turn: 'w',
    plyCount: 0,
    whiteTimeMs: tc.initialMs,
    blackTimeMs: tc.initialMs,
    turnStartedAt: null,
    rated: params.rated ?? true,
    ratingsUpdated: false,
    startedAt: new Date(),
  });
}

export async function createOnlineBotGame(params: {
  player: UserDoc;
  timeControlLabel: TimeControl['label'];
  botLevel?: number;
  colorPref?: 'white' | 'black' | 'random';
}): Promise<GameDoc> {
  const tc = TIME_CONTROL_MAP[params.timeControlLabel];
  const level = params.botLevel ?? 3;
  const bot = getBotLevel(level);
  const playerIsWhite =
    params.colorPref === 'white'
      ? true
      : params.colorPref === 'black'
        ? false
        : Math.random() < 0.5;

  const humanSlot = {
    userId: params.player._id,
    handle: params.player.handle,
    displayName: params.player.displayName,
    avatarUrl: params.player.avatarUrl ?? null,
    ratingBefore: params.player.ratings?.[tc.category]?.rating ?? 1500,
    isBot: false,
    botLevel: null,
    connected: true,
    disconnectedAt: null,
  };

  const botSlot = {
    userId: null,
    handle: `bot_${bot.name.toLowerCase()}`,
    displayName: `${bot.name} (Bot)`,
    avatarUrl: null,
    ratingBefore: bot.approxRating,
    isBot: true,
    botLevel: bot.level,
    connected: true,
    disconnectedAt: null,
  };

  return Game.create({
    publicId: generatePublicId(),
    mode: 'bot_online',
    timeControl: tc,
    status: 'active',
    white: playerIsWhite ? humanSlot : botSlot,
    black: playerIsWhite ? botSlot : humanSlot,
    creatorColorPref: params.colorPref ?? 'random',
    fen: STARTING_FEN,
    turn: 'w',
    plyCount: 0,
    whiteTimeMs: tc.initialMs,
    blackTimeMs: tc.initialMs,
    turnStartedAt: null,
    rated: false,
    ratingsUpdated: false,
    botLevel: bot.level,
    startedAt: new Date(),
  });
}

export async function joinInviteGame(inviteCode: string, joiner: UserDoc): Promise<GameDoc> {
  const existing = await Game.findOne({ inviteCode });
  if (!existing) {
    throw new HttpError(404, 'Invite link not found or expired', 'NOT_FOUND');
  }

  return withGameLock(existing.publicId, async () => {
    const game = await Game.findOne({ publicId: existing.publicId });
    if (!game) throw new HttpError(404, 'Game not found', 'NOT_FOUND');

    const myColor = getPlayerColor(game, joiner._id.toString());
    if (myColor) {
      return game; // Creator or already-joined player opening link again
    }

    if (game.status !== 'waiting') {
      throw new HttpError(409, 'This game already has two players', 'GAME_FULL');
    }

    const tc = TIME_CONTROL_MAP[game.timeControl.label as TimeControl['label']];
    const joinerSlot = {
      userId: joiner._id,
      handle: joiner.handle,
      displayName: joiner.displayName,
      avatarUrl: joiner.avatarUrl ?? null,
      ratingBefore: joiner.ratings?.[tc.category]?.rating ?? 1500,
      isBot: false,
      botLevel: null,
      connected: true,
      disconnectedAt: null,
    };

    if (!game.white.userId && !game.white.isBot) {
      game.white = joinerSlot as typeof game.white;
    } else if (!game.black.userId && !game.black.isBot) {
      game.black = joinerSlot as typeof game.black;
    } else {
      throw new HttpError(409, 'This game is full', 'GAME_FULL');
    }

    game.status = 'active';
    game.startedAt = new Date();
    await game.save();
    return game;
  });
}

async function rebuildPgn(game: GameDoc): Promise<string> {
  const moves = await Move.find({ gameId: game._id }).sort({ ply: 1 }).select('san');
  return formatPgnWithHeaders({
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

export async function finalizeGame(
  game: GameDoc,
  result: GameResult,
  termination: GameTermination,
  io?: Server,
): Promise<GameDoc> {
  if (game.status === 'finished' || game.status === 'aborted') {
    return game;
  }
  game.status = termination === 'abort' ? 'aborted' : 'finished';
  game.result = result;
  game.termination = termination;
  game.endedAt = new Date();
  game.turnStartedAt = null;
  game.drawOfferBy = null;
  game.pgn = await rebuildPgn(game);
  await game.save();

  if (game.status === 'finished') {
    const ratingUpdate = await applyGameRatingsOnce(game._id.toString());
    if (ratingUpdate.applied) {
      game.white.ratingAfter = ratingUpdate.whiteAfter;
      game.white.ratingDelta = ratingUpdate.whiteDelta;
      game.black.ratingAfter = ratingUpdate.blackAfter;
      game.black.ratingDelta = ratingUpdate.blackDelta;
    }
  }

  if (io) {
    const snapshot = toGameSnapshot(game);
    io.to(`game:${game.publicId}`).emit('game:over', snapshot);
  }

  return game;
}

export interface MakeMoveResult {
  ok: boolean;
  reason?: string;
  snapshot?: GameSnapshot;
  move?: GameMoveRecord;
}

export async function processMove(params: {
  publicId: string;
  userId: string | null;
  isBot?: boolean;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  clientPly?: number;
  io?: Server;
}): Promise<MakeMoveResult> {
  return withGameLock(params.publicId, async () => {
    const game = await Game.findOne({ publicId: params.publicId });
    if (!game) return { ok: false, reason: 'Game not found' };
    if (game.status !== 'active') return { ok: false, reason: 'Game is not active' };

    const turn = game.turn as Color;
    if (params.isBot) {
      const activeSlot = turn === 'w' ? game.white : game.black;
      if (!activeSlot.isBot) return { ok: false, reason: 'Not bot turn' };
    } else if (params.userId) {
      const myColor = getPlayerColor(game, params.userId);
      if (!myColor) return { ok: false, reason: 'You are not a player in this game' };
      if (myColor !== turn) return { ok: false, reason: 'It is not your turn' };
    } else {
      return { ok: false, reason: 'Unauthorized' };
    }

    if (typeof params.clientPly === 'number' && params.clientPly !== game.plyCount) {
      return { ok: false, reason: 'Board out of sync, refreshing state' };
    }

    const nowMs = Date.now();
    const clockResult = applyMoveToClock(
      {
        whiteTimeMs: game.whiteTimeMs,
        blackTimeMs: game.blackTimeMs,
        turn,
        turnStartedAtMs: game.turnStartedAt ? game.turnStartedAt.getTime() : null,
        incrementMs: game.timeControl.incrementMs,
        plyCount: game.plyCount,
        status: 'active',
      },
      nowMs,
    );

    if (clockResult.flagged) {
      game.whiteTimeMs = clockResult.whiteTimeMs;
      game.blackTimeMs = clockResult.blackTimeMs;
      const winner: GameResult = turn === 'w' ? '0-1' : '1-0';
      await finalizeGame(game, winner, 'timeout', params.io);
      return { ok: false, reason: 'Time expired', snapshot: toGameSnapshot(game) };
    }

    // Reconstruct full chess history so threefold repetition & 50-move rule are 100% accurate
    const priorMoves = await Move.find({ gameId: game._id }).sort({ ply: 1 }).select('san');
    const chess = new Chess();
    for (const pm of priorMoves) {
      chess.move(pm.san);
    }

    let applied;
    try {
      applied = chess.move({
        from: params.from,
        to: params.to,
        promotion: params.promotion,
      });
    } catch {
      return { ok: false, reason: 'Illegal move' };
    }

    if (!applied) return { ok: false, reason: 'Illegal move' };

    const nextPly = game.plyCount + 1;
    const fenAfter = chess.fen();
    const uci = `${applied.from}${applied.to}${applied.promotion ?? ''}`;
    const playedAt = new Date(nowMs);

    // Persist move document FIRST with unique (gameId, ply) constraint
    const moveDoc = await Move.create({
      gameId: game._id,
      ply: nextPly,
      color: turn,
      uci,
      san: applied.san,
      fenAfter,
      timeLeftMs: clockResult.timeLeftForMoverMs,
      playedAt,
    });

    game.fen = fenAfter;
    game.turn = chess.turn();
    game.plyCount = nextPly;
    game.lastMove = {
      from: applied.from,
      to: applied.to,
      san: applied.san,
      uci,
    };
    game.whiteTimeMs = clockResult.whiteTimeMs;
    game.blackTimeMs = clockResult.blackTimeMs;
    game.turnStartedAt = new Date(clockResult.nextTurnStartedAtMs);
    game.drawOfferBy = null; // Clear pending draw offer after a move

    const gameOver = detectDrawOrMate(chess);
    const moveRecord: GameMoveRecord = {
      ply: moveDoc.ply,
      color: moveDoc.color as Color,
      uci: moveDoc.uci,
      san: moveDoc.san,
      fenAfter: moveDoc.fenAfter,
      timeLeftMs: moveDoc.timeLeftMs,
      playedAt: moveDoc.playedAt.toISOString(),
    };

    if (gameOver) {
      await finalizeGame(game, gameOver.result, gameOver.termination, params.io);
    } else {
      await game.save();
    }

    const snapshot = toGameSnapshot(game);
    if (params.io) {
      params.io.to(`game:${game.publicId}`).emit('game:move', {
        move: moveRecord,
        snapshot,
      });
    }

    return { ok: true, snapshot, move: moveRecord };
  });
}

export function scheduleBotMoveIfNeeded(gamePublicId: string, io: Server): void {
  windowFreeTimeout(async () => {
    const game = await Game.findOne({ publicId: gamePublicId });
    if (!game || game.status !== 'active') return;
    const activeSlot = game.turn === 'w' ? game.white : game.black;
    if (!activeSlot.isBot) return;

    const choice = chooseServerBotMove(game.fen, activeSlot.botLevel ?? game.botLevel ?? 3);
    if (!choice) return;

    await processMove({
      publicId: gamePublicId,
      userId: null,
      isBot: true,
      from: choice.from,
      to: choice.to,
      promotion: choice.promotion as PromotionPiece | undefined,
      io,
    });
  }, 450);
}

function windowFreeTimeout(fn: () => Promise<void>, delayMs: number): void {
  setTimeout(() => {
    void fn().catch((err) => {
      console.error('[botService] Error executing bot move:', err);
    });
  }, delayMs).unref();
}

export async function resignGame(publicId: string, userId: string, io?: Server): Promise<GameSnapshot> {
  return withGameLock(publicId, async () => {
    const game = await Game.findOne({ publicId });
    if (!game) throw new HttpError(404, 'Game not found');
    if (game.status !== 'active') return toGameSnapshot(game);
    const myColor = getPlayerColor(game, userId);
    if (!myColor) throw new HttpError(403, 'Not a player in this game');
    const result: GameResult = myColor === 'w' ? '0-1' : '1-0';
    await finalizeGame(game, result, 'resignation', io);
    return toGameSnapshot(game);
  });
}

export async function abortGame(publicId: string, userId: string, io?: Server): Promise<GameSnapshot> {
  return withGameLock(publicId, async () => {
    const game = await Game.findOne({ publicId });
    if (!game) throw new HttpError(404, 'Game not found');
    const myColor = getPlayerColor(game, userId);
    if (!myColor) throw new HttpError(403, 'Not a player in this game');
    if (game.status !== 'waiting' && !(game.status === 'active' && game.plyCount < 2)) {
      throw new HttpError(400, 'Cannot abort after both players have moved');
    }
    await finalizeGame(game, '*', 'abort', io);
    return toGameSnapshot(game);
  });
}

import { Chess } from 'chess.js';
import {
  aggregateSideAccuracy,
  classifyMove,
  computeMoveAccuracy,
  emptyCounts,
  estimateGameRating,
  evalToWinPercent,
  type AnalyzedPly,
  type Color,
  type GameResult,
  type MatchAnalysisResult,
} from '@rookzen/shared';

interface EngineEval {
  cpWhite: number;
  mateWhite: number | null;
  bestMoveUci: string | null;
}

interface AnalyzeInput {
  fens: string[];
  movesSan: string[];
  movesUci?: string[];
  result: GameResult;
  whiteBaseRating: number;
  blackBaseRating: number;
  onProgress: (result: MatchAnalysisResult) => void;
  signal?: AbortSignal;
}

interface StockfishManifest {
  worker: string;
}

/**
 * Evaluates a completed game's full move history in real time using a single-threaded
 * Stockfish WASM Web Worker, streaming live updates after every ply.
 */
export async function analyzeMatchLive(input: AnalyzeInput): Promise<MatchAnalysisResult> {
  const { fens, movesSan, result, whiteBaseRating, blackBaseRating, onProgress, signal } = input;
  const totalPlies = movesSan.length;

  const whiteResultScore: 0 | 0.5 | 1 = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5;
  const blackResultScore: 0 | 0.5 | 1 = result === '0-1' ? 1 : result === '1-0' ? 0 : 0.5;

  const buildSnapshot = (plies: AnalyzedPly[], complete: boolean): MatchAnalysisResult => {
    const whiteCounts = emptyCounts();
    const blackCounts = emptyCounts();
    const whiteAccs: number[] = [];
    const blackAccs: number[] = [];

    for (const p of plies) {
      if (p.color === 'w') {
        whiteCounts[p.classification] += 1;
        whiteAccs.push(p.accuracy);
      } else {
        blackCounts[p.classification] += 1;
        blackAccs.push(p.accuracy);
      }
    }

    const whiteAcc = aggregateSideAccuracy(whiteAccs);
    const blackAcc = aggregateSideAccuracy(blackAccs);

    return {
      totalPlies,
      analyzedPlies: plies.length,
      complete,
      plies: [...plies],
      white: {
        accuracy: whiteAcc,
        gameRating: estimateGameRating({
          accuracy: whiteAcc,
          opponentRating: blackBaseRating,
          playerResultScore: whiteResultScore,
        }),
        counts: whiteCounts,
      },
      black: {
        accuracy: blackAcc,
        gameRating: estimateGameRating({
          accuracy: blackAcc,
          opponentRating: whiteBaseRating,
          playerResultScore: blackResultScore,
        }),
        counts: blackCounts,
      },
    };
  };

  if (totalPlies === 0) {
    const empty = buildSnapshot([], true);
    onProgress(empty);
    return empty;
  }

  // Reconstruct UCI strings accurately from SAN if not explicitly passed
  const movesUci: string[] = input.movesUci ?? [];
  if (movesUci.length !== totalPlies) {
    const replay = new Chess();
    movesUci.length = 0;
    for (const san of movesSan) {
      const m = replay.move(san);
      movesUci.push(`${m.from}${m.to}${m.promotion ?? ''}`);
    }
  }

  let worker: Worker | null = null;
  try {
    const res = await fetch('/stockfish/manifest.json');
    if (res.ok) {
      const manifest = (await res.json()) as StockfishManifest;
      worker = await spawnReadyWorker(manifest.worker);
    }
  } catch {
    worker = null;
  }

  const evals: EngineEval[] = [];
  const depth = totalPlies > 80 ? 7 : 9;
  const moveTimeMs = totalPlies > 80 ? 45 : 65;

  const evalFen = async (fen: string): Promise<EngineEval> => {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      const turn = chess.turn();
      return {
        cpWhite: turn === 'w' ? -1500 : 1500,
        mateWhite: turn === 'w' ? -1 : 1,
        bestMoveUci: null,
      };
    }
    if (chess.isDraw()) {
      return { cpWhite: 0, mateWhite: null, bestMoveUci: null };
    }
    if (worker) {
      return evaluateWithWorker(worker, fen, depth, moveTimeMs);
    }
    return staticMaterialEval(chess);
  };

  try {
    // Evaluate starting position (ply 0)
    const startEval = await evalFen(fens[0]);
    evals.push(startEval);

    const plies: AnalyzedPly[] = [];

    for (let i = 0; i < totalPlies; i += 1) {
      if (signal?.aborted) break;
      const beforeEval = evals[i];
      const afterFen = fens[i + 1];
      const afterEval = await evalFen(afterFen);
      evals.push(afterEval);

      const mover: Color = i % 2 === 0 ? 'w' : 'b';
      const winBeforeWhite = evalToWinPercent(beforeEval.cpWhite, beforeEval.mateWhite);
      const winAfterWhite = evalToWinPercent(afterEval.cpWhite, afterEval.mateWhite);

      const winBeforeForMover = mover === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
      const winAfterForMover = mover === 'w' ? winAfterWhite : 100 - winAfterWhite;
      const winLoss = Math.max(0, winBeforeForMover - winAfterForMover);

      const playedUci = movesUci[i];
      const isMate = afterEval.mateWhite !== null && (mover === 'w' ? afterEval.mateWhite > 0 : afterEval.mateWhite < 0);

      const classification = classifyMove({
        playedUci,
        bestMoveUci: beforeEval.bestMoveUci,
        winBeforeForMover,
        winAfterForMover,
        mateFound: isMate && (beforeEval.mateWhite === null),
      });

      const accuracy = computeMoveAccuracy(winLoss);

      plies.push({
        ply: i + 1,
        san: movesSan[i],
        uci: playedUci,
        color: mover,
        evalCpWhite: Math.max(-1200, Math.min(1200, afterEval.cpWhite)),
        mateWhite: afterEval.mateWhite,
        winWhite: winAfterWhite,
        accuracy,
        classification,
        bestMoveUci: beforeEval.bestMoveUci,
      });

      onProgress(buildSnapshot(plies, i === totalPlies - 1));
    }

    return buildSnapshot(plies, true);
  } finally {
    worker?.terminate();
  }
}

function spawnReadyWorker(url: string): Promise<Worker | null> {
  return new Promise((resolve) => {
    try {
      const worker = new Worker(url);
      const timeout = window.setTimeout(() => {
        worker.terminate();
        resolve(null);
      }, 8_000);

      worker.onmessage = (e: MessageEvent<string>) => {
        if (typeof e.data === 'string' && e.data.trim() === 'readyok') {
          window.clearTimeout(timeout);
          resolve(worker);
        }
      };
      worker.onerror = () => {
        window.clearTimeout(timeout);
        worker.terminate();
        resolve(null);
      };
      worker.postMessage('uci');
      worker.postMessage('isready');
    } catch {
      resolve(null);
    }
  });
}

function evaluateWithWorker(
  worker: Worker,
  fen: string,
  depth: number,
  moveTimeMs: number,
): Promise<EngineEval> {
  return new Promise((resolve) => {
    const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const sign = sideToMove === 'w' ? 1 : -1;
    let lastCp = 0;
    let lastMate: number | null = null;
    let bestMove: string | null = null;

    const timeout = window.setTimeout(() => {
      worker.postMessage('stop');
      resolve({ cpWhite: lastCp, mateWhite: lastMate, bestMoveUci: bestMove });
    }, 1500);

    worker.onmessage = (e: MessageEvent<string>) => {
      const line = typeof e.data === 'string' ? e.data.trim() : '';
      if (!line) return;

      if (line.startsWith('info ') && line.includes(' score ')) {
        const cpMatch = line.match(/\bscore cp (-?\d+)/);
        const mateMatch = line.match(/\bscore mate (-?\d+)/);
        if (mateMatch) {
          const m = Number(mateMatch[1]) * sign;
          lastMate = m;
          lastCp = m > 0 ? 1500 : -1500;
        } else if (cpMatch) {
          lastMate = null;
          lastCp = Number(cpMatch[1]) * sign;
        }
      } else if (line.startsWith('bestmove')) {
        window.clearTimeout(timeout);
        const parts = line.split(/\s+/);
        bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
        resolve({ cpWhite: lastCp, mateWhite: lastMate, bestMoveUci: bestMove });
      }
    };

    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth} movetime ${moveTimeMs}`);
  });
}

function staticMaterialEval(chess: Chess): EngineEval {
  const vals: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  let cpWhite = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      cpWhite += sq.color === 'w' ? vals[sq.type] ?? 0 : -(vals[sq.type] ?? 0);
    }
  }
  return { cpWhite, mateWhite: null, bestMoveUci: null };
}

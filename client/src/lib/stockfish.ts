import { Chess } from 'chess.js';
import { getBotLevel } from '@rookzen/shared';

interface StockfishManifest {
  worker: string;
  wasm: string | null;
  license: string;
}

/**
 * Single-threaded Stockfish WASM Web Worker controller.
 * Uses the lite-single build so no COOP/COEP headers are required.
 */
export class StockfishEngine {
  private worker: Worker | null = null;
  private ready = false;
  private initPromise: Promise<void> | null = null;
  private pendingResolve: ((uci: string | null) => void) | null = null;
  private workerUrl: string | null = null;
  private disposed = false;

  async init(): Promise<void> {
    if (this.ready && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const res = await fetch('/stockfish/manifest.json');
        if (!res.ok) {
          throw new Error('Stockfish manifest missing');
        }
        const manifest = (await res.json()) as StockfishManifest;
        this.workerUrl = manifest.worker;
      } catch (err) {
        console.warn('[Stockfish] Failed to fetch manifest, bot will use fallback selector', err);
        this.initPromise = null;
        return;
      }

      if (this.disposed || !this.workerUrl) return;

      await new Promise<void>((resolve) => {
        try {
          const worker = new Worker(this.workerUrl!);
          this.worker = worker;

          const timeout = window.setTimeout(() => {
            if (!this.ready) {
              console.warn('[Stockfish] Init timed out, continuing with fallback.');
              resolve();
            }
          }, 12_000);

          worker.onmessage = (event: MessageEvent<string>) => {
            const line = typeof event.data === 'string' ? event.data.trim() : '';
            if (!line) return;

            if (line === 'readyok') {
              this.ready = true;
              window.clearTimeout(timeout);
              resolve();
              return;
            }

            if (line.startsWith('bestmove')) {
              const parts = line.split(/\s+/);
              const best = parts[1];
              const cb = this.pendingResolve;
              this.pendingResolve = null;
              if (cb) {
                cb(best && best !== '(none)' ? best : null);
              }
            }
          };

          worker.onerror = (err) => {
            console.warn('[Stockfish] Worker error:', err.message);
            window.clearTimeout(timeout);
            const cb = this.pendingResolve;
            this.pendingResolve = null;
            if (cb) cb(null);
            resolve();
          };

          worker.postMessage('uci');
          worker.postMessage('isready');
        } catch (err) {
          console.warn('[Stockfish] Could not spawn worker:', err);
          resolve();
        }
      });
    })();

    return this.initPromise;
  }

  async chooseMove(fen: string, level: number): Promise<{ from: string; to: string; promotion?: string } | null> {
    const bot = getBotLevel(level);
    const chess = new Chess(fen);
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) return null;

    // Gentle human-like blunder rate for lower levels
    if (bot.randomness > 0 && Math.random() < bot.randomness) {
      const pick = legal[Math.floor(Math.random() * legal.length)];
      return { from: pick.from, to: pick.to, promotion: pick.promotion };
    }

    await this.init();

    if (!this.worker || !this.ready) {
      // Tactical heuristic fallback if WASM fails to load (never stalls game!)
      return heuristicMove(chess);
    }

    this.cancel();

    const uci = await new Promise<string | null>((resolve) => {
      const timeout = window.setTimeout(() => {
        if (this.pendingResolve) {
          this.pendingResolve = null;
          this.worker?.postMessage('stop');
          resolve(null);
        }
      }, Math.max(4_000, bot.moveTimeMs * 4));

      this.pendingResolve = (move) => {
        window.clearTimeout(timeout);
        resolve(move);
      };

      this.worker!.postMessage(`setoption name Skill Level value ${bot.skillLevel}`);
      this.worker!.postMessage(`position fen ${fen}`);
      this.worker!.postMessage(`go depth ${bot.depth} movetime ${bot.moveTimeMs}`);
    });

    if (!uci || uci.length < 4) {
      return heuristicMove(chess);
    }

    return {
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    };
  }

  cancel(): void {
    if (this.worker && this.pendingResolve) {
      this.pendingResolve = null;
      this.worker.postMessage('stop');
    }
  }

  dispose(): void {
    this.disposed = true;
    this.cancel();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this.initPromise = null;
  }
}

function heuristicMove(chess: Chess): { from: string; to: string; promotion?: string } | null {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;
  const pieceValue: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let best = moves[0];
  let bestScore = -999;

  for (const m of moves) {
    let score = Math.random() * 0.4;
    if (m.captured) score += (pieceValue[m.captured] ?? 1) * 3;
    if (m.promotion) score += 8;
    if (m.san.includes('#')) score += 1000;
    else if (m.san.includes('+')) score += 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }

  return { from: best.from, to: best.to, promotion: best.promotion };
}

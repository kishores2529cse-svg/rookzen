import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Cpu,
  Download,
  Flag,
  FlipVertical2,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  BOT_LEVELS,
  STARTING_FEN,
  TIME_CONTROLS,
  applyMoveToClock,
  computeCapturedPieces,
  computeEffectiveClocks,
  detectDrawOrMate,
  formatPgnWithHeaders,
  formatTermination,
  getBotLevel,
  type Color,
  type GameResult,
  type GameTermination,
  type MatchAnalysisResult,
  type Orientation,
  type PromotionPiece,
  type TimeControl,
} from '@rookzen/shared';
import { ChessBoardView, type Premove } from '../components/chess/ChessBoardView';
import { PlayerBar } from '../components/chess/PlayerBar';
import { MoveList } from '../components/chess/MoveList';
import { MatchSummaryModal } from '../components/chess/MatchSummaryModal';
import { ReviewBanner } from '../components/chess/ReviewBanner';
import { StockfishEngine } from '../lib/stockfish';
import { analyzeMatchLive } from '../lib/matchAnalyzer';
import { playChessSound } from '../lib/sound';
import { downloadTextFile } from '../lib/pgn';
import { usePrefsStore } from '../stores/usePrefsStore';

type OpponentMode = 'computer' | 'local';

interface LocalEndState {
  result: GameResult;
  termination: GameTermination;
}

export function PlayPage() {
  const soundEnabled = usePrefsStore((s) => s.soundEnabled);
  const showCoordinates = usePrefsStore((s) => s.showCoordinates);
  const premovesEnabled = usePrefsStore((s) => s.premovesEnabled);

  const [mode, setMode] = useState<OpponentMode>('computer');
  const [botLevel, setBotLevel] = useState<number>(3);
  const [playerSideChoice, setPlayerSideChoice] = useState<'white' | 'black' | 'random'>('white');
  const [selectedTc, setSelectedTc] = useState<TimeControl['label']>('5+0');
  const [useClock, setUseClock] = useState<boolean>(true);

  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [orientation, setOrientation] = useState<Orientation>('white');
  const [gameStarted, setGameStarted] = useState<boolean>(true);
  const [thinking, setThinking] = useState<boolean>(false);

  const chessRef = useRef(new Chess());
  const engineRef = useRef<StockfishEngine | null>(null);
  const [fen, setFen] = useState<string>(STARTING_FEN);
  const [movesSan, setMovesSan] = useState<string[]>([]);
  const [fens, setFens] = useState<string[]>([STARTING_FEN]);
  const [lastMoves, setLastMoves] = useState<
    Array<{ from: string; to: string; captured?: boolean } | null>
  >([null]);
  const [viewPly, setViewPly] = useState<number>(0);
  const [endState, setEndState] = useState<LocalEndState | null>(null);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [summaryOpen, setSummaryOpen] = useState<boolean>(false);
  const [reviewMode, setReviewMode] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<MatchAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const analysisAbortRef = useRef<AbortController | null>(null);

  const tc = useMemo(
    () => TIME_CONTROLS.find((t) => t.label === selectedTc) ?? TIME_CONTROLS[2],
    [selectedTc],
  );

  // Clock state stored as authoritative base + turnStartedAt
  const [clockBase, setClockBase] = useState({
    whiteTimeMs: tc.initialMs,
    blackTimeMs: tc.initialMs,
    turnStartedAtMs: null as number | null,
  });
  const [displayClocks, setDisplayClocks] = useState({
    whiteTimeMs: tc.initialMs,
    blackTimeMs: tc.initialMs,
  });
  const lastTickSecRef = useRef<number>(-1);

  useEffect(() => {
    document.title = 'Play vs Computer — RookZen';
  }, []);

  useEffect(() => {
    const engine = new StockfishEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const currentBot = useMemo(() => getBotLevel(botLevel), [botLevel]);
  const isViewingHistory = viewPly < movesSan.length;
  const displayedFen = fens[viewPly] ?? fen;
  const displayedLastMove = lastMoves[viewPly] ?? null;

  const captured = useMemo(() => computeCapturedPieces(displayedFen), [displayedFen]);

  const finishGame = useCallback(
    (result: GameResult, termination: GameTermination) => {
      engineRef.current?.cancel();
      setThinking(false);
      setPremove(null);
      setEndState({ result, termination });
      setSummaryOpen(true);
      const won =
        mode === 'local'
          ? result === '1-0' || result === '0-1'
          : (playerColor === 'w' && result === '1-0') ||
            (playerColor === 'b' && result === '0-1');
      playChessSound(won ? 'win' : 'gameEnd', soundEnabled);
    },
    [soundEnabled, mode, playerColor],
  );

  // Trigger real-time Stockfish WASM match review as soon as game ends
  useEffect(() => {
    if (!endState) {
      analysisAbortRef.current?.abort();
      setAnalysis(null);
      setAnalyzing(false);
      setReviewMode(false);
      return;
    }
    if (movesSan.length === 0) return;

    const controller = new AbortController();
    analysisAbortRef.current = controller;
    setAnalyzing(true);

    const whiteRating =
      mode === 'computer' && playerColor === 'b' ? currentBot.approxRating : 1200;
    const blackRating =
      mode === 'computer' && playerColor === 'w' ? currentBot.approxRating : 1200;

    void analyzeMatchLive({
      fens,
      movesSan,
      result: endState.result,
      whiteBaseRating: whiteRating,
      blackBaseRating: blackRating,
      signal: controller.signal,
      onProgress: (partial) => {
        if (!controller.signal.aborted) {
          setAnalysis(partial);
        }
      },
    })
      .then((final) => {
        if (!controller.signal.aborted) {
          setAnalysis(final);
          setAnalyzing(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAnalyzing(false);
        }
      });

    return () => {
      controller.abort();
    };
    // Run once when endState becomes set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endState]);

  const executeMove = useCallback(
    (move: { from: string; to: string; promotion?: PromotionPiece }): boolean => {
      if (endState) return false;
      const chess = chessRef.current;
      const plyBefore = chess.history().length;
      const turnBefore = chess.turn();

      let applied;
      try {
        applied = chess.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion,
        });
      } catch {
        return false;
      }
      if (!applied) return false;

      if (useClock) {
        const now = Date.now();
        const updated = applyMoveToClock(
          {
            whiteTimeMs: clockBase.whiteTimeMs,
            blackTimeMs: clockBase.blackTimeMs,
            turn: turnBefore,
            turnStartedAtMs: clockBase.turnStartedAtMs,
            incrementMs: tc.incrementMs,
            plyCount: plyBefore,
            status: 'active',
          },
          now,
        );
        if (updated.flagged) {
          setClockBase({
            whiteTimeMs: updated.whiteTimeMs,
            blackTimeMs: updated.blackTimeMs,
            turnStartedAtMs: null,
          });
          setDisplayClocks({
            whiteTimeMs: updated.whiteTimeMs,
            blackTimeMs: updated.blackTimeMs,
          });
          chess.undo();
          finishGame(turnBefore === 'w' ? '0-1' : '1-0', 'timeout');
          return false;
        }
        setClockBase({
          whiteTimeMs: updated.whiteTimeMs,
          blackTimeMs: updated.blackTimeMs,
          turnStartedAtMs: updated.nextTurnStartedAtMs,
        });
        setDisplayClocks({
          whiteTimeMs: updated.whiteTimeMs,
          blackTimeMs: updated.blackTimeMs,
        });
      }

      const nextFen = chess.fen();
      const nextPly = plyBefore + 1;
      setFen(nextFen);
      setMovesSan((prev) => [...prev, applied.san]);
      setFens((prev) => [...prev, nextFen]);
      setLastMoves((prev) => [
        ...prev,
        {
          from: applied.from,
          to: applied.to,
          captured: Boolean(applied.captured) || applied.isEnPassant(),
        },
      ]);
      setViewPly(nextPly);

      const gameOver = detectDrawOrMate(chess);
      if (gameOver) {
        finishGame(gameOver.result, gameOver.termination);
      } else if (chess.inCheck()) {
        playChessSound('check', soundEnabled);
      } else if (applied.isKingsideCastle() || applied.isQueensideCastle()) {
        playChessSound('castle', soundEnabled);
      } else if (applied.captured || applied.isEnPassant()) {
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('move', soundEnabled);
      }

      return true;
    },
    [endState, useClock, clockBase, tc.incrementMs, soundEnabled, finishGame],
  );

  // Clock ticker loop
  useEffect(() => {
    if (!useClock || !gameStarted || endState || movesSan.length === 0 || clockBase.turnStartedAtMs === null) {
      return;
    }

    const id = window.setInterval(() => {
      const turn = chessRef.current.turn();
      const eff = computeEffectiveClocks(
        {
          whiteTimeMs: clockBase.whiteTimeMs,
          blackTimeMs: clockBase.blackTimeMs,
          turn,
          turnStartedAtMs: clockBase.turnStartedAtMs,
          incrementMs: tc.incrementMs,
          plyCount: movesSan.length,
          status: 'active',
        },
        Date.now(),
      );
      setDisplayClocks({ whiteTimeMs: eff.whiteTimeMs, blackTimeMs: eff.blackTimeMs });

      const activeMs = turn === 'w' ? eff.whiteTimeMs : eff.blackTimeMs;
      if (activeMs > 0 && activeMs <= 10_000) {
        const sec = Math.floor(activeMs / 1000);
        if (sec !== lastTickSecRef.current) {
          lastTickSecRef.current = sec;
          playChessSound('tick', soundEnabled);
        }
      }

      if (eff.flagged) {
        window.clearInterval(id);
        finishGame(eff.flagged === 'w' ? '0-1' : '1-0', 'timeout');
      }
    }, 100);

    return () => window.clearInterval(id);
  }, [useClock, gameStarted, endState, movesSan.length, clockBase, tc.incrementMs, soundEnabled, finishGame]);

  // Execute queued premove as soon as it becomes the player's turn
  useEffect(() => {
    if (
      mode !== 'computer' ||
      !premove ||
      endState ||
      chessRef.current.turn() !== playerColor
    ) {
      return;
    }
    const pm = premove;
    setPremove(null);
    const id = window.setTimeout(() => {
      executeMove(pm);
    }, 40);
    return () => window.clearTimeout(id);
  }, [fen, mode, premove, endState, playerColor, executeMove]);

  // Trigger Stockfish move when it's the bot's turn
  useEffect(() => {
    if (mode !== 'computer' || !gameStarted || endState) return;
    if (chessRef.current.turn() === playerColor) return;

    let cancelled = false;
    setThinking(true);
    const currentFen = chessRef.current.fen();

    const timer = window.setTimeout(async () => {
      const choice = await engineRef.current?.chooseMove(currentFen, botLevel);
      if (cancelled || !choice) {
        if (!cancelled) setThinking(false);
        return;
      }
      setThinking(false);
      executeMove({
        from: choice.from,
        to: choice.to,
        promotion: choice.promotion as PromotionPiece | undefined,
      });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setThinking(false);
    };
  }, [fen, mode, gameStarted, endState, playerColor, botLevel, executeMove]);

  // Keyboard arrow navigation for move history
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') setViewPly((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setViewPly((p) => Math.min(movesSan.length, p + 1));
      else if (e.key === 'ArrowUp') setViewPly(0);
      else if (e.key === 'ArrowDown') setViewPly(movesSan.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [movesSan.length]);

  const startNewGame = useCallback(
    (overrideTc?: TimeControl) => {
      const targetTc = overrideTc ?? tc;
      engineRef.current?.cancel();
      chessRef.current.reset();
      const chosenColor: Color =
        playerSideChoice === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : playerSideChoice === 'white'
            ? 'w'
            : 'b';

      setPlayerColor(chosenColor);
      setOrientation(chosenColor === 'w' ? 'white' : 'black');
      setFen(STARTING_FEN);
      setMovesSan([]);
      setFens([STARTING_FEN]);
      setLastMoves([null]);
      setViewPly(0);
      setEndState(null);
      setPremove(null);
      setThinking(false);
      setClockBase({
        whiteTimeMs: targetTc.initialMs,
        blackTimeMs: targetTc.initialMs,
        turnStartedAtMs: null,
      });
      setDisplayClocks({
        whiteTimeMs: targetTc.initialMs,
        blackTimeMs: targetTc.initialMs,
      });
      lastTickSecRef.current = -1;
      setGameStarted(true);
      playChessSound('start', soundEnabled);
    },
    [tc, playerSideChoice, soundEnabled],
  );

  const handleDownloadPgn = () => {
    const pgn = formatPgnWithHeaders({
      whiteName:
        mode === 'computer' && playerColor === 'b'
          ? `${currentBot.name} (Bot)`
          : 'You',
      blackName:
        mode === 'computer' && playerColor === 'w'
          ? `${currentBot.name} (Bot)`
          : mode === 'computer'
            ? 'You'
            : 'Player 2',
      whiteRating:
        mode === 'computer' && playerColor === 'b' ? currentBot.approxRating : undefined,
      blackRating:
        mode === 'computer' && playerColor === 'w' ? currentBot.approxRating : undefined,
      result: endState?.result ?? '*',
      timeControlLabel: tc.label,
      initialSeconds: Math.round(tc.initialMs / 1000),
      incrementSeconds: Math.round(tc.incrementMs / 1000),
      movesSan,
      termination: endState?.termination ?? null,
    });
    downloadTextFile(`rookzen-${mode}-${Date.now()}.pgn`, pgn);
  };

  const turn = chessRef.current.turn();
  const topColor: Color = orientation === 'white' ? 'b' : 'w';
  const bottomColor: Color = orientation === 'white' ? 'w' : 'b';

  const getPlayerInfo = (color: Color) => {
    const isBotSlot = mode === 'computer' && color !== playerColor;
    return {
      name: isBotSlot
        ? currentBot.name
        : mode === 'local'
          ? color === 'w'
            ? 'White'
            : 'Black'
          : 'You',
      rating: isBotSlot ? currentBot.approxRating : null,
      isBot: isBotSlot,
      subtitle: isBotSlot && thinking ? 'Thinking…' : undefined,
      capturedPieces: color === 'w' ? captured.whiteCaptured : captured.blackCaptured,
      materialAdvantage:
        color === 'w'
          ? Math.max(0, captured.materialDiff)
          : Math.max(0, -captured.materialDiff),
      capturedColor: (color === 'w' ? 'b' : 'w') as Color,
      timeMs: useClock
        ? color === 'w'
          ? displayClocks.whiteTimeMs
          : displayClocks.blackTimeMs
        : null,
      clockActive: useClock && !endState && movesSan.length > 0 && turn === color,
    };
  };

  const top = getPlayerInfo(topColor);
  const bottom = getPlayerInfo(bottomColor);

  const playableColor: Color | 'both' | null = endState
    ? null
    : mode === 'local'
      ? 'both'
      : playerColor;

  const reviewArrows = useMemo(() => {
    if (!reviewMode || !analysis || viewPly <= 0) return [];
    const plyInfo = analysis.plies[viewPly - 1];
    if (
      !plyInfo ||
      plyInfo.classification === 'best' ||
      plyInfo.classification === 'great' ||
      !plyInfo.bestMoveUci ||
      plyInfo.bestMoveUci.length < 4 ||
      plyInfo.bestMoveUci === plyInfo.uci
    ) {
      return [];
    }
    return [
      {
        startSquare: plyInfo.bestMoveUci.slice(0, 2),
        endSquare: plyInfo.bestMoveUci.slice(2, 4),
        color: 'rgba(76, 140, 105, 0.85)',
      },
    ];
  }, [reviewMode, analysis, viewPly]);

  const startReview = () => {
    setSummaryOpen(false);
    setReviewMode(true);
    setViewPly(movesSan.length > 0 ? 1 : 0);
  };

  return (
    <main className="mx-auto max-w-[1280px] px-3 sm:px-6 py-2 sm:py-3 lg:py-4">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_400px] gap-3 lg:gap-6 items-start">
        <div className="mx-auto w-[min(100%,700px,calc(100dvh-204px))]">
          <PlayerBar {...top} />

          <div className="relative">
            <ChessBoardView
              fen={displayedFen}
              orientation={orientation}
              playableColor={playableColor}
              lastMove={displayedLastMove}
              showCoordinates={showCoordinates}
              premovesEnabled={premovesEnabled && mode === 'computer'}
              premove={premove}
              onPremoveChange={setPremove}
              onMove={executeMove}
              isViewingHistory={isViewingHistory}
              arrows={reviewArrows}
              boardId="play-board"
            />
          </div>

          <PlayerBar {...bottom} />

          {reviewMode && analysis && (
            <ReviewBanner
              analysis={analysis}
              viewPly={viewPly}
              onSelectPly={setViewPly}
              onOpenSummary={() => setSummaryOpen(true)}
              onExitReview={() => {
                setReviewMode(false);
                setViewPly(movesSan.length);
              }}
            />
          )}

          {isViewingHistory && (
            <div className="mt-1 flex items-center justify-between rounded-[8px] border border-line bg-card px-3 py-1.5 text-xs text-ink-2">
              <span>Viewing move {viewPly} of {movesSan.length}</span>
              <button
                type="button"
                onClick={() => setViewPly(movesSan.length)}
                className="font-medium text-accent hover:underline"
              >
                Return to live
              </button>
            </div>
          )}
        </div>

        <aside className="rz-card flex flex-col overflow-hidden lg:sticky lg:top-[72px] lg:h-[min(calc(100dvh-96px),812px)]">
          <div className="h-[2px] w-full bg-gradient-to-r from-accent/70 via-gold/60 to-accent/70 shrink-0" />

          <div className="border-b border-line p-4 space-y-3.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h1 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">
                  {mode === 'computer' ? 'Play vs computer' : 'Pass and play'}
                </h1>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Offline ready
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-[10px] bg-deep p-1 border border-line">
              <button
                type="button"
                onClick={() => setMode('computer')}
                className={[
                  'inline-flex items-center justify-center gap-1.5 rounded-[7px] py-2 text-xs font-medium transition-all',
                  mode === 'computer'
                    ? 'bg-raised text-ink border border-line-strong/70 shadow-xs'
                    : 'text-ink-3 hover:text-ink-2 border border-transparent',
                ].join(' ')}
              >
                <Cpu className="w-3.5 h-3.5" strokeWidth={1.75} />
                Computer
              </button>
              <button
                type="button"
                onClick={() => setMode('local')}
                className={[
                  'inline-flex items-center justify-center gap-1.5 rounded-[7px] py-2 text-xs font-medium transition-all',
                  mode === 'local'
                    ? 'bg-raised text-ink border border-line-strong/70 shadow-xs'
                    : 'text-ink-3 hover:text-ink-2 border border-transparent',
                ].join(' ')}
              >
                <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                Local board
              </button>
            </div>

            {mode === 'computer' && (
              <div className="rounded-[11px] border border-line bg-deep/80 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-[9px] border border-accent/35 bg-accent-soft text-accent font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                      {currentBot.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">
                        {currentBot.name}{' '}
                        <span className="font-normal text-ink-3">· Level {botLevel}</span>
                      </p>
                      <p className="text-[11px] text-ink-3 truncate">{currentBot.description}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-[7px] border border-line-strong bg-raised px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-gold">
                    {currentBot.approxRating}
                  </span>
                </div>

                <div className="grid grid-cols-6 gap-1.5">
                  {BOT_LEVELS.map((b) => (
                    <button
                      key={b.level}
                      type="button"
                      onClick={() => setBotLevel(b.level)}
                      aria-label={`Level ${b.level}: ${b.name} (${b.approxRating})`}
                      className={[
                        'rounded-[7px] py-1.5 font-mono text-xs border transition-all',
                        botLevel === b.level
                          ? 'bg-accent border-accent text-accent-ink font-semibold shadow-[0_4px_12px_-4px_rgba(24,185,120,0.6)]'
                          : 'bg-card border-line text-ink-2 hover:border-line-strong hover:bg-raised hover:text-ink',
                      ].join(' ')}
                    >
                      {b.level}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 flex-wrap">
                  {TIME_CONTROLS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setSelectedTc(item.label);
                        if (movesSan.length === 0) {
                          setClockBase({
                            whiteTimeMs: item.initialMs,
                            blackTimeMs: item.initialMs,
                            turnStartedAtMs: null,
                          });
                          setDisplayClocks({
                            whiteTimeMs: item.initialMs,
                            blackTimeMs: item.initialMs,
                          });
                        }
                      }}
                      className={[
                        'rounded-[7px] px-2.5 py-1 font-mono text-[11px] tabular-nums border transition-colors',
                        selectedTc === item.label
                          ? 'bg-accent-soft border-accent/55 text-ink font-semibold'
                          : 'bg-deep border-line text-ink-2 hover:border-line-strong hover:text-ink',
                      ].join(' ')}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-ink-2 shrink-0 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useClock}
                    onChange={(e) => setUseClock(e.target.checked)}
                    className="accent-[var(--rz-accent)]"
                  />
                  Clock
                </label>
              </div>

              {mode === 'computer' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {(['white', 'random', 'black'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setPlayerSideChoice(side)}
                      className={[
                        'inline-flex items-center justify-center gap-1.5 rounded-[7px] py-1.5 text-xs capitalize border transition-colors',
                        playerSideChoice === side
                          ? 'bg-raised border-line-strong text-ink font-medium'
                          : 'bg-deep border-line text-ink-2 hover:border-line-strong hover:text-ink',
                      ].join(' ')}
                    >
                      <span
                        aria-hidden="true"
                        className={[
                          'h-2.5 w-2.5 rounded-full border border-line-strong',
                          side === 'white'
                            ? 'bg-[#f2eee6]'
                            : side === 'black'
                              ? 'bg-[#1a1c1e]'
                              : 'bg-gradient-to-r from-[#f2eee6] 50% to-[#1a1c1e] 50%',
                        ].join(' ')}
                      />
                      {side}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {endState ? (
            <div className="border-b border-line bg-accent-soft px-4 py-3 flex items-center justify-between gap-2 shrink-0">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {endState.result === '1/2-1/2'
                    ? 'Draw'
                    : endState.result === '1-0'
                      ? 'White wins'
                      : 'Black wins'}
                </p>
                <p className="text-xs text-ink-2">{formatTermination(endState.termination)}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={startReview}
                  className="rz-btn-primary rounded-[8px] px-2.5 py-1.5 text-xs font-medium"
                >
                  Review
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryOpen(true)}
                  className="rz-btn-secondary rounded-[8px] px-2.5 py-1.5 text-xs font-medium"
                >
                  Summary
                </button>
              </div>
            </div>
          ) : (
            <div className="border-b border-line bg-deep/50 px-4 py-2 flex items-center justify-between text-xs shrink-0">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={[
                    'h-2 w-2 rounded-full',
                    thinking ? 'bg-gold animate-pulse motion-reduce:animate-none' : 'bg-accent',
                  ].join(' ')}
                />
                <span className="font-medium text-ink">
                  {thinking
                    ? `${currentBot.name} is thinking…`
                    : movesSan.length === 0
                      ? 'Ready to play'
                      : turn === 'w'
                        ? 'White to move'
                        : 'Black to move'}
                </span>
              </div>
              <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                {tc.label} · {tc.name}
              </span>
            </div>
          )}

          <div className="flex-1 min-h-[210px] lg:min-h-0 flex flex-col overflow-hidden bg-deep/25">
            <MoveList
              movesSan={movesSan}
              viewPly={viewPly}
              onSelectPly={setViewPly}
            />
          </div>

          <div className="border-t border-line bg-card p-3.5 flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => startNewGame()}
              className="rz-btn-primary flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-[9px] text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              New game
            </button>
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              title="Flip board"
              aria-label="Flip board"
              className="rz-btn-secondary h-9 inline-flex items-center justify-center rounded-[9px] px-3"
            >
              <FlipVertical2 className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={handleDownloadPgn}
              disabled={movesSan.length === 0}
              title="Download PGN"
              aria-label="Download PGN"
              className="rz-btn-secondary h-9 inline-flex items-center justify-center rounded-[9px] px-3"
            >
              <Download className="w-4 h-4" strokeWidth={1.75} />
            </button>
            {!endState && movesSan.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  finishGame(
                    (mode === 'computer' ? playerColor : turn) === 'w' ? '0-1' : '1-0',
                    'resignation',
                  )
                }
                title="Resign"
                aria-label="Resign game"
                className="rz-btn-secondary h-9 inline-flex items-center justify-center rounded-[9px] px-3 text-danger"
              >
                <Flag className="w-4 h-4" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </aside>
      </div>

      {endState && (
        <MatchSummaryModal
          open={summaryOpen}
          result={endState.result}
          termination={endState.termination}
          white={{
            name:
              mode === 'computer' && playerColor === 'b'
                ? `${currentBot.name} (Bot)`
                : mode === 'local'
                  ? 'White'
                  : 'You',
            rating:
              mode === 'computer' && playerColor === 'b' ? currentBot.approxRating : null,
            isBot: mode === 'computer' && playerColor === 'b',
          }}
          black={{
            name:
              mode === 'computer' && playerColor === 'w'
                ? `${currentBot.name} (Bot)`
                : mode === 'local'
                  ? 'Black'
                  : 'You',
            rating:
              mode === 'computer' && playerColor === 'w' ? currentBot.approxRating : null,
            isBot: mode === 'computer' && playerColor === 'w',
          }}
          playerColor={mode === 'computer' ? playerColor : null}
          shareUrl={window.location.href}
          analysis={analysis}
          analyzing={analyzing}
          onClose={() => setSummaryOpen(false)}
          onStartReview={startReview}
          onPrimaryAction={() => {
            setSummaryOpen(false);
            startNewGame();
          }}
          primaryActionLabel="New game"
          onDownloadPgn={handleDownloadPgn}
          onSelectPly={(ply) => {
            setReviewMode(true);
            setViewPly(ply);
          }}
        />
      )}
    </main>
  );
}

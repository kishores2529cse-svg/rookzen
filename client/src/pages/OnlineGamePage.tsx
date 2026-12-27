import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Chess } from 'chess.js';
import {
  Check,
  Copy,
  Download,
  Flag,
  FlipVertical2,
  Handshake,
  Loader2,
  RotateCcw,
  WifiOff,
  X,
} from 'lucide-react';
import {
  STARTING_FEN,
  computeCapturedPieces,
  computeEffectiveClocks,
  formatTermination,
  type ChatMessageDTO,
  type Color,
  type GameMoveRecord,
  type GameSnapshot,
  type MatchAnalysisResult,
  type Orientation,
  type PromotionPiece,
} from '@rookzen/shared';
import { apiFetch } from '../lib/api';
import { getAuthedSocket } from '../lib/socket';
import { playChessSound } from '../lib/sound';
import { downloadTextFile } from '../lib/pgn';
import { analyzeMatchLive } from '../lib/matchAnalyzer';
import { useAuthStore } from '../stores/useAuthStore';
import { usePrefsStore } from '../stores/usePrefsStore';
import { ChessBoardView, type Premove } from '../components/chess/ChessBoardView';
import { PlayerBar } from '../components/chess/PlayerBar';
import { MoveList } from '../components/chess/MoveList';
import { MatchSummaryModal } from '../components/chess/MatchSummaryModal';
import { ReviewBanner } from '../components/chess/ReviewBanner';
import { GameChat } from '../components/chat/GameChat';
import { InviteShareButton } from '../components/chess/InviteShareButton';
import { ReportModal } from '../components/modals/ReportModal';
import type { Socket } from 'socket.io-client';

export function OnlineGamePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, ensureGuestSession } = useAuthStore();
  const { soundEnabled, showCoordinates, premovesEnabled } = usePrefsStore();

  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [moves, setMoves] = useState<GameMoveRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(true);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const [orientationOverride, setOrientationOverride] = useState<Orientation | null>(null);
  const [viewPly, setViewPly] = useState<number>(0);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [reportTarget, setReportTarget] = useState<ChatMessageDTO | null>(null);
  const [resignConfirm, setResignConfirm] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [analysis, setAnalysis] = useState<MatchAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const lastAnalyzedIdRef = useRef<string | null>(null);

  const [displayClocks, setDisplayClocks] = useState({ whiteTimeMs: 0, blackTimeMs: 0 });
  const [abandonLeftSec, setAbandonLeftSec] = useState<number | null>(null);
  const [sideTab, setSideTab] = useState<'moves' | 'chat'>('chat');

  const socketRef = useRef<Socket | null>(null);
  const serverOffsetMsRef = useRef<number>(0);
  const lastTickSecRef = useRef<number>(-1);
  const viewPlyLockedToLiveRef = useRef<boolean>(true);

  const myColor: Color | null = useMemo(() => {
    if (!snapshot || !user) return null;
    if (snapshot.white.userId === user.id) return 'w';
    if (snapshot.black.userId === user.id) return 'b';
    return null;
  }, [snapshot, user]);

  const orientation: Orientation =
    orientationOverride ?? (myColor === 'b' ? 'black' : 'white');

  const applyServerSnapshot = useCallback((snap: GameSnapshot) => {
    serverOffsetMsRef.current = snap.serverNowMs - Date.now();
    setSnapshot(snap);
    setDisplayClocks({ whiteTimeMs: snap.whiteTimeMs, blackTimeMs: snap.blackTimeMs });
    if (snap.moves) {
      setMoves(snap.moves);
      if (viewPlyLockedToLiveRef.current) {
        setViewPly(snap.moves.length);
      }
    }
    if (snap.chat) {
      setMessages(snap.chat);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    document.title = snapshot
      ? `${snapshot.white.displayName} vs ${snapshot.black.displayName} — RookZen`
      : 'Game — RookZen';
  }, [snapshot]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    let sock: Socket | null = null;

    const connect = async () => {
      setLoading(true);
      setError(null);
      try {
        await ensureGuestSession();
        // Hydrate immediately via REST so board paints even before WebSocket completes
        const res = await apiFetch<{ game: GameSnapshot }>(`/api/games/${encodeURIComponent(id)}`);
        if (!active) return;
        applyServerSnapshot(res.game);

        sock = await getAuthedSocket();
        if (!active) return;
        socketRef.current = sock;
        if (sock.connected) setSocketConnected(true);

        const onConnect = () => {
          setSocketConnected(true);
          sock?.emit('game:join', { publicId: id });
        };
        const onDisconnect = () => setSocketConnected(false);

        const onState = (snap: GameSnapshot) => {
          if (snap.publicId !== id) return;
          applyServerSnapshot(snap);
        };

        const onMove = (payload: { move: GameMoveRecord; snapshot: GameSnapshot }) => {
          if (payload.snapshot.publicId !== id) return;
          serverOffsetMsRef.current = payload.snapshot.serverNowMs - Date.now();
          setSnapshot(payload.snapshot);
          setDisplayClocks({
            whiteTimeMs: payload.snapshot.whiteTimeMs,
            blackTimeMs: payload.snapshot.blackTimeMs,
          });
          setMoves((prev) => {
            if (prev.some((m) => m.ply === payload.move.ply)) return prev;
            const next = [...prev, payload.move].sort((a, b) => a.ply - b.ply);
            if (viewPlyLockedToLiveRef.current) {
              setViewPly(next.length);
            }
            return next;
          });

          const c = new Chess(payload.move.fenAfter);
          if (payload.snapshot.status === 'finished') {
            playChessSound('gameEnd', soundEnabled);
          } else if (c.inCheck()) {
            playChessSound('check', soundEnabled);
          } else if (payload.move.san.includes('O-O')) {
            playChessSound('castle', soundEnabled);
          } else if (payload.move.san.includes('x')) {
            playChessSound('capture', soundEnabled);
          } else {
            playChessSound('move', soundEnabled);
          }
        };

        const onMoveRejected = (payload: {
          reason: string;
          snapshot?: GameSnapshot;
        }) => {
          setNotice(payload.reason);
          window.setTimeout(() => setNotice(null), 2500);
          if (payload.snapshot) {
            applyServerSnapshot(payload.snapshot);
          }
        };

        const onGameOver = (snap: GameSnapshot) => {
          if (snap.publicId !== id) return;
          applyServerSnapshot(snap);
          setPremove(null);
          setResignConfirm(false);
          setSummaryOpen(true);
          const uid = useAuthStore.getState().user?.id;
          const mySide =
            uid && snap.white.userId === uid
              ? 'w'
              : uid && snap.black.userId === uid
                ? 'b'
                : null;
          const won =
            (mySide === 'w' && snap.result === '1-0') ||
            (mySide === 'b' && snap.result === '0-1');
          playChessSound(won ? 'win' : 'gameEnd', soundEnabled);
        };

        const onPresence = (data: {
          whiteConnected: boolean;
          blackConnected: boolean;
          abandonDeadlineMs: number | null;
        }) => {
          setSnapshot((prev) =>
            prev
              ? {
                ...prev,
                white: { ...prev.white, connected: data.whiteConnected },
                black: { ...prev.black, connected: data.blackConnected },
                abandonDeadlineMs: data.abandonDeadlineMs,
              }
              : prev,
          );
        };

        const onDrawOffer = (data: { by: Color }) => {
          setSnapshot((prev) => (prev ? { ...prev, drawOfferBy: data.by } : prev));
        };
        const onDrawDeclined = () => {
          setSnapshot((prev) => (prev ? { ...prev, drawOfferBy: null } : prev));
          setNotice('Draw offer declined');
          window.setTimeout(() => setNotice(null), 2200);
        };

        const onRematchOffer = (data: { by: Color }) => {
          setSnapshot((prev) => (prev ? { ...prev, rematchOfferBy: data.by } : prev));
        };
        const onRematchDeclined = () => {
          setSnapshot((prev) => (prev ? { ...prev, rematchOfferBy: null } : prev));
          setNotice('Rematch declined');
          window.setTimeout(() => setNotice(null), 2200);
        };
        const onRematchCreated = (data: { nextPublicId: string }) => {
          navigate(`/game/${data.nextPublicId}`);
        };

        const onChat = (msg: ChatMessageDTO) => {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        };

        const onErrorNotice = (data: { message: string }) => {
          setNotice(data.message);
          window.setTimeout(() => setNotice(null), 3000);
        };

        sock.on('connect', onConnect);
        sock.on('disconnect', onDisconnect);
        sock.on('connect_error', onDisconnect);
        sock.on('game:state', onState);
        sock.on('game:move', onMove);
        sock.on('game:move_rejected', onMoveRejected);
        sock.on('game:over', onGameOver);
        sock.on('game:presence', onPresence);
        sock.on('game:draw_offer', onDrawOffer);
        sock.on('game:draw_declined', onDrawDeclined);
        sock.on('game:rematch_offer', onRematchOffer);
        sock.on('game:rematch_declined', onRematchDeclined);
        sock.on('game:rematch_created', onRematchCreated);
        sock.on('chat:message', onChat);
        sock.on('error:notice', onErrorNotice);

        sock.emit('game:join', { publicId: id });

        return () => {
          sock?.emit('game:leave', { publicId: id });
          sock?.off('connect', onConnect);
          sock?.off('disconnect', onDisconnect);
          sock?.off('connect_error', onDisconnect);
          sock?.off('game:state', onState);
          sock?.off('game:move', onMove);
          sock?.off('game:move_rejected', onMoveRejected);
          sock?.off('game:over', onGameOver);
          sock?.off('game:presence', onPresence);
          sock?.off('game:draw_offer', onDrawOffer);
          sock?.off('game:draw_declined', onDrawDeclined);
          sock?.off('game:rematch_offer', onRematchOffer);
          sock?.off('game:rematch_declined', onRematchDeclined);
          sock?.off('game:rematch_created', onRematchCreated);
          sock?.off('chat:message', onChat);
          sock?.off('error:notice', onErrorNotice);
        };
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load game');
          setLoading(false);
        }
        return undefined;
      }
    };

    let teardown: (() => void) | undefined;
    void connect().then((fn) => {
      teardown = fn;
    });

    return () => {
      active = false;
      teardown?.();
    };
  }, [id, ensureGuestSession, applyServerSnapshot, navigate, soundEnabled]);

  // Smooth authoritative clock ticker synced with server offset
  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.status !== 'active' || snapshot.plyCount < 1 || !snapshot.turnStartedAt) {
      setDisplayClocks({ whiteTimeMs: snapshot.whiteTimeMs, blackTimeMs: snapshot.blackTimeMs });
    }

    const idTimer = window.setInterval(() => {
      const serverNow = Date.now() + serverOffsetMsRef.current;

      if (snapshot.status === 'active' && snapshot.plyCount >= 1 && snapshot.turnStartedAt) {
        const eff = computeEffectiveClocks(
          {
            whiteTimeMs: snapshot.whiteTimeMs,
            blackTimeMs: snapshot.blackTimeMs,
            turn: snapshot.turn,
            turnStartedAtMs: new Date(snapshot.turnStartedAt).getTime(),
            incrementMs: snapshot.timeControl.incrementMs,
            plyCount: snapshot.plyCount,
            status: 'active',
          },
          serverNow,
        );
        setDisplayClocks({ whiteTimeMs: eff.whiteTimeMs, blackTimeMs: eff.blackTimeMs });

        if (myColor === snapshot.turn) {
          const left = myColor === 'w' ? eff.whiteTimeMs : eff.blackTimeMs;
          if (left > 0 && left <= 10_000) {
            const sec = Math.floor(left / 1000);
            if (sec !== lastTickSecRef.current) {
              lastTickSecRef.current = sec;
              playChessSound('tick', soundEnabled);
            }
          }
        }
      }

      if (snapshot.status === 'active' && snapshot.abandonDeadlineMs) {
        const left = Math.max(0, Math.ceil((snapshot.abandonDeadlineMs - serverNow) / 1000));
        setAbandonLeftSec(left);
      } else {
        setAbandonLeftSec(null);
      }
    }, 100);

    return () => window.clearInterval(idTimer);
  }, [snapshot, myColor, soundEnabled]);

  // Run real-time Stockfish WASM match analysis when an online game finishes
  useEffect(() => {
    if (!snapshot || snapshot.status !== 'finished' || moves.length === 0) return;
    if (lastAnalyzedIdRef.current === snapshot.publicId) return;
    lastAnalyzedIdRef.current = snapshot.publicId;

    const controller = new AbortController();
    setAnalyzing(true);
    setSummaryOpen(true);

    const fens = [STARTING_FEN, ...moves.map((m) => m.fenAfter)];
    const movesSan = moves.map((m) => m.san);
    const movesUci = moves.map((m) => m.uci);

    void analyzeMatchLive({
      fens,
      movesSan,
      movesUci,
      result: snapshot.result ?? '*',
      whiteBaseRating: snapshot.white.ratingBefore,
      blackBaseRating: snapshot.black.ratingBefore,
      signal: controller.signal,
      onProgress: (partial) => {
        if (!controller.signal.aborted) setAnalysis(partial);
      },
    })
      .then((final) => {
        if (!controller.signal.aborted) {
          setAnalysis(final);
          setAnalyzing(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnalyzing(false);
      });

    return () => controller.abort();
  }, [snapshot, moves]);

  const sendMove = useCallback(
    (move: { from: string; to: string; promotion?: PromotionPiece }): boolean => {
      if (!snapshot || !myColor || snapshot.status !== 'active' || snapshot.turn !== myColor) {
        return false;
      }

      // Validate locally for instant crisp feedback (server remains strictly authoritative!)
      const chess = new Chess(snapshot.fen);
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

      // Optimistic preview
      const optimisticFen = chess.fen();
      setSnapshot((prev) =>
        prev
          ? {
            ...prev,
            fen: optimisticFen,
            turn: chess.turn(),
            lastMove: {
              from: applied.from,
              to: applied.to,
              san: applied.san,
              uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
            },
          }
          : prev,
      );

      socketRef.current?.emit('game:move', {
        publicId: snapshot.publicId,
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        clientPly: snapshot.plyCount,
      });
      return true;
    },
    [snapshot, myColor],
  );

  // Execute queued premove as soon as server advances turn to us
  useEffect(() => {
    if (!snapshot || !myColor || !premove || snapshot.status !== 'active') return;
    if (snapshot.turn !== myColor) return;
    const pm = premove;
    setPremove(null);
    const t = window.setTimeout(() => {
      sendMove(pm);
    }, 30);
    return () => window.clearTimeout(t);
  }, [snapshot, myColor, premove, sendMove]);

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

  const handleSelectPly = (ply: number) => {
    setViewPly(ply);
    viewPlyLockedToLiveRef.current = ply >= moves.length;
  };

  const handleCopyInvite = async () => {
    if (!snapshot?.inviteCode) return;
    const url = `${window.location.origin}/join/${snapshot.inviteCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setNotice(`Share link: ${url}`);
    }
  };

  const handleDownloadPgn = async () => {
    if (!snapshot) return;
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(snapshot.publicId)}/pgn`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const text = await res.text();
      downloadTextFile(`rookzen-${snapshot.publicId}.pgn`, text);
    } catch {
      setNotice('Unable to download PGN');
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-[1000px] px-4 py-16 text-center space-y-3">
        <Loader2 className="w-6 h-6 mx-auto text-accent animate-spin" strokeWidth={1.75} />
        <p className="text-sm text-ink-2">Loading game…</p>
      </main>
    );
  }

  if (error || !snapshot) {
    return (
      <main className="mx-auto max-w-[440px] px-4 py-16">
        <div className="rz-card p-6 text-center space-y-4">
          <h1 className="text-lg font-medium text-ink">Game unavailable</h1>
          <p className="text-sm text-ink-2">{error ?? 'This game does not exist.'}</p>
          <Link
            to="/match"
            className="rz-btn-primary inline-flex rounded-[8px] px-4 py-2 text-sm font-medium"
          >
            Start a new game
          </Link>
        </div>
      </main>
    );
  }

  const movesSan = moves.map((m) => m.san);
  const isViewingHistory = viewPly < moves.length;
  const displayedFen =
    viewPly === 0
      ? STARTING_FEN
      : viewPly < moves.length
        ? moves[viewPly - 1].fenAfter
        : snapshot.fen;
  const displayedLastMove =
    viewPly === 0
      ? null
      : viewPly < moves.length
        ? {
          from: moves[viewPly - 1].uci.slice(0, 2),
          to: moves[viewPly - 1].uci.slice(2, 4),
          captured: moves[viewPly - 1].san.includes('x'),
        }
        : snapshot.lastMove
          ? {
            from: snapshot.lastMove.from,
            to: snapshot.lastMove.to,
            captured: snapshot.lastMove.san.includes('x'),
          }
          : null;

  const captured = computeCapturedPieces(displayedFen);

  const topColor: Color = orientation === 'white' ? 'b' : 'w';
  const bottomColor: Color = orientation === 'white' ? 'w' : 'b';

  const makePlayerProps = (color: Color) => {
    const slot = color === 'w' ? snapshot.white : snapshot.black;
    return {
      name: slot.displayName,
      rating: slot.ratingBefore,
      ratingDelta: slot.ratingDelta,
      isBot: slot.isBot,
      connected: slot.connected,
      avatarUrl: slot.avatarUrl,
      capturedPieces: color === 'w' ? captured.whiteCaptured : captured.blackCaptured,
      materialAdvantage:
        color === 'w'
          ? Math.max(0, captured.materialDiff)
          : Math.max(0, -captured.materialDiff),
      capturedColor: (color === 'w' ? 'b' : 'w') as Color,
      timeMs: color === 'w' ? displayClocks.whiteTimeMs : displayClocks.blackTimeMs,
      clockActive:
        snapshot.status === 'active' &&
        snapshot.plyCount >= 1 &&
        snapshot.turn === color,
      onNameClick:
        slot.userId && !slot.isBot
          ? () => navigate(`/u/${encodeURIComponent(slot.handle)}`)
          : undefined,
    };
  };

  const oppSlot = myColor === 'w' ? snapshot.black : myColor === 'b' ? snapshot.white : null;
  const isBotGame = Boolean(snapshot.white.isBot || snapshot.black.isBot);
  const incomingDrawOffer =
    Boolean(myColor && snapshot.drawOfferBy && snapshot.drawOfferBy !== myColor);
  const outgoingDrawOffer = Boolean(myColor && snapshot.drawOfferBy === myColor);
  const incomingRematchOffer =
    Boolean(myColor && snapshot.rematchOfferBy && snapshot.rematchOfferBy !== myColor);
  const outgoingRematchOffer = Boolean(myColor && snapshot.rematchOfferBy === myColor);
  const canAbort =
    Boolean(myColor) &&
    (snapshot.status === 'waiting' ||
      (snapshot.status === 'active' && snapshot.plyCount < 2));

  const inviteUrl = snapshot.inviteCode
    ? `${window.location.origin}/join/${snapshot.inviteCode}`
    : null;

  const startReview = () => {
    setSummaryOpen(false);
    setReviewMode(true);
    handleSelectPly(moves.length > 0 ? 1 : 0);
  };

  return (
    <main className="mx-auto max-w-[1280px] px-3 sm:px-6 py-2 sm:py-3 lg:py-4">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-3 lg:gap-6 items-start">
        <div className="mx-auto w-[min(100%,700px,calc(100dvh-204px))]">
          {!socketConnected && (
            <div className="mb-2 flex items-center gap-2 rounded-[8px] border border-warn/40 bg-card px-3 py-2 text-xs text-warn">
              <WifiOff className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              Connection lost — reconnecting automatically…
            </div>
          )}

          {notice && (
            <div className="mb-2 rounded-[8px] border border-line-strong bg-raised px-3 py-2 text-xs text-ink">
              {notice}
            </div>
          )}

          <PlayerBar {...makePlayerProps(topColor)} />

          <ChessBoardView
            fen={displayedFen}
            orientation={orientation}
            playableColor={snapshot.status === 'active' ? myColor : null}
            lastMove={displayedLastMove}
            showCoordinates={showCoordinates}
            premovesEnabled={premovesEnabled}
            premove={premove}
            onPremoveChange={setPremove}
            onMove={sendMove}
            isViewingHistory={isViewingHistory}
            arrows={reviewArrows}
            boardId={`game-board-${snapshot.publicId}`}
          />

          <PlayerBar {...makePlayerProps(bottomColor)} />

          {reviewMode && analysis && (
            <ReviewBanner
              analysis={analysis}
              viewPly={viewPly}
              onSelectPly={handleSelectPly}
              onOpenSummary={() => setSummaryOpen(true)}
              onExitReview={() => {
                setReviewMode(false);
                handleSelectPly(moves.length);
              }}
            />
          )}

          {abandonLeftSec !== null && snapshot.status === 'active' && (
            <div className="mt-2 rounded-[8px] border border-warn/40 bg-card px-3 py-2 text-xs text-ink-2 flex items-center justify-between">
              <span>Player disconnected — game ends if they do not return</span>
              <span className="font-mono font-medium tabular-nums text-warn">
                {abandonLeftSec}s
              </span>
            </div>
          )}

          {snapshot.status === 'waiting' && inviteUrl && (
            <div className="mt-3 rz-card p-4 space-y-2.5">
              <p className="text-sm font-medium text-ink">Invite a friend to start</p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteUrl}
                  aria-label="Invite link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 w-full sm:flex-1 rounded-[8px] border border-line bg-deep px-3 py-2 font-mono text-xs text-ink-2"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="rz-btn-primary flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs font-medium shrink-0"
                  >
                    {copiedInvite ? (
                      <>
                        <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Copy link
                      </>
                    )}
                  </button>
                  <InviteShareButton
                    inviteUrl={inviteUrl}
                    timeControlLabel={snapshot.timeControl.label}
                    copied={copiedInvite}
                    onCopy={handleCopyInvite}
                    onErrorChange={setShareError}
                  />
                </div>
              </div>
              {shareError && (
                <p role="alert" className="text-xs text-danger">
                  {shareError}
                </p>
              )}
            </div>
          )}
        </div>

        <aside className="rz-card flex flex-col overflow-hidden h-[460px] lg:h-[calc(100dvh-96px)] lg:max-h-[780px] lg:sticky lg:top-[72px]">
          {/* Top metadata */}
          <div className="border-b border-line px-3.5 py-2.5 flex items-center justify-between text-xs text-ink-2">
            <div className="flex items-center gap-2">
              <span className="font-mono font-medium text-ink tabular-nums">
                {snapshot.timeControl.label}
              </span>
              <span className="text-ink-3">·</span>
              <span>{snapshot.rated ? 'Rated' : isBotGame ? 'Bot game' : 'Casual'}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                setOrientationOverride(orientation === 'white' ? 'black' : 'white')
              }
              title="Flip board"
              aria-label="Flip board"
              className="rz-btn-ghost rounded-[6px] p-1"
            >
              <FlipVertical2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>

          {/* Game over banner + rematch */}
          {(snapshot.status === 'finished' || snapshot.status === 'aborted') && (
            <div className="border-b border-line bg-accent-soft px-3.5 py-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-ink">
                    {snapshot.status === 'aborted'
                      ? 'Game aborted'
                      : snapshot.result === '1/2-1/2'
                        ? 'Draw'
                        : snapshot.result === '1-0'
                          ? 'White won'
                          : 'Black won'}
                  </p>
                  <p className="text-xs text-ink-2">
                    {formatTermination(snapshot.termination)}
                  </p>
                </div>
                {snapshot.status === 'finished' && moves.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={startReview}
                      className="rz-btn-primary rounded-[7px] px-2.5 py-1 text-xs font-medium"
                    >
                      Review
                    </button>
                    <button
                      type="button"
                      onClick={() => setSummaryOpen(true)}
                      className="rz-btn-secondary rounded-[7px] px-2.5 py-1 text-xs font-medium"
                    >
                      Summary
                    </button>
                  </div>
                )}
              </div>

              {myColor && !incomingRematchOffer && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={outgoingRematchOffer}
                    onClick={() =>
                      socketRef.current?.emit('game:rematch_offer', {
                        publicId: snapshot.publicId,
                      })
                    }
                    className="rz-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs font-medium"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                    {outgoingRematchOffer ? 'Rematch sent' : 'Rematch'}
                  </button>
                  <Link
                    to="/match"
                    className="rz-btn-secondary inline-flex items-center justify-center rounded-[8px] px-3 py-1.5 text-xs font-medium"
                  >
                    New game
                  </Link>
                </div>
              )}

              {incomingRematchOffer && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit('game:rematch_respond', {
                        publicId: snapshot.publicId,
                        accept: true,
                      })
                    }
                    className="rz-btn-primary flex-1 rounded-[8px] py-1.5 text-xs font-medium"
                  >
                    Accept rematch
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit('game:rematch_respond', {
                        publicId: snapshot.publicId,
                        accept: false,
                      })
                    }
                    className="rz-btn-secondary rounded-[8px] px-3 py-1.5 text-xs"
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Incoming draw offer prompt */}
          {incomingDrawOffer && snapshot.status === 'active' && (
            <div className="border-b border-line bg-raised px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs text-ink font-medium">Opponent offers a draw</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit('game:draw_respond', {
                      publicId: snapshot.publicId,
                      accept: true,
                    })
                  }
                  className="rz-btn-primary rounded-[6px] px-2.5 py-1 text-xs font-medium"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit('game:draw_respond', {
                      publicId: snapshot.publicId,
                      accept: false,
                    })
                  }
                  className="rz-btn-secondary rounded-[6px] px-2 py-1 text-xs"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}

          {/* Moves / Chat tab switcher */}
          <div className="grid grid-cols-2 border-b border-line text-xs">
            <button
              type="button"
              onClick={() => setSideTab('moves')}
              className={[
                'py-2 font-medium transition-colors border-b-2',
                sideTab === 'moves'
                  ? 'border-accent text-ink'
                  : 'border-transparent text-ink-3 hover:text-ink-2',
              ].join(' ')}
            >
              Moves ({moves.length})
            </button>
            <button
              type="button"
              onClick={() => setSideTab('chat')}
              className={[
                'py-2 font-medium transition-colors border-b-2',
                sideTab === 'chat'
                  ? 'border-accent text-ink'
                  : 'border-transparent text-ink-3 hover:text-ink-2',
              ].join(' ')}
            >
              Chat ({messages.length})
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            {sideTab === 'moves' ? (
              <MoveList
                movesSan={movesSan}
                viewPly={viewPly}
                onSelectPly={handleSelectPly}
              />
            ) : (
              <GameChat
                messages={messages}
                myUserId={user?.id ?? null}
                opponentHandle={oppSlot && !oppSlot.isBot ? oppSlot.handle : null}
                opponentDisabled={isBotGame || !myColor}
                onSend={(text) =>
                  socketRef.current?.emit('chat:send', {
                    publicId: snapshot.publicId,
                    text,
                  })
                }
                onReport={(msg) => setReportTarget(msg)}
              />
            )}
          </div>

          {/* Action bar */}
          <div className="border-t border-line px-3 py-2 flex items-center gap-1.5 bg-card">
            {myColor && snapshot.status === 'active' && !isBotGame && !canAbort && (
              <button
                type="button"
                disabled={outgoingDrawOffer}
                onClick={() =>
                  socketRef.current?.emit('game:draw_offer', {
                    publicId: snapshot.publicId,
                  })
                }
                title="Offer draw"
                aria-label="Offer draw"
                className="rz-btn-secondary flex-1 inline-flex items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs"
              >
                <Handshake className="w-3.5 h-3.5" strokeWidth={1.5} />
                {outgoingDrawOffer ? 'Draw sent' : 'Draw'}
              </button>
            )}

            {myColor && canAbort && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit('game:abort', {
                    publicId: snapshot.publicId,
                  })
                }
                className="rz-btn-secondary flex-1 inline-flex items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                Abort
              </button>
            )}

            {myColor && snapshot.status === 'active' && !canAbort && (
              resignConfirm ? (
                <div className="flex-1 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      socketRef.current?.emit('game:resign', {
                        publicId: snapshot.publicId,
                      });
                      setResignConfirm(false);
                    }}
                    className="flex-1 rounded-[8px] bg-danger px-2 py-1.5 text-xs font-medium text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setResignConfirm(false)}
                    className="rz-btn-secondary rounded-[8px] px-2 py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setResignConfirm(true)}
                  title="Resign"
                  aria-label="Resign game"
                  className="rz-btn-secondary flex-1 inline-flex items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs text-danger"
                >
                  <Flag className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Resign
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => void handleDownloadPgn()}
              disabled={moves.length === 0}
              title="Download PGN"
              aria-label="Download PGN"
              className="rz-btn-secondary inline-flex items-center justify-center rounded-[8px] px-2.5 py-1.5"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </aside>
      </div>

      {reportTarget && (
        <ReportModal
          gamePublicId={snapshot.publicId}
          message={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => {
            setNotice('Report submitted — thank you.');
            window.setTimeout(() => setNotice(null), 2600);
          }}
        />
      )}

      {snapshot.status === 'finished' && (
        <MatchSummaryModal
          open={summaryOpen}
          result={snapshot.result ?? '*'}
          termination={snapshot.termination}
          white={{
            name: snapshot.white.displayName,
            rating: snapshot.white.ratingAfter ?? snapshot.white.ratingBefore,
            ratingDelta: snapshot.white.ratingDelta,
            isBot: snapshot.white.isBot,
            avatarUrl: snapshot.white.avatarUrl,
          }}
          black={{
            name: snapshot.black.displayName,
            rating: snapshot.black.ratingAfter ?? snapshot.black.ratingBefore,
            ratingDelta: snapshot.black.ratingDelta,
            isBot: snapshot.black.isBot,
            avatarUrl: snapshot.black.avatarUrl,
          }}
          playerColor={myColor}
          shareUrl={window.location.href}
          analysis={analysis}
          analyzing={analyzing}
          onClose={() => setSummaryOpen(false)}
          onStartReview={startReview}
          onPrimaryAction={() => {
            setSummaryOpen(false);
            if (myColor) {
              socketRef.current?.emit('game:rematch_offer', {
                publicId: snapshot.publicId,
              });
            } else {
              navigate('/match');
            }
          }}
          primaryActionLabel={myColor ? 'Rematch' : 'New game'}
          onDownloadPgn={() => void handleDownloadPgn()}
          onSelectPly={(ply) => {
            setReviewMode(true);
            handleSelectPly(ply);
          }}
        />
      )}
    </main>
  );
}

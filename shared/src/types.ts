export type Color = 'w' | 'b';
export type Orientation = 'white' | 'black';
export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type TimeCategory = 'bullet' | 'blitz' | 'rapid' | 'classical';

export interface TimeControl {
  label: '1+0' | '3+2' | '5+0' | '10+0' | '15+10';
  initialMs: number;
  incrementMs: number;
  category: TimeCategory;
  name: string;
}

export interface BotLevel {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  title: string;
  approxRating: number;
  skillLevel: number; // UCI Skill Level 0-20
  depth: number;
  moveTimeMs: number;
  description: string;
  /** Probability [0..1] of picking a random legal move instead of bestmove for lower bots */
  randomness: number;
}

export interface RatingState {
  rating: number;
  rd: number;
  volatility: number;
  games: number;
}

export type RatingsByCategory = Record<TimeCategory, RatingState>;

export interface UserStats {
  wins: number;
  losses: number;
  draws: number;
}

export interface AuthUser {
  id: string;
  handle: string;
  displayName: string;
  isGuest: boolean;
  email: string | null;
  avatarUrl: string | null;
  ratings: RatingsByCategory;
  stats: UserStats;
  googleEnabled?: boolean;
  createdAt: string;
}

export interface PublicUserProfile {
  handle: string;
  displayName: string;
  isGuest: boolean;
  avatarUrl: string | null;
  ratings: RatingsByCategory;
  stats: UserStats;
  createdAt: string;
}

export type GameMode = 'online_rated' | 'online_casual' | 'invite' | 'bot_online';
export type GameStatus = 'waiting' | 'active' | 'finished' | 'aborted';
export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';
export type GameTermination =
  | 'checkmate'
  | 'resignation'
  | 'timeout'
  | 'abandonment'
  | 'draw_agreement'
  | 'stalemate'
  | 'threefold'
  | 'fifty_move'
  | 'insufficient_material'
  | 'abort';

export interface PlayerSlot {
  userId: string | null;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  ratingBefore: number;
  ratingAfter: number | null;
  ratingDelta: number | null;
  isBot: boolean;
  botLevel: number | null;
  connected: boolean;
  disconnectedAt: string | null;
}

export interface LastMoveInfo {
  from: string;
  to: string;
  san: string;
  uci: string;
}

export interface GameMoveRecord {
  ply: number;
  color: Color;
  uci: string;
  san: string;
  fenAfter: string;
  timeLeftMs: number;
  playedAt: string;
}

export interface ChatMessageDTO {
  id: string;
  gameId: string;
  senderId: string;
  senderHandle: string;
  senderColor: Color;
  text: string;
  flagged: boolean;
  createdAt: string;
}

export interface GameSnapshot {
  publicId: string;
  inviteCode: string | null;
  mode: GameMode;
  timeControl: TimeControl;
  status: GameStatus;
  white: PlayerSlot;
  black: PlayerSlot;
  creatorColorPref: 'white' | 'black' | 'random';
  fen: string;
  pgn: string;
  turn: Color;
  plyCount: number;
  lastMove: LastMoveInfo | null;
  whiteTimeMs: number;
  blackTimeMs: number;
  turnStartedAt: string | null;
  drawOfferBy: Color | null;
  rematchOfferBy: Color | null;
  nextGamePublicId: string | null;
  result: GameResult | null;
  termination: GameTermination | null;
  rated: boolean;
  botLevel: number | null;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  serverNowMs: number;
  abandonDeadlineMs: number | null;
  moves?: GameMoveRecord[];
  chat?: ChatMessageDTO[];
}

export interface GameHistoryItem {
  publicId: string;
  mode: GameMode;
  timeControl: TimeControl;
  status: GameStatus;
  result: GameResult | null;
  termination: GameTermination | null;
  rated: boolean;
  white: {
    handle: string;
    displayName: string;
    ratingBefore: number;
    ratingDelta: number | null;
    isBot: boolean;
  };
  black: {
    handle: string;
    displayName: string;
    ratingBefore: number;
    ratingDelta: number | null;
    isBot: boolean;
  };
  plyCount: number;
  endedAt: string | null;
  createdAt: string;
}

export interface CapturedPiecesSummary {
  whiteCaptured: PieceSymbol[];
  blackCaptured: PieceSymbol[];
  /** Positive means White is ahead in material; negative means Black is ahead */
  materialDiff: number;
}

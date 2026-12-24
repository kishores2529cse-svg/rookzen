import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { STARTING_FEN } from '@rookzen/shared';

const playerSlotSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    handle: { type: String, default: 'waiting' },
    displayName: { type: String, default: 'Waiting for opponent' },
    avatarUrl: { type: String, default: null },
    ratingBefore: { type: Number, default: 1500 },
    ratingAfter: { type: Number, default: null },
    ratingDelta: { type: Number, default: null },
    isBot: { type: Boolean, default: false },
    botLevel: { type: Number, default: null },
    connected: { type: Boolean, default: false },
    disconnectedAt: { type: Date, default: null },
  },
  { _id: false },
);

const timeControlSubSchema = new Schema(
  {
    label: { type: String, enum: ['1+0', '3+2', '5+0', '10+0', '15+10'], required: true },
    initialMs: { type: Number, required: true },
    incrementMs: { type: Number, required: true },
    category: { type: String, enum: ['bullet', 'blitz', 'rapid', 'classical'], required: true },
    name: { type: String, required: true },
  },
  { _id: false },
);

const lastMoveSchema = new Schema(
  {
    from: { type: String, required: true },
    to: { type: String, required: true },
    san: { type: String, required: true },
    uci: { type: String, required: true },
  },
  { _id: false },
);

const gameSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true },
    inviteCode: { type: String, default: undefined },
    mode: {
      type: String,
      enum: ['online_rated', 'online_casual', 'invite', 'bot_online'],
      required: true,
    },
    timeControl: { type: timeControlSubSchema, required: true },
    status: {
      type: String,
      enum: ['waiting', 'active', 'finished', 'aborted'],
      default: 'waiting',
      required: true,
    },
    white: { type: playerSlotSchema, default: () => ({}) },
    black: { type: playerSlotSchema, default: () => ({}) },
    creatorColorPref: {
      type: String,
      enum: ['white', 'black', 'random'],
      default: 'random',
      required: true,
    },
    fen: { type: String, default: STARTING_FEN, required: true },
    pgn: { type: String, default: '' },
    turn: { type: String, enum: ['w', 'b'], default: 'w', required: true },
    plyCount: { type: Number, default: 0, required: true },
    lastMove: { type: lastMoveSchema, default: null },
    whiteTimeMs: { type: Number, required: true },
    blackTimeMs: { type: Number, required: true },
    turnStartedAt: { type: Date, default: null },
    drawOfferBy: { type: String, enum: ['w', 'b', null], default: null },
    rematchOfferBy: { type: String, enum: ['w', 'b', null], default: null },
    nextGamePublicId: { type: String, default: null },
    result: { type: String, enum: ['1-0', '0-1', '1/2-1/2', '*', null], default: '*' },
    termination: {
      type: String,
      enum: [
        'checkmate',
        'resignation',
        'timeout',
        'abandonment',
        'draw_agreement',
        'stalemate',
        'threefold',
        'fifty_move',
        'insufficient_material',
        'abort',
        null,
      ],
      default: null,
    },
    rated: { type: Boolean, default: false, required: true },
    ratingsUpdated: { type: Boolean, default: false, required: true },
    botLevel: { type: Number, default: null },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'games',
  },
);

gameSchema.index({ inviteCode: 1 }, { unique: true, sparse: true });
gameSchema.index({ status: 1, 'white.disconnectedAt': 1 });
gameSchema.index({ status: 1, 'black.disconnectedAt': 1 });
gameSchema.index({ status: 1, turnStartedAt: 1 });
gameSchema.index({ 'white.userId': 1, endedAt: -1 });
gameSchema.index({ 'black.userId': 1, endedAt: -1 });

export type GameDoc = mongoose.HydratedDocument<InferSchemaType<typeof gameSchema>>;
export const Game: Model<GameDoc> =
  (mongoose.models.Game as Model<GameDoc>) ?? mongoose.model<GameDoc>('Game', gameSchema);

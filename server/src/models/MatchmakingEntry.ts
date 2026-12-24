import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const matchmakingEntrySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    socketId: { type: String, required: true },
    timeControlLabel: {
      type: String,
      enum: ['1+0', '3+2', '5+0', '10+0', '15+10'],
      required: true,
    },
    category: {
      type: String,
      enum: ['bullet', 'blitz', 'rapid', 'classical'],
      required: true,
    },
    rating: { type: Number, required: true },
    rd: { type: Number, required: true },
    joinedAt: { type: Date, default: Date.now, required: true },
  },
  {
    collection: 'matchmaking_entries',
  },
);

matchmakingEntrySchema.index({ timeControlLabel: 1, rating: 1 });
// Automatically expire stale queue entries after 3 minutes
matchmakingEntrySchema.index({ joinedAt: 1 }, { expireAfterSeconds: 180 });

export type MatchmakingEntryDoc = InferSchemaType<typeof matchmakingEntrySchema> & {
  _id: mongoose.Types.ObjectId;
};
export const MatchmakingEntry: Model<MatchmakingEntryDoc> =
  (mongoose.models.MatchmakingEntry as Model<MatchmakingEntryDoc>) ??
  mongoose.model<MatchmakingEntryDoc>('MatchmakingEntry', matchmakingEntrySchema);

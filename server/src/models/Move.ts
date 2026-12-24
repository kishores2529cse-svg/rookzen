import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const moveSchema = new Schema(
  {
    gameId: { type: Schema.Types.ObjectId, ref: 'Game', required: true },
    ply: { type: Number, required: true },
    color: { type: String, enum: ['w', 'b'], required: true },
    uci: { type: String, required: true },
    san: { type: String, required: true },
    fenAfter: { type: String, required: true },
    timeLeftMs: { type: Number, required: true },
    playedAt: { type: Date, default: Date.now, required: true },
  },
  {
    collection: 'moves',
  },
);

moveSchema.index({ gameId: 1, ply: 1 }, { unique: true });

export type MoveDoc = InferSchemaType<typeof moveSchema> & { _id: mongoose.Types.ObjectId };
export const Move: Model<MoveDoc> =
  (mongoose.models.Move as Model<MoveDoc>) ?? mongoose.model<MoveDoc>('Move', moveSchema);

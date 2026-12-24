import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { RATING_DEFAULTS } from '@rookzen/shared';

const ratingStateSchema = new Schema(
  {
    rating: { type: Number, default: RATING_DEFAULTS.rating, required: true },
    rd: { type: Number, default: RATING_DEFAULTS.rd, required: true },
    volatility: { type: Number, default: RATING_DEFAULTS.volatility, required: true },
    games: { type: Number, default: 0, required: true },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    handle: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 32,
    },
    isGuest: { type: Boolean, default: true, required: true },
    googleId: { type: String, default: undefined },
    email: { type: String, default: undefined, lowercase: true, trim: true },
    avatarUrl: { type: String, default: null },
    guestSessionHash: { type: String, default: undefined },
    ratings: {
      bullet: { type: ratingStateSchema, default: () => ({ ...RATING_DEFAULTS }) },
      blitz: { type: ratingStateSchema, default: () => ({ ...RATING_DEFAULTS }) },
      rapid: { type: ratingStateSchema, default: () => ({ ...RATING_DEFAULTS }) },
      classical: { type: ratingStateSchema, default: () => ({ ...RATING_DEFAULTS }) },
    },
    stats: {
      wins: { type: Number, default: 0, required: true },
      losses: { type: Number, default: 0, required: true },
      draws: { type: Number, default: 0, required: true },
    },
  },
  {
    timestamps: true,
    collection: 'users',
  },
);

userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ guestSessionHash: 1 }, { sparse: true });

export type UserDoc = mongoose.HydratedDocument<InferSchemaType<typeof userSchema>>;
export const User: Model<UserDoc> =
  (mongoose.models.User as Model<UserDoc>) ?? mongoose.model<UserDoc>('User', userSchema);

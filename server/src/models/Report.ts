import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const reportSchema = new Schema(
  {
    gameId: { type: Schema.Types.ObjectId, ref: 'Game', required: true },
    gamePublicId: { type: String, required: true },
    messageId: { type: String, default: null },
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reportedUserId: { type: String, default: null },
    reason: {
      type: String,
      enum: ['harassment', 'profanity', 'spam', 'cheating', 'other'],
      required: true,
    },
    details: { type: String, default: '', maxlength: 500 },
    createdAt: { type: Date, default: Date.now, required: true },
  },
  {
    collection: 'reports',
  },
);

reportSchema.index({ createdAt: -1 });
reportSchema.index({ gameId: 1, reporterId: 1 });

export type ReportDoc = InferSchemaType<typeof reportSchema> & { _id: mongoose.Types.ObjectId };
export const Report: Model<ReportDoc> =
  (mongoose.models.Report as Model<ReportDoc>) ?? mongoose.model<ReportDoc>('Report', reportSchema);

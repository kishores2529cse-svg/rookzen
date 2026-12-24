import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const chatMessageSchema = new Schema(
  {
    gameId: { type: Schema.Types.ObjectId, ref: 'Game', required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    senderHandle: { type: String, required: true },
    senderColor: { type: String, enum: ['w', 'b'], required: true },
    text: { type: String, required: true, maxlength: 300 },
    flagged: { type: Boolean, default: false, required: true },
    createdAt: { type: Date, default: Date.now, required: true },
  },
  {
    collection: 'chat_messages',
  },
);

chatMessageSchema.index({ gameId: 1, createdAt: 1 });

export type ChatMessageDoc = InferSchemaType<typeof chatMessageSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const ChatMessage: Model<ChatMessageDoc> =
  (mongoose.models.ChatMessage as Model<ChatMessageDoc>) ??
  mongoose.model<ChatMessageDoc>('ChatMessage', chatMessageSchema);

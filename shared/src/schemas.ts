import { z } from 'zod';

export const timeControlLabelSchema = z.enum(['1+0', '3+2', '5+0', '10+0', '15+10']);
export const colorPrefSchema = z.enum(['white', 'black', 'random']);
export const promotionSchema = z.enum(['q', 'r', 'b', 'n']);
export const squareSchema = z.string().regex(/^[a-h][1-8]$/, { error: 'Invalid square coordinate' });
export const publicIdSchema = z.string().regex(/^[A-Za-z0-9_-]{4,32}$/, { error: 'Invalid game ID' });
export const inviteCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{4,24}$/, { error: 'Invalid invite code' });
export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, { error: 'Handle must be at least 3 characters' })
  .max(24, { error: 'Handle must be at most 24 characters' })
  .regex(/^[a-z0-9_]+$/, { error: 'Handle may only contain letters, numbers, and underscores' });

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, { error: 'Display name must be at least 2 characters' })
  .max(32, { error: 'Display name must be at most 32 characters' });

export const createGameSchema = z.object({
  timeControlLabel: timeControlLabelSchema.default('5+0'),
  colorPref: colorPrefSchema.default('random'),
  mode: z.enum(['invite', 'bot_online']).default('invite'),
  rated: z.boolean().optional(),
  botLevel: z.number().int().min(1).max(6).optional(),
});

export const updateProfileSchema = z.object({
  displayName: displayNameSchema.optional(),
  handle: handleSchema.optional(),
});

export const movePayloadSchema = z.object({
  publicId: publicIdSchema,
  from: squareSchema,
  to: squareSchema,
  promotion: promotionSchema.optional(),
  clientPly: z.number().int().min(0).max(2000).optional(),
});

export const gameIdPayloadSchema = z.object({
  publicId: publicIdSchema,
});

export const drawRespondSchema = z.object({
  publicId: publicIdSchema,
  accept: z.boolean(),
});

export const rematchRespondSchema = z.object({
  publicId: publicIdSchema,
  accept: z.boolean(),
});

export const chatSendSchema = z.object({
  publicId: publicIdSchema,
  text: z
    .string()
    .trim()
    .min(1, { error: 'Message cannot be empty' })
    .max(300, { error: 'Message must be 300 characters or fewer' }),
});

export const queueJoinSchema = z.object({
  timeControlLabel: timeControlLabelSchema,
});

export const reportCreateSchema = z.object({
  gameId: publicIdSchema,
  messageId: z.string().max(64).optional(),
  reportedUserId: z.string().max(64).optional(),
  reason: z.enum(['harassment', 'profanity', 'spam', 'cheating', 'other']),
  details: z.string().trim().max(500).optional().default(''),
});

export type CreateGameInput = z.infer<typeof createGameSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type MovePayloadInput = z.infer<typeof movePayloadSchema>;
export type ChatSendInput = z.infer<typeof chatSendSchema>;
export type ReportCreateInput = z.infer<typeof reportCreateSchema>;

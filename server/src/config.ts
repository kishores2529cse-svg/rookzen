import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().default(''),
  JWT_SECRET: z.string().min(16).default('dev-only-jwt-secret-change-me-in-production'),
  SOCKET_TOKEN_SECRET: z
    .string()
    .min(16)
    .default('dev-only-socket-secret-change-me-in-production'),
  OAUTH_STATE_SECRET: z
    .string()
    .min(16)
    .default('dev-only-oauth-state-secret-change-me-in-prod'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  SERVER_PUBLIC_URL: z.string().default('http://localhost:4000'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_CALLBACK_URL: z.string().default('http://localhost:5173/api/auth/google/callback'),
  COOKIE_SECURE: z
    .enum(['true', 'false', ''])
    .default('')
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('[config] Invalid environment variables:', z.prettifyError(parsed.error));
  process.exit(1);
}

const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  if (!raw.MONGODB_URI) {
    console.error('[config] MONGODB_URI is mandatory in production.');
    process.exit(1);
  }
  if (raw.JWT_SECRET.startsWith('dev-only-') || raw.SOCKET_TOKEN_SECRET.startsWith('dev-only-')) {
    console.error('[config] Production secrets must be explicitly set via environment variables.');
    process.exit(1);
  }
}

export const config = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  cookieSecure: raw.NODE_ENV === 'production' ? true : raw.COOKIE_SECURE,
  allowedOrigins: raw.CLIENT_ORIGIN.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  googleEnabled: Boolean(raw.GOOGLE_CLIENT_ID && raw.GOOGLE_CLIENT_SECRET),
};

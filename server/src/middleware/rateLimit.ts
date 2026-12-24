import rateLimit from 'express-rate-limit';

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.', code: 'RATE_LIMITED' },
});

export const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts.', code: 'RATE_LIMITED' },
});

export const reportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many reports submitted recently.', code: 'RATE_LIMITED' },
});

export const createGameLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many games created recently.', code: 'RATE_LIMITED' },
});

// Simple in-memory token bucket for Socket.IO events (moves, chat)
const buckets = new Map<string, { tokens: number; lastRefill: number }>();

export function allowSocketEvent(
  key: string,
  capacity: number,
  refillPerSecond: number,
): boolean {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) {
    b = { tokens: capacity - 1, lastRefill: now };
    buckets.set(key, b);
    return true;
  }
  const elapsedSec = (now - b.lastRefill) / 1000;
  b.tokens = Math.min(capacity, b.tokens + elapsedSec * refillPerSecond);
  b.lastRefill = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

// Periodically prune stale buckets
setInterval(() => {
  const cutoff = Date.now() - 5 * 60 * 1000;
  for (const [k, b] of buckets.entries()) {
    if (b.lastRefill < cutoff) buckets.delete(k);
  }
}, 5 * 60 * 1000).unref();

import crypto from 'node:crypto';
import {
  RATING_DEFAULTS,
  type AuthUser,
  type PublicUserProfile,
  type RatingsByCategory,
} from '@rookzen/shared';
import { User, type UserDoc } from '../models/User.js';
import { Game } from '../models/Game.js';
import { config } from '../config.js';

const ADJECTIVES = [
  'calm', 'amber', 'cedar', 'slate', 'ivory', 'crisp', 'maple', 'sage',
  'still', 'birch', 'quiet', 'brisk', 'linen', 'misty', 'stone', 'frost',
];

const NOUNS = [
  'rook', 'knight', 'bishop', 'pawn', 'castle', 'file', 'rank', 'gambit',
  'tempo', 'fork', 'endgame', 'center', 'opening', 'bridge', 'square', 'clock',
];

function randomHandleBase(): { handle: string; displayName: string } {
  const adj = ADJECTIVES[crypto.randomInt(0, ADJECTIVES.length)];
  const noun = NOUNS[crypto.randomInt(0, NOUNS.length)];
  const num = crypto.randomInt(100, 9999);
  const capAdj = adj[0].toUpperCase() + adj.slice(1);
  const capNoun = noun[0].toUpperCase() + noun.slice(1);
  return {
    handle: `${adj}_${noun}_${num}`,
    displayName: `${capAdj} ${capNoun}`,
  };
}

export async function generateUniqueHandle(preferred?: string): Promise<string> {
  if (preferred) {
    const clean = preferred
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 18);
    if (clean.length >= 3) {
      const exists = await User.exists({ handle: clean });
      if (!exists) return clean;
      for (let i = 0; i < 6; i += 1) {
        const candidate = `${clean}_${crypto.randomInt(10, 9999)}`.slice(0, 24);
        if (!(await User.exists({ handle: candidate }))) return candidate;
      }
    }
  }

  for (let i = 0; i < 12; i += 1) {
    const { handle } = randomHandleBase();
    if (!(await User.exists({ handle }))) return handle;
  }
  return `guest_${crypto.randomBytes(4).toString('hex')}`;
}

export async function createGuestUser(): Promise<UserDoc> {
  const generated = randomHandleBase();
  const handle = await generateUniqueHandle(generated.handle);
  const guestSessionHash = crypto.randomBytes(16).toString('hex');

  return User.create({
    handle,
    displayName: generated.displayName,
    isGuest: true,
    guestSessionHash,
    ratings: {
      bullet: { ...RATING_DEFAULTS },
      blitz: { ...RATING_DEFAULTS },
      rapid: { ...RATING_DEFAULTS },
      classical: { ...RATING_DEFAULTS },
    },
    stats: { wins: 0, losses: 0, draws: 0 },
  });
}

function mapRatings(user: UserDoc): RatingsByCategory {
  return {
    bullet: {
      rating: user.ratings?.bullet?.rating ?? 1500,
      rd: user.ratings?.bullet?.rd ?? 350,
      volatility: user.ratings?.bullet?.volatility ?? 0.06,
      games: user.ratings?.bullet?.games ?? 0,
    },
    blitz: {
      rating: user.ratings?.blitz?.rating ?? 1500,
      rd: user.ratings?.blitz?.rd ?? 350,
      volatility: user.ratings?.blitz?.volatility ?? 0.06,
      games: user.ratings?.blitz?.games ?? 0,
    },
    rapid: {
      rating: user.ratings?.rapid?.rating ?? 1500,
      rd: user.ratings?.rapid?.rd ?? 350,
      volatility: user.ratings?.rapid?.volatility ?? 0.06,
      games: user.ratings?.rapid?.games ?? 0,
    },
    classical: {
      rating: user.ratings?.classical?.rating ?? 1500,
      rd: user.ratings?.classical?.rd ?? 350,
      volatility: user.ratings?.classical?.volatility ?? 0.06,
      games: user.ratings?.classical?.games ?? 0,
    },
  };
}

export function toAuthUser(user: UserDoc): AuthUser {
  return {
    id: user._id.toString(),
    handle: user.handle,
    displayName: user.displayName,
    isGuest: user.isGuest,
    email: user.email ?? null,
    avatarUrl: user.avatarUrl ?? null,
    ratings: mapRatings(user),
    stats: {
      wins: user.stats?.wins ?? 0,
      losses: user.stats?.losses ?? 0,
      draws: user.stats?.draws ?? 0,
    },
    googleEnabled: config.googleEnabled,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toPublicProfile(user: UserDoc): PublicUserProfile {
  return {
    handle: user.handle,
    displayName: user.displayName,
    isGuest: user.isGuest,
    avatarUrl: user.avatarUrl ?? null,
    ratings: mapRatings(user),
    stats: {
      wins: user.stats?.wins ?? 0,
      losses: user.stats?.losses ?? 0,
      draws: user.stats?.draws ?? 0,
    },
    createdAt: user.createdAt.toISOString(),
  };
}

/**
 * Links or upgrades a Google profile to the user's account:
 * - If Google ID already belongs to a saved account: signs into that account, AND if the caller
 *   had an active guest account with games, reassigns those games to the Google account so no
 *   history is lost.
 * - Otherwise, if the caller is currently a guest: upgrades the guest document in place so
 *   all games, ratings, and stats stay intact automatically!
 * - Otherwise: creates a new Google account.
 */
export async function upsertGoogleUser(params: {
  googleId: string;
  email: string;
  name: string;
  picture?: string | null;
  currentGuestUserId?: string | null;
}): Promise<UserDoc> {
  const existingGoogle = await User.findOne({ googleId: params.googleId });
  const currentGuest = params.currentGuestUserId
    ? await User.findById(params.currentGuestUserId)
    : null;

  if (existingGoogle) {
    existingGoogle.email = params.email;
    if (params.picture) existingGoogle.avatarUrl = params.picture;
    if (currentGuest && currentGuest.isGuest && !currentGuest._id.equals(existingGoogle._id)) {
      // Preserve any guest games under the existing Google account
      await Game.updateMany(
        { 'white.userId': currentGuest._id },
        {
          $set: {
            'white.userId': existingGoogle._id,
            'white.handle': existingGoogle.handle,
            'white.displayName': existingGoogle.displayName,
          },
        },
      );
      await Game.updateMany(
        { 'black.userId': currentGuest._id },
        {
          $set: {
            'black.userId': existingGoogle._id,
            'black.handle': existingGoogle.handle,
            'black.displayName': existingGoogle.displayName,
          },
        },
      );
      existingGoogle.stats = {
        wins: (existingGoogle.stats?.wins ?? 0) + (currentGuest.stats?.wins ?? 0),
        losses: (existingGoogle.stats?.losses ?? 0) + (currentGuest.stats?.losses ?? 0),
        draws: (existingGoogle.stats?.draws ?? 0) + (currentGuest.stats?.draws ?? 0),
      };
    }
    await existingGoogle.save();
    return existingGoogle;
  }

  if (currentGuest && currentGuest.isGuest) {
    // Seamless in-place upgrade: keeps ObjectId, all games, ratings, and stats!
    currentGuest.isGuest = false;
    currentGuest.googleId = params.googleId;
    currentGuest.email = params.email;
    if (params.name) {
      currentGuest.displayName = params.name.trim().slice(0, 32) || currentGuest.displayName;
    }
    if (params.picture) {
      currentGuest.avatarUrl = params.picture;
    }
    await currentGuest.save();
    return currentGuest;
  }

  const baseHandle = params.email.split('@')[0] || params.name;
  const handle = await generateUniqueHandle(baseHandle);

  return User.create({
    handle,
    displayName: params.name.trim().slice(0, 32) || handle,
    isGuest: false,
    googleId: params.googleId,
    email: params.email,
    avatarUrl: params.picture ?? null,
    ratings: {
      bullet: { ...RATING_DEFAULTS },
      blitz: { ...RATING_DEFAULTS },
      rapid: { ...RATING_DEFAULTS },
      classical: { ...RATING_DEFAULTS },
    },
    stats: { wins: 0, losses: 0, draws: 0 },
  });
}

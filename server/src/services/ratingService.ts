import { RATING_DEFAULTS, updatePairRatings, type RatingState, type TimeCategory } from '@rookzen/shared';
import { Game } from '../models/Game.js';
import { User } from '../models/User.js';

export interface RatingUpdateSummary {
  applied: boolean;
  whiteDelta: number | null;
  blackDelta: number | null;
  whiteAfter: number | null;
  blackAfter: number | null;
}

/**
 * Applies Glicko-2 ratings and W/L/D stats for a finished game STRICTLY ONCE.
 * Guarded by an atomic conditional findOneAndUpdate on `{ ratingsUpdated: false }`,
 * so retries, restarts, or simultaneous finish events can never double-rate a game.
 */
export async function applyGameRatingsOnce(gameId: string): Promise<RatingUpdateSummary> {
  // Atomically claim the right to update ratings/stats for this game
  const claimed = await Game.findOneAndUpdate(
    {
      _id: gameId,
      status: 'finished',
      ratingsUpdated: false,
    },
    {
      $set: { ratingsUpdated: true },
    },
    { new: true },
  );

  if (!claimed) {
    return {
      applied: false,
      whiteDelta: null,
      blackDelta: null,
      whiteAfter: null,
      blackAfter: null,
    };
  }

  const result = claimed.result;
  if (result !== '1-0' && result !== '0-1' && result !== '1/2-1/2') {
    return {
      applied: false,
      whiteDelta: null,
      blackDelta: null,
      whiteAfter: null,
      blackAfter: null,
    };
  }

  const whiteUserId = claimed.white.userId;
  const blackUserId = claimed.black.userId;
  const whiteIsBot = claimed.white.isBot;
  const blackIsBot = claimed.black.isBot;

  // Update W/L/D stats for non-bot human players on every finished game (even casual/invite)
  if (whiteUserId && !whiteIsBot) {
    const inc =
      result === '1-0'
        ? { 'stats.wins': 1 }
        : result === '0-1'
          ? { 'stats.losses': 1 }
          : { 'stats.draws': 1 };
    await User.updateOne({ _id: whiteUserId }, { $inc: inc });
  }
  if (blackUserId && !blackIsBot) {
    const inc =
      result === '0-1'
        ? { 'stats.wins': 1 }
        : result === '1-0'
          ? { 'stats.losses': 1 }
          : { 'stats.draws': 1 };
    await User.updateOne({ _id: blackUserId }, { $inc: inc });
  }

  // Only rated human-vs-human games affect Glicko-2 ratings
  if (!claimed.rated || whiteIsBot || blackIsBot || !whiteUserId || !blackUserId) {
    return {
      applied: false,
      whiteDelta: null,
      blackDelta: null,
      whiteAfter: null,
      blackAfter: null,
    };
  }

  if (whiteUserId.equals(blackUserId)) {
    return {
      applied: false,
      whiteDelta: null,
      blackDelta: null,
      whiteAfter: null,
      blackAfter: null,
    };
  }

  const [whiteUser, blackUser] = await Promise.all([
    User.findById(whiteUserId),
    User.findById(blackUserId),
  ]);

  if (!whiteUser || !blackUser) {
    return {
      applied: false,
      whiteDelta: null,
      blackDelta: null,
      whiteAfter: null,
      blackAfter: null,
    };
  }

  const category = claimed.timeControl.category as TimeCategory;
  const whiteCurrent: RatingState = whiteUser.ratings?.[category] ?? { ...RATING_DEFAULTS };
  const blackCurrent: RatingState = blackUser.ratings?.[category] ?? { ...RATING_DEFAULTS };

  const updated = updatePairRatings(whiteCurrent, blackCurrent, result);

  await Promise.all([
    User.updateOne(
      { _id: whiteUserId },
      { $set: { [`ratings.${category}`]: updated.white } },
    ),
    User.updateOne(
      { _id: blackUserId },
      { $set: { [`ratings.${category}`]: updated.black } },
    ),
    Game.updateOne(
      { _id: claimed._id },
      {
        $set: {
          'white.ratingAfter': updated.white.rating,
          'white.ratingDelta': updated.whiteDelta,
          'black.ratingAfter': updated.black.rating,
          'black.ratingDelta': updated.blackDelta,
        },
      },
    ),
  ]);

  return {
    applied: true,
    whiteDelta: updated.whiteDelta,
    blackDelta: updated.blackDelta,
    whiteAfter: updated.white.rating,
    blackAfter: updated.black.rating,
  };
}

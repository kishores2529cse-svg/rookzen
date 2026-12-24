import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { Router } from 'express';
import { updateProfileSchema } from '@rookzen/shared';
import { config } from '../config.js';
import {
  AUTH_COOKIE_NAME,
  OAUTH_STATE_COOKIE,
  authCookieOptions,
  clearAuthCookie,
  loadOptionalUser,
  requireUser,
  setAuthCookie,
  signSocketToken,
  verifySessionToken,
  type AuthedRequest,
} from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../middleware/error.js';
import { User } from '../models/User.js';
import { createGuestUser, toAuthUser, upsertGoogleUser } from '../services/authService.js';

export const authRouter = Router();

authRouter.post('/guest', authLimiter, loadOptionalUser, async (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.user) {
    res.json({ user: toAuthUser(req.user) });
    return;
  }
  const user = await createGuestUser();
  setAuthCookie(res, user);
  res.status(201).json({ user: toAuthUser(user) });
});

authRouter.get('/me', loadOptionalUser, (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!req.user) {
    res.json({ user: null, googleEnabled: config.googleEnabled });
    return;
  }
  res.json({ user: toAuthUser(req.user), googleEnabled: config.googleEnabled });
});

authRouter.post('/logout', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  clearAuthCookie(res);
  res.json({ ok: true });
});

authRouter.post('/socket-token', requireUser, (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const token = signSocketToken(req.user!);
  res.json({ token, expiresInSec: 120 });
});

authRouter.patch('/profile', requireUser, async (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const data = updateProfileSchema.parse(req.body);
  const user = req.user!;

  if (data.handle && data.handle !== user.handle) {
    const taken = await User.exists({ handle: data.handle, _id: { $ne: user._id } });
    if (taken) {
      throw new HttpError(409, 'That handle is already taken', 'HANDLE_TAKEN');
    }
    user.handle = data.handle;
  }

  if (data.displayName) {
    user.displayName = data.displayName;
  }

  await user.save();
  res.json({ user: toAuthUser(user) });
});

function createOAuthClient(): OAuth2Client {
  return new OAuth2Client(
    config.GOOGLE_CLIENT_ID,
    config.GOOGLE_CLIENT_SECRET,
    config.GOOGLE_CALLBACK_URL,
  );
}

authRouter.get('/google', authLimiter, loadOptionalUser, (req: AuthedRequest, res) => {
  if (!config.googleEnabled) {
    throw new HttpError(501, 'Google sign-in is not configured on this server', 'GOOGLE_DISABLED');
  }

  const stateNonce = crypto.randomBytes(24).toString('hex');
  const returnToRaw = typeof req.query.returnTo === 'string' ? req.query.returnTo : '/';
  const safeReturnTo =
    returnToRaw.startsWith('/') && !returnToRaw.startsWith('//') ? returnToRaw : '/';

  const signedState = jwt.sign(
    {
      nonce: stateNonce,
      guestUserId: req.user?.isGuest ? req.user._id.toString() : null,
      returnTo: safeReturnTo,
    },
    config.OAUTH_STATE_SECRET,
    { expiresIn: '10m' },
  );

  res.cookie(OAUTH_STATE_COOKIE, signedState, authCookieOptions(10 * 60 * 1000));

  const client = createOAuthClient();
  const url = client.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    state: stateNonce,
    prompt: 'select_account',
  });

  res.redirect(url);
});

authRouter.get('/google/callback', authLimiter, async (req, res) => {
  const clientOrigin = config.allowedOrigins[0] ?? 'http://localhost:5173';
  const redirectWithError = (code: string) => {
    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });
    res.redirect(`${clientOrigin}/?authError=${encodeURIComponent(code)}`);
  };

  if (!config.googleEnabled) {
    redirectWithError('google_disabled');
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const cookieState = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;

  if (!code || !state || !cookieState) {
    redirectWithError('invalid_state');
    return;
  }

  let parsedState: { nonce: string; guestUserId: string | null; returnTo: string };
  try {
    parsedState = jwt.verify(cookieState, config.OAUTH_STATE_SECRET) as typeof parsedState;
  } catch {
    redirectWithError('state_expired');
    return;
  }

  if (parsedState.nonce !== state) {
    redirectWithError('state_mismatch');
    return;
  }

  try {
    const client = createOAuthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
      redirectWithError('missing_id_token');
      return;
    }

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: config.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      redirectWithError('invalid_google_profile');
      return;
    }

    // Fallback to checking current auth cookie if guest ID wasn't captured
    let guestId = parsedState.guestUserId;
    if (!guestId) {
      const existingCookie = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
      const decoded = existingCookie ? verifySessionToken(existingCookie) : null;
      if (decoded?.isGuest) guestId = decoded.sub;
    }

    const user = await upsertGoogleUser({
      googleId: payload.sub,
      email: payload.email,
      name: payload.name ?? payload.email.split('@')[0],
      picture: payload.picture ?? null,
      currentGuestUserId: guestId,
    });

    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });
    setAuthCookie(res, user);

    const targetPath =
      parsedState.returnTo && parsedState.returnTo.startsWith('/')
        ? parsedState.returnTo
        : `/u/${encodeURIComponent(user.handle)}`;
    res.redirect(`${clientOrigin}${targetPath}`);
  } catch (err) {
    console.error('[oauth] Google callback error:', err);
    redirectWithError('oauth_failed');
  }
});

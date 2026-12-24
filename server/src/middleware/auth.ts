import jwt from 'jsonwebtoken';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { User, type UserDoc } from '../models/User.js';
import { HttpError } from './error.js';

export const AUTH_COOKIE_NAME = 'rz_auth';
export const OAUTH_STATE_COOKIE = 'rz_oauth_state';

export interface AuthTokenPayload {
  sub: string;
  isGuest: boolean;
  typ: 'session';
}

export interface SocketTokenPayload {
  sub: string;
  handle: string;
  typ: 'socket';
}

export interface AuthedRequest extends Request {
  user?: UserDoc;
}

export function authCookieOptions(maxAgeMs = 1000 * 60 * 60 * 24 * 30): CookieOptions {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.COOKIE_SAME_SITE,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function signSessionToken(user: Pick<UserDoc, '_id' | 'isGuest'>): string {
  const payload: AuthTokenPayload = {
    sub: user._id.toString(),
    isGuest: user.isGuest,
    typ: 'session',
  };
  return jwt.sign(payload, config.JWT_SECRET, { expiresIn: '30d' });
}

export function verifySessionToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.JWT_SECRET) as AuthTokenPayload;
    if (decoded?.typ !== 'session' || !decoded.sub) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function signSocketToken(user: Pick<UserDoc, '_id' | 'handle'>): string {
  const payload: SocketTokenPayload = {
    sub: user._id.toString(),
    handle: user.handle,
    typ: 'socket',
  };
  return jwt.sign(payload, config.SOCKET_TOKEN_SECRET, { expiresIn: '2m' });
}

export function verifySocketToken(token: string): SocketTokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.SOCKET_TOKEN_SECRET) as SocketTokenPayload;
    if (decoded?.typ !== 'socket' || !decoded.sub) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, user: Pick<UserDoc, '_id' | 'isGuest'>): void {
  const token = signSessionToken(user);
  res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions());
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.COOKIE_SAME_SITE,
    path: '/',
  });
}

export async function loadOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
  if (!token) {
    next();
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    next();
    return;
  }
  try {
    const user = await User.findById(payload.sub);
    if (user) req.user = user;
  } catch {
    // Ignore invalid ObjectId
  }
  next();
}

export async function requireUser(req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
  if (!token) {
    next(new HttpError(401, 'Authentication required', 'UNAUTHORIZED'));
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    next(new HttpError(401, 'Session expired or invalid', 'UNAUTHORIZED'));
    return;
  }
  const user = await User.findById(payload.sub);
  if (!user) {
    next(new HttpError(401, 'Account not found', 'UNAUTHORIZED'));
    return;
  }
  req.user = user;
  next();
}

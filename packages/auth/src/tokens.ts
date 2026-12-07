import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { jwtVerify, SignJWT } from 'jose';

/** Access tokens are short-lived; a refresh token is required to continue. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** Absolute lifetime of a refresh family, counted from login. */
export const REFRESH_FAMILY_TTL_SECONDS = 7 * 24 * 60 * 60;

export const ACCESS_COOKIE = 'medcore_access';
export const REFRESH_COOKIE = 'medcore_refresh';

const encoder = new TextEncoder();

function secretKey(): Uint8Array {
  const secret = process.env.BETTER_AUTH_SECRET;

  if (!secret) {
    throw new Error('BETTER_AUTH_SECRET is not set');
  }

  return encoder.encode(secret);
}

function secureCookies(): boolean {
  return process.env.BETTER_AUTH_URL?.startsWith('https://') ?? false;
}

export interface AccessClaims {
  userId: string;
  sessionId: string;
}

export async function signAccessToken({ userId, sessionId }: AccessClaims): Promise<string> {
  return new SignJWT({ sid: sessionId }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(userId).setIssuedAt().setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`).setJti(randomUUID()).sign(secretKey());
}

export async function verifyAccessToken(token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });

    if (!payload.sub || typeof payload.sid !== 'string') {
      return null;
    }

    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    return null;
  }
}

/** Opaque, high-entropy refresh token. Only its hash is stored. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function accessCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: secureCookies(),
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  };
}

export function refreshCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: secureCookies(),
    path: '/',
    maxAge: Math.max(0, Math.floor(maxAge)),
  };
}

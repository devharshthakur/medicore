import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  verifyAccessToken,
} from '@medcore/auth/tokens';
import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { deleteCookie, getCookie, getRequestIP, type H3Event } from 'nitro/h3';

import { AppError } from './app-error.ts';

export interface AuthContext {
  user: typeof schema.user.$inferSelect;
  session: typeof schema.session.$inferSelect;
}

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export function clearAuthCookies(event: H3Event): void {
  deleteCookie(event, ACCESS_COOKIE, { path: '/' });
  deleteCookie(event, REFRESH_COOKIE, { path: '/' });
}

export function readAccessToken(event: H3Event): string | undefined {
  const header = event.req.headers.get('authorization');

  if (header?.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim();
  }

  return getCookie(event, ACCESS_COOKIE);
}

export async function authenticate(
  event: H3Event,
): Promise<AuthContext | null> {
  const token = readAccessToken(event);

  if (!token) {
    return null;
  }

  const claims = await verifyAccessToken(token);

  if (!claims) {
    return null;
  }

  const [row] = await db
    .select({ user: schema.user, session: schema.session })
    .from(schema.session)
    .innerJoin(schema.user, eq(schema.session.userId, schema.user.id))
    .where(eq(schema.session.id, claims.sessionId))
    .limit(1);

  if (
    !row ||
    row.session.userId !== claims.userId ||
    row.session.expiresAt.getTime() <= Date.now() ||
    row.user.banned
  ) {
    return null;
  }

  return row;
}

export async function requireAuth(event: H3Event): Promise<AuthContext> {
  const context = await authenticate(event);

  if (!context) {
    throw new AppError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized',
    });
  }

  return context;
}

export async function requireVerified(event: H3Event): Promise<AuthContext> {
  const context = await requireAuth(event);

  if (!context.user.emailVerified) {
    throw new AppError({
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Verify your email first',
    });
  }

  return context;
}

export function requireHospitalScope(
  context: AuthContext,
  hospitalId: string,
): void {
  if (context.user.role === 'super-admin') {
    return;
  }

  if (context.user.hospitalId !== hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }
}

export function assertTrustedOrigin(event: H3Event): void {
  const origin = event.req.headers.get('origin');

  if (!origin) {
    return;
  }

  const expected = process.env.BETTER_AUTH_URL;

  if (!expected || origin !== new URL(expected).origin) {
    throw new AppError({
      status: 403,
      code: 'UNTRUSTED_ORIGIN',
      message: 'Untrusted origin',
    });
  }
}

export function requestMeta(event: H3Event): RequestMeta {
  return {
    ipAddress:
      getRequestIP(event) ??
      event.req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      null,
    userAgent: event.req.headers.get('user-agent'),
  };
}

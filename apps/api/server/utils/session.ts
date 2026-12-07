import { randomUUID } from 'node:crypto';

import { ACCESS_COOKIE, verifyAccessToken } from '@medcore/auth/tokens';
import { db, schema, type AppRole } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { HTTPError } from 'nitro';
import { getCookie, getRequestIP, type H3Event } from 'nitro/h3';

export interface AuthContext {
  user: typeof schema.user.$inferSelect;
  session: typeof schema.session.$inferSelect;
}

function bearerToken(event: H3Event): string | undefined {
  const header = event.req.headers.get('authorization');

  if (header?.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim();
  }

  return getCookie(event, ACCESS_COOKIE);
}

/**
 * Verifies the short-lived access token and then the backing session. Checking
 * the session row makes a revoked device invalid immediately instead of at the
 * end of the access token's 15 minutes.
 */
export async function authenticate(event: H3Event): Promise<AuthContext | null> {
  const token = bearerToken(event);

  if (!token) {
    return null;
  }

  const claims = await verifyAccessToken(token);

  if (!claims) {
    return null;
  }

  const [row] = await db.select({ user: schema.user, session: schema.session }).from(schema.session).innerJoin(schema.user, eq(schema.session.userId, schema.user.id)).where(eq(schema.session.id, claims.sessionId)).limit(1);

  if (!row || row.session.userId !== claims.userId || row.session.expiresAt.getTime() <= Date.now() || row.user.banned) {
    return null;
  }

  return row;
}

export async function requireAuth(event: H3Event): Promise<AuthContext> {
  const context = await authenticate(event);

  if (!context) {
    throw new HTTPError({ status: 401, message: 'Unauthorized' });
  }

  return context;
}

export async function requireVerified(event: H3Event): Promise<AuthContext> {
  const context = await requireAuth(event);

  if (!context.user.emailVerified) {
    throw new HTTPError({ status: 403, message: 'Verify your email first' });
  }

  return context;
}

export function requireRole(context: AuthContext, roles: readonly AppRole[]): void {
  if (!roles.includes(context.user.role)) {
    throw new HTTPError({ status: 403, message: 'Forbidden' });
  }
}

/** Super Admin is cross-tenant; every other role stays inside its hospital. */
export function requireHospitalScope(context: AuthContext, hospitalId: string): void {
  if (context.user.role === 'super-admin') {
    return;
  }

  if (context.user.hospitalId !== hospitalId) {
    throw new HTTPError({ status: 403, message: 'Forbidden' });
  }
}

/**
 * Cookie-authenticated writes need CSRF protection. SameSite=Strict is the
 * first layer; a browser Origin must also match the configured web origin.
 */
export function assertTrustedOrigin(event: H3Event): void {
  const origin = event.req.headers.get('origin');

  if (!origin) {
    return;
  }

  const expected = process.env.BETTER_AUTH_URL;

  if (!expected || origin !== new URL(expected).origin) {
    throw new HTTPError({ status: 403, message: 'Untrusted origin' });
  }
}

export function requestMeta(event: H3Event) {
  return {
    ipAddress: getRequestIP(event) ?? event.req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    userAgent: event.req.headers.get('user-agent'),
  };
}

export async function recordAudit(
  event: H3Event,
  entry: {
    actorId?: string | null;
    hospitalId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const meta = requestMeta(event);

  await db.insert(schema.auditLog).values({
    id: randomUUID(),
    actorId: entry.actorId ?? null,
    hospitalId: entry.hospitalId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: entry.metadata,
  });
}

import { randomUUID } from 'node:crypto';

import { ACCESS_COOKIE, ACCESS_TOKEN_TTL_SECONDS, REFRESH_COOKIE, REFRESH_FAMILY_TTL_SECONDS, accessCookieOptions, generateRefreshToken, hashRefreshToken, refreshCookieOptions, signAccessToken } from '@medcore/auth/tokens';
import { db, schema } from '@medcore/db';
import { and, eq, isNull } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError, setCookie } from 'nitro/h3';
import { auth } from '#utils/auth.ts';
import { assertTrustedOrigin } from '#utils/session.ts';

/**
 * `POST /api/auth/token` - establishes the short-lived access token and the
 * device's refresh family after a Better Auth sign-in. The Better Auth session
 * cookie is the anchor; it is never accepted as application access.
 */
export default defineHandler(async (event) => {
  assertTrustedOrigin(event);

  const session = await auth.api.getSession({ headers: event.req.headers });

  if (!session) {
    throw new HTTPError({ status: 401, message: 'Unauthorized' });
  }

  if (!session.user.emailVerified) {
    throw new HTTPError({ status: 403, message: 'Verify your email first' });
  }

  const [account] = await db.select({ banned: schema.user.banned }).from(schema.user).where(eq(schema.user.id, session.user.id)).limit(1);

  if (!account || account.banned) {
    throw new HTTPError({ status: 403, message: 'Forbidden' });
  }

  const now = Date.now();
  const [existing] = await db.select().from(schema.refreshFamily).where(eq(schema.refreshFamily.sessionId, session.session.id)).limit(1);

  let family = existing;
  let absoluteExpiresAt: Date;

  if (family) {
    if (family.revokedAt || family.absoluteExpiresAt.getTime() <= now) {
      throw new HTTPError({ status: 401, message: 'Session expired' });
    }

    absoluteExpiresAt = family.absoluteExpiresAt;
  } else {
    absoluteExpiresAt = new Date(Math.min(session.session.createdAt.getTime() + REFRESH_FAMILY_TTL_SECONDS * 1000, session.session.expiresAt.getTime()));

    if (absoluteExpiresAt.getTime() <= now) {
      throw new HTTPError({ status: 401, message: 'Session expired' });
    }

    const [created] = await db
      .insert(schema.refreshFamily)
      .values({
        id: randomUUID(),
        sessionId: session.session.id,
        userId: session.user.id,
        absoluteExpiresAt,
        ipAddress: session.session.ipAddress ?? null,
        userAgent: session.session.userAgent ?? null,
      })
      .returning();

    family = created;
  }

  if (!family) {
    throw new HTTPError({ status: 500, message: 'Could not create the session family' });
  }

  // A repeated establish call replaces the unused refresh token so only one
  // token per family can be live at a time.
  await db
    .update(schema.refreshToken)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.refreshToken.familyId, family.id), isNull(schema.refreshToken.usedAt)));

  const refreshToken = generateRefreshToken();

  await db.insert(schema.refreshToken).values({
    id: randomUUID(),
    familyId: family.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: absoluteExpiresAt,
  });

  const accessToken = await signAccessToken({ userId: session.user.id, sessionId: session.session.id });
  const remaining = Math.max(0, Math.floor((absoluteExpiresAt.getTime() - now) / 1000));

  setCookie(event, ACCESS_COOKIE, accessToken, accessCookieOptions());
  setCookie(event, REFRESH_COOKIE, refreshToken, refreshCookieOptions(remaining));

  return {
    accessExpiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshExpiresAt: absoluteExpiresAt.toISOString(),
  };
});

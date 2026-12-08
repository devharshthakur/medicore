import { randomUUID } from 'node:crypto';

import { ACCESS_COOKIE, ACCESS_TOKEN_TTL_SECONDS, REFRESH_COOKIE, accessCookieOptions, generateRefreshToken, hashRefreshToken, refreshCookieOptions, signAccessToken } from '@medcore/auth/tokens';
import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError, deleteCookie, getCookie, setCookie } from 'nitro/h3';
import { assertTrustedOrigin, recordAudit } from '#utils/session.ts';

type Rotation = { ok: true; accessToken: string; refreshToken: string; remaining: number; userId: string; sessionId: string } | { ok: false; reason: 'invalid' | 'expired' } | { ok: false; reason: 'replay'; userId: string; sessionId: string };

function clearCookies(event: Parameters<typeof deleteCookie>[0]): void {
  deleteCookie(event, ACCESS_COOKIE, { path: '/' });
  deleteCookie(event, REFRESH_COOKIE, { path: '/' });
}

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);

  const presented = getCookie(event, REFRESH_COOKIE);

  if (!presented) {
    throw new HTTPError({ status: 401, message: 'Unauthorized' });
  }

  const presentedHash = hashRefreshToken(presented);

  const rotation = await db.transaction<Rotation>(async (tx) => {
    const [token] = await tx.select().from(schema.refreshToken).where(eq(schema.refreshToken.tokenHash, presentedHash)).limit(1).for('update');

    if (!token) {
      return { ok: false, reason: 'invalid' };
    }

    const [family] = await tx.select().from(schema.refreshFamily).where(eq(schema.refreshFamily.id, token.familyId)).limit(1).for('update');

    if (!family) {
      return { ok: false, reason: 'invalid' };
    }

    const now = new Date();

    if (token.usedAt) {
      await tx.update(schema.refreshFamily).set({ revokedAt: now, revokeReason: 'refresh-token-replay' }).where(eq(schema.refreshFamily.id, family.id));

      await tx.delete(schema.session).where(eq(schema.session.id, family.sessionId));
      return { ok: false, reason: 'replay', userId: family.userId, sessionId: family.sessionId };
    }

    if (family.revokedAt || family.absoluteExpiresAt.getTime() <= now.getTime() || token.expiresAt.getTime() <= now.getTime()) {
      await tx
        .update(schema.refreshFamily)
        .set({ revokedAt: family.revokedAt ?? now, revokeReason: family.revokeReason ?? 'expired' })
        .where(eq(schema.refreshFamily.id, family.id));
      return { ok: false, reason: 'expired' };
    }

    const [session] = await tx.select({ session: schema.session, user: schema.user }).from(schema.session).innerJoin(schema.user, eq(schema.session.userId, schema.user.id)).where(eq(schema.session.id, family.sessionId)).limit(1);

    if (!session || session.session.expiresAt.getTime() <= now.getTime() || session.user.banned || session.user.id !== family.userId) {
      await tx.update(schema.refreshFamily).set({ revokedAt: now, revokeReason: 'session-invalid' }).where(eq(schema.refreshFamily.id, family.id));
      return { ok: false, reason: 'invalid' };
    }

    const refreshToken = generateRefreshToken();
    const replacementId = randomUUID();

    await tx.update(schema.refreshToken).set({ usedAt: now, replacedByTokenId: replacementId }).where(eq(schema.refreshToken.id, token.id));
    await tx.insert(schema.refreshToken).values({
      id: replacementId,
      familyId: family.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: family.absoluteExpiresAt,
    });

    return {
      ok: true,
      accessToken: await signAccessToken({ userId: family.userId, sessionId: family.sessionId }),
      refreshToken,
      remaining: Math.max(0, Math.floor((family.absoluteExpiresAt.getTime() - now.getTime()) / 1000)),
      userId: family.userId,
      sessionId: family.sessionId,
    };
  });

  if (!rotation.ok) {
    clearCookies(event);

    if (rotation.reason === 'replay') {
      await recordAudit(event, {
        actorId: rotation.userId,
        action: 'auth.replay-revoke',
        entityType: 'session',
        entityId: rotation.sessionId,
        metadata: { revokeReason: 'refresh-token-replay' },
      });
    }

    throw new HTTPError({ status: 401, message: rotation.reason === 'replay' ? 'Refresh token reuse detected' : 'Session expired' });
  }

  setCookie(event, ACCESS_COOKIE, rotation.accessToken, accessCookieOptions());
  setCookie(event, REFRESH_COOKIE, rotation.refreshToken, refreshCookieOptions(rotation.remaining));

  return {
    accessExpiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshExpiresIn: rotation.remaining,
  };
});

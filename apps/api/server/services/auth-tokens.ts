import { randomUUID } from 'node:crypto';

import { auth } from '@medcore/auth/server';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_FAMILY_TTL_SECONDS,
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
  verifyAccessToken,
} from '@medcore/auth/tokens';
import { db, schema, writeAudit } from '@medcore/db';
import { and, eq, isNull } from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import type { RequestMeta } from '#utils/session.ts';

export interface IssuedAuthTokens {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  refreshRemainingSeconds: number;
  refreshExpiresAt: string;
}

export type RefreshRotationResult =
  | {
      ok: true;
      accessToken: string;
      refreshToken: string;
      accessExpiresIn: number;
      refreshExpiresIn: number;
    }
  | {
      ok: false;
      code: 'REFRESH_TOKEN_REPLAY' | 'SESSION_EXPIRED';
      message: string;
    };

type RotationOutcome =
  | { ok: true; accessToken: string; refreshToken: string; remaining: number }
  | { ok: false; reason: 'invalid' | 'expired' }
  | { ok: false; reason: 'replay'; userId: string; sessionId: string };

export async function issueAuthTokens(
  headers: Headers,
): Promise<IssuedAuthTokens> {
  const session = await auth.api.getSession({ headers });

  if (!session) {
    throw new AppError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized',
    });
  }

  if (!session.user.emailVerified) {
    throw new AppError({
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Verify your email first',
    });
  }

  const [account] = await db
    .select({ banned: schema.user.banned })
    .from(schema.user)
    .where(eq(schema.user.id, session.user.id))
    .limit(1);

  if (!account || account.banned) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  const now = Date.now();
  const [existing] = await db
    .select()
    .from(schema.refreshFamily)
    .where(eq(schema.refreshFamily.sessionId, session.session.id))
    .limit(1);

  let family = existing;
  let absoluteExpiresAt: Date;

  if (family) {
    if (family.revokedAt || family.absoluteExpiresAt.getTime() <= now) {
      throw new AppError({
        status: 401,
        code: 'SESSION_EXPIRED',
        message: 'Session expired',
      });
    }

    absoluteExpiresAt = family.absoluteExpiresAt;
  } else {
    absoluteExpiresAt = new Date(
      Math.min(
        session.session.createdAt.getTime() + REFRESH_FAMILY_TTL_SECONDS * 1000,
        session.session.expiresAt.getTime(),
      ),
    );

    if (absoluteExpiresAt.getTime() <= now) {
      throw new AppError({
        status: 401,
        code: 'SESSION_EXPIRED',
        message: 'Session expired',
      });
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
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Could not create the session family',
    });
  }

  await db
    .update(schema.refreshToken)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(schema.refreshToken.familyId, family.id),
        isNull(schema.refreshToken.usedAt),
      ),
    );

  const refreshToken = generateRefreshToken();

  await db.insert(schema.refreshToken).values({
    id: randomUUID(),
    familyId: family.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: absoluteExpiresAt,
  });

  const accessToken = await signAccessToken({
    userId: session.user.id,
    sessionId: session.session.id,
  });
  const refreshRemainingSeconds = Math.max(
    0,
    Math.floor((absoluteExpiresAt.getTime() - now) / 1000),
  );

  return {
    accessToken,
    refreshToken,
    accessExpiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshRemainingSeconds,
    refreshExpiresAt: absoluteExpiresAt.toISOString(),
  };
}

export async function rotateRefreshToken(
  presentedToken: string,
  meta: RequestMeta,
): Promise<RefreshRotationResult> {
  const presentedHash = hashRefreshToken(presentedToken);

  const rotation = await db.transaction<RotationOutcome>(async (tx) => {
    const [token] = await tx
      .select()
      .from(schema.refreshToken)
      .where(eq(schema.refreshToken.tokenHash, presentedHash))
      .limit(1)
      .for('update');

    if (!token) {
      return { ok: false, reason: 'invalid' };
    }

    const [family] = await tx
      .select()
      .from(schema.refreshFamily)
      .where(eq(schema.refreshFamily.id, token.familyId))
      .limit(1)
      .for('update');

    if (!family) {
      return { ok: false, reason: 'invalid' };
    }

    const now = new Date();

    if (token.usedAt) {
      await tx
        .update(schema.refreshFamily)
        .set({ revokedAt: now, revokeReason: 'refresh-token-replay' })
        .where(eq(schema.refreshFamily.id, family.id));
      await tx
        .delete(schema.session)
        .where(eq(schema.session.id, family.sessionId));
      return {
        ok: false,
        reason: 'replay',
        userId: family.userId,
        sessionId: family.sessionId,
      };
    }

    if (
      family.revokedAt ||
      family.absoluteExpiresAt.getTime() <= now.getTime() ||
      token.expiresAt.getTime() <= now.getTime()
    ) {
      await tx
        .update(schema.refreshFamily)
        .set({
          revokedAt: family.revokedAt ?? now,
          revokeReason: family.revokeReason ?? 'expired',
        })
        .where(eq(schema.refreshFamily.id, family.id));
      return { ok: false, reason: 'expired' };
    }

    const [session] = await tx
      .select({ session: schema.session, user: schema.user })
      .from(schema.session)
      .innerJoin(schema.user, eq(schema.session.userId, schema.user.id))
      .where(eq(schema.session.id, family.sessionId))
      .limit(1);

    if (
      !session ||
      session.session.expiresAt.getTime() <= now.getTime() ||
      session.user.banned ||
      session.user.id !== family.userId
    ) {
      await tx
        .update(schema.refreshFamily)
        .set({ revokedAt: now, revokeReason: 'session-invalid' })
        .where(eq(schema.refreshFamily.id, family.id));
      return { ok: false, reason: 'invalid' };
    }

    const refreshToken = generateRefreshToken();
    const replacementId = randomUUID();

    await tx
      .update(schema.refreshToken)
      .set({ usedAt: now, replacedByTokenId: replacementId })
      .where(eq(schema.refreshToken.id, token.id));
    await tx.insert(schema.refreshToken).values({
      id: replacementId,
      familyId: family.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: family.absoluteExpiresAt,
    });

    return {
      ok: true,
      accessToken: await signAccessToken({
        userId: family.userId,
        sessionId: family.sessionId,
      }),
      refreshToken,
      remaining: Math.max(
        0,
        Math.floor((family.absoluteExpiresAt.getTime() - now.getTime()) / 1000),
      ),
    };
  });

  if (!rotation.ok) {
    if (rotation.reason === 'replay') {
      await writeAudit({
        actorId: rotation.userId,
        hospitalId: null,
        action: 'auth.replay-revoke',
        entityType: 'session',
        entityId: rotation.sessionId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { revokeReason: 'refresh-token-replay' },
      });

      return {
        ok: false,
        code: 'REFRESH_TOKEN_REPLAY',
        message: 'Refresh token reuse detected',
      };
    }

    return { ok: false, code: 'SESSION_EXPIRED', message: 'Session expired' };
  }

  return {
    ok: true,
    accessToken: rotation.accessToken,
    refreshToken: rotation.refreshToken,
    accessExpiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshExpiresIn: rotation.remaining,
  };
}

export interface LogoutInput {
  headers: Headers;
  accessToken?: string;
  refreshToken?: string;
  meta: RequestMeta;
}

export interface LogoutResult {
  setCookies: string[];
}

async function revokeDirectSession(
  sessionId: string,
  userId: string,
  meta: RequestMeta,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(schema.refreshFamily)
      .set({ revokedAt: new Date(), revokeReason: 'logout' })
      .where(eq(schema.refreshFamily.sessionId, sessionId));

    const [deleted] = await tx
      .delete(schema.session)
      .where(
        and(
          eq(schema.session.id, sessionId),
          eq(schema.session.userId, userId),
        ),
      )
      .returning({ id: schema.session.id, userId: schema.session.userId });

    if (!deleted) {
      return;
    }

    const [account] = await tx
      .select({ hospitalId: schema.user.hospitalId })
      .from(schema.user)
      .where(eq(schema.user.id, deleted.userId))
      .limit(1);

    await writeAudit(
      {
        actorId: deleted.userId,
        hospitalId: account?.hospitalId ?? null,
        action: 'auth.logout',
        entityType: 'session',
        entityId: deleted.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx,
    );
  });
}

export async function revokeSessionForLogout({
  headers,
  accessToken,
  refreshToken,
  meta,
}: LogoutInput): Promise<LogoutResult> {
  const setCookies: string[] = [];
  const revokedSessionIds = new Set<string>();

  const betterAuthSession = await auth.api.getSession({ headers });

  if (betterAuthSession) {
    await db
      .update(schema.refreshFamily)
      .set({ revokedAt: new Date(), revokeReason: 'logout' })
      .where(eq(schema.refreshFamily.sessionId, betterAuthSession.session.id));
    const signOut = await auth.api.signOut({ headers, returnHeaders: true });
    setCookies.push(...signOut.headers.getSetCookie());
    revokedSessionIds.add(betterAuthSession.session.id);
  }

  const directTargets = new Map<string, string>();

  if (accessToken) {
    const claims = await verifyAccessToken(accessToken);

    if (claims && !revokedSessionIds.has(claims.sessionId)) {
      directTargets.set(claims.sessionId, claims.userId);
    }
  }

  if (refreshToken) {
    const [row] = await db
      .select({
        sessionId: schema.refreshFamily.sessionId,
        userId: schema.refreshFamily.userId,
      })
      .from(schema.refreshToken)
      .innerJoin(
        schema.refreshFamily,
        eq(schema.refreshToken.familyId, schema.refreshFamily.id),
      )
      .where(eq(schema.refreshToken.tokenHash, hashRefreshToken(refreshToken)))
      .limit(1);

    if (row && !revokedSessionIds.has(row.sessionId)) {
      directTargets.set(row.sessionId, row.userId);
    }
  }

  for (const [sessionId, userId] of directTargets) {
    await revokeDirectSession(sessionId, userId, meta);
  }

  return { setCookies };
}

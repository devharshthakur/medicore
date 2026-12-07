import { randomUUID } from 'node:crypto';

import { db, schema } from '@medcore/db';
import { eq, sql } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError } from 'nitro/h3';
import { z } from 'zod';
import { auth } from '#utils/auth.ts';
import { hashInvitationToken, isInvitableRole } from '#utils/invitations.ts';
import { assertTrustedOrigin, recordAudit } from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

const bodySchema = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(128),
});

type Outcome = { ok: true; userId: string; email: string; role: string; hospitalId: string } | { ok: false; reason: 'invalid' | 'used' | 'expired' | 'hospital' | 'role' | 'exists' };

/**
 * `POST /api/invitations/accept` - creates the invited account atomically.
 * The invitation row is locked, so concurrent accepts cannot both succeed,
 * and the stored hospital and role cannot be changed by the caller.
 */
export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const body = await readValidatedBody(event, bodySchema);
  const tokenHash = hashInvitationToken(body.token);
  const context = await auth.$context;
  const passwordHash = await context.password.hash(body.password);

  let outcome: Outcome;

  try {
    outcome = await db.transaction<Outcome>(async (tx) => {
      const [invitation] = await tx.select().from(schema.invitation).where(eq(schema.invitation.tokenHash, tokenHash)).limit(1).for('update');

      if (!invitation || !invitation.tokenHash) {
        return { ok: false, reason: 'invalid' };
      }

      if (invitation.status === 'accepted') {
        return { ok: false, reason: 'used' };
      }

      if (invitation.status !== 'pending') {
        return { ok: false, reason: 'invalid' };
      }

      const now = new Date();

      if (invitation.expiresAt.getTime() <= now.getTime()) {
        await tx.update(schema.invitation).set({ status: 'expired' }).where(eq(schema.invitation.id, invitation.id));
        return { ok: false, reason: 'expired' };
      }

      const [hospital] = await tx.select({ status: schema.hospital.status }).from(schema.hospital).where(eq(schema.hospital.id, invitation.organizationId)).limit(1);

      if (!hospital || hospital.status !== 'verified') {
        return { ok: false, reason: 'hospital' };
      }

      if (!invitation.role || !isInvitableRole(invitation.role)) {
        return { ok: false, reason: 'role' };
      }

      const [existing] = await tx
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(sql`lower(${schema.user.email}) = ${invitation.email}`)
        .limit(1);

      if (existing) {
        return { ok: false, reason: 'exists' };
      }

      const userId = randomUUID();

      await tx.insert(schema.user).values({
        id: userId,
        name: body.name,
        email: invitation.email,
        emailVerified: false,
        role: invitation.role,
        hospitalId: invitation.organizationId,
      });
      await tx.insert(schema.account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: passwordHash,
      });
      await tx.update(schema.invitation).set({ status: 'accepted', acceptedAt: now, acceptedByUserId: userId }).where(eq(schema.invitation.id, invitation.id));

      return { ok: true, userId, email: invitation.email, role: invitation.role, hospitalId: invitation.organizationId };
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      throw new HTTPError({ status: 409, message: 'An account with that email already exists' });
    }

    throw error;
  }

  if (!outcome.ok) {
    const messages: Record<typeof outcome.reason, [number, string]> = {
      invalid: [404, 'Invitation not found'],
      used: [409, 'Invitation already used'],
      expired: [410, 'Invitation expired'],
      hospital: [409, 'The hospital is not available'],
      role: [409, 'The invited role is no longer valid'],
      exists: [409, 'An account with that email already exists'],
    };
    const [status, message] = messages[outcome.reason];

    throw new HTTPError({ status, message });
  }

  let verificationSent = true;

  try {
    await auth.api.sendVerificationOTP({ body: { email: outcome.email, type: 'email-verification' } });
  } catch {
    // The account exists; the user can resend the code from the verification page.
    verificationSent = false;
  }

  await recordAudit(event, {
    actorId: outcome.userId,
    hospitalId: outcome.hospitalId,
    action: 'invitation.accept',
    entityType: 'user',
    entityId: outcome.userId,
    metadata: { role: outcome.role },
  });

  return Response.json(
    {
      user: { id: outcome.userId, email: outcome.email, role: outcome.role, hospitalId: outcome.hospitalId },
      verificationRequired: true,
      verificationSent,
    },
    { status: 201 },
  );
});

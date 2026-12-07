import { randomUUID } from 'node:crypto';

import { appRoles, db, schema } from '@medcore/db';
import { eq, sql } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError } from 'nitro/h3';
import { z } from 'zod';
import { sendLocalMail } from '@medcore/auth/mail';
import { allowedInviteRoles, generateInvitationToken, hashInvitationToken } from '#utils/invitations.ts';
import { assertTrustedOrigin, recordAudit, requireHospitalScope, requireVerified } from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

const bodySchema = z.object({
  email: z
    .email()
    .max(254)
    .transform((value) => value.trim().toLowerCase()),
  role: z.enum(appRoles),
  hospitalId: z.string().min(1).max(120).optional(),
});

/**
 * `POST /api/invitations` - scoped invitation creation.
 * - Super Admin invites Hospital Admins for a chosen hospital.
 * - Hospital Admin invites staff for its own hospital.
 * - Receptionist invites patients for its own hospital.
 */
export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);

  const body = await readValidatedBody(event, bodySchema);

  if (!allowedInviteRoles(context.user.role).includes(body.role)) {
    throw new HTTPError({ status: 403, message: `You cannot invite the ${body.role} role` });
  }

  if (context.user.role !== 'super-admin' && body.hospitalId && body.hospitalId !== context.user.hospitalId) {
    throw new HTTPError({ status: 403, message: 'You can only invite into your own hospital' });
  }

  const hospitalId = context.user.role === 'super-admin' ? body.hospitalId : context.user.hospitalId;

  if (!hospitalId) {
    throw new HTTPError({ status: 400, message: 'Choose a hospital' });
  }

  if (context.user.role === 'super-admin' && body.role !== 'hospital-admin') {
    throw new HTTPError({ status: 403, message: 'Super Admin invites Hospital Admins only' });
  }

  requireHospitalScope(context, hospitalId);

  const [hospital] = await db.select({ status: schema.hospital.status }).from(schema.hospital).where(eq(schema.hospital.id, hospitalId)).limit(1);

  if (!hospital) {
    throw new HTTPError({ status: 404, message: 'Hospital not found' });
  }

  if (hospital.status !== 'verified') {
    throw new HTTPError({ status: 409, message: 'The hospital must be verified first' });
  }

  const [existingUser] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(sql`lower(${schema.user.email}) = ${body.email}`)
    .limit(1);

  if (existingUser) {
    throw new HTTPError({ status: 409, message: 'An account with that email already exists' });
  }

  const token = generateInvitationToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const id = randomUUID();

  await db.transaction(async (tx) => {
    // Only one live invitation per email and hospital.
    await tx
      .update(schema.invitation)
      .set({ status: 'revoked' })
      .where(sql`${schema.invitation.organizationId} = ${hospitalId} and ${schema.invitation.email} = ${body.email} and ${schema.invitation.status} = 'pending'`);
    await tx.insert(schema.invitation).values({
      id,
      organizationId: hospitalId,
      email: body.email,
      role: body.role,
      status: 'pending',
      tokenHash: hashInvitationToken(token),
      expiresAt,
      inviterId: context.user.id,
    });
  });

  const link = `${process.env.BETTER_AUTH_URL}/auth/accept-invitation?token=${encodeURIComponent(token)}`;

  await sendLocalMail({
    to: body.email,
    subject: 'You are invited to MedCore',
    text: `You have been invited as ${body.role}. Open this single-use link within 24 hours: ${link}`,
  });

  await recordAudit(event, {
    actorId: context.user.id,
    hospitalId,
    action: 'invitation.create',
    entityType: 'invitation',
    entityId: id,
    metadata: { email: body.email, role: body.role },
  });

  return Response.json(
    {
      invitation: {
        id,
        email: body.email,
        role: body.role,
        hospitalId,
        expiresAt: expiresAt.toISOString(),
      },
    },
    { status: 201 },
  );
});

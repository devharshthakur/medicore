import { acceptInvitation } from '@medcore/organization/invitations';
import { defineHandler } from 'nitro';
import { HTTPError } from 'nitro/h3';
import { z } from 'zod';
import { auth } from '#utils/auth.ts';
import { assertTrustedOrigin, recordAudit } from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

const bodySchema = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(128),
});

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const body = await readValidatedBody(event, bodySchema);
  const context = await auth.$context;
  const outcome = await acceptInvitation(body, {
    hashPassword: (password) => context.password.hash(password),
    sendVerificationOTP: (email) => auth.api.sendVerificationOTP({ body: { email, type: 'email-verification' } }),
  });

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
      verificationSent: outcome.verificationSent,
    },
    { status: 201 },
  );
});

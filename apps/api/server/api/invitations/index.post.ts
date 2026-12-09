import { appRoles } from '@medcore/db';
import { assertInvitationRole, createInvitation } from '@medcore/organization/invitations';
import { defineHandler } from 'nitro';
import { HTTPError } from 'nitro/h3';
import { z } from 'zod';
import { sendLocalMail } from '@medcore/auth/mail';
import { requirePermission } from '#utils/permissions.ts';
import { throwOrganizationWorkflowError } from '#utils/organization.ts';
import { assertTrustedOrigin, requestMeta, requireHospitalScope, requireVerified } from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

const bodySchema = z.object({
  email: z
    .email()
    .max(254)
    .transform((value) => value.trim().toLowerCase()),
  role: z.enum(appRoles),
  hospitalId: z.string().min(1).max(120).optional(),
});

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'invitations.create');

  const body = await readValidatedBody(event, bodySchema);

  try {
    assertInvitationRole(context.user.role, body.role);
  } catch (error) {
    throwOrganizationWorkflowError(error, body.role);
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

  let invitation;

  try {
    invitation = await createInvitation(
      {
        email: body.email,
        role: body.role,
        hospitalId,
        inviterId: context.user.id,
        inviterRole: context.user.role,
        applicationUrl: process.env.BETTER_AUTH_URL,
      },
      {
        sendMail: sendLocalMail,
        audit: { actorId: context.user.id, ...requestMeta(event) },
      },
    );
  } catch (error) {
    throwOrganizationWorkflowError(error, body.role);
  }

  return Response.json({ invitation }, { status: 201 });
});

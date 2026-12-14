import { sendLocalMail } from '@medcore/auth/mail';
import { auth } from '@medcore/auth/server';
import { writeAudit } from '@medcore/db';
import {
  acceptInvitation,
  allowedInviteRoles,
  assertInvitationRole,
  createInvitation,
  listInvitations,
} from '@medcore/organization/invitations';
import type { ApiErrorCode } from '@medcore/shared/errors';
import type {
  AcceptInvitationInput,
  CreateInvitationInput,
  ListInvitationsQuery,
} from '@medcore/shared/schemas';
import type {
  AcceptInvitationResponse,
  InvitationListItemDto,
} from '@medcore/shared/types';

import { AppError } from '#utils/app-error.ts';
import { throwOrganizationWorkflowError } from '#utils/organization.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  requireHospitalScope,
  type AuthContext,
  type RequestMeta,
} from '#utils/session.ts';

const ACCEPT_INVITATION_ERRORS: Record<
  'invalid' | 'used' | 'expired' | 'hospital' | 'role' | 'exists',
  [number, ApiErrorCode, string]
> = {
  invalid: [404, 'INVITATION_NOT_FOUND', 'Invitation not found'],
  used: [409, 'INVITATION_ALREADY_USED', 'Invitation already used'],
  expired: [410, 'INVITATION_EXPIRED', 'Invitation expired'],
  hospital: [409, 'HOSPITAL_UNVERIFIED', 'The hospital is not available'],
  role: [409, 'INVITATION_ROLE_INVALID', 'The invited role is no longer valid'],
  exists: [
    409,
    'INVITATION_EXISTING_USER',
    'An account with that email already exists',
  ],
};

export async function listInvitationsForActor(
  actor: AuthContext,
  query: ListInvitationsQuery,
): Promise<InvitationListItemDto[]> {
  requirePermission(actor, 'invitations.list');

  if (actor.user.role === 'super-admin') {
    return listInvitations({
      hospitalId: query.hospitalId,
      roles: allowedInviteRoles('super-admin'),
    });
  }

  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  if (query.hospitalId && query.hospitalId !== actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  requireHospitalScope(actor, actor.user.hospitalId);

  return listInvitations({
    hospitalId: actor.user.hospitalId,
    roles: allowedInviteRoles(actor.user.role),
  });
}

export async function createInvitationForActor(
  actor: AuthContext,
  input: CreateInvitationInput,
  meta: RequestMeta,
) {
  requirePermission(actor, 'invitations.create');

  try {
    assertInvitationRole(actor.user.role, input.role);
  } catch (error) {
    throwOrganizationWorkflowError(error, input.role);
  }

  if (
    actor.user.role !== 'super-admin' &&
    input.hospitalId &&
    input.hospitalId !== actor.user.hospitalId
  ) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'You can only invite into your own hospital',
    });
  }

  const hospitalId =
    actor.user.role === 'super-admin'
      ? input.hospitalId
      : actor.user.hospitalId;

  if (!hospitalId) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Choose a hospital',
    });
  }

  if (actor.user.role === 'super-admin' && input.role !== 'hospital-admin') {
    throw new AppError({
      status: 403,
      code: 'INVITATION_ROLE_FORBIDDEN',
      message: 'Super Admin invites Hospital Admins only',
    });
  }

  requireHospitalScope(actor, hospitalId);

  const applicationUrl = process.env.BETTER_AUTH_URL;

  if (!applicationUrl) {
    throw new AppError({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Application URL is not configured',
    });
  }

  try {
    return await createInvitation(
      {
        email: input.email,
        role: input.role,
        hospitalId,
        inviterId: actor.user.id,
        inviterRole: actor.user.role,
        applicationUrl,
      },
      {
        sendMail: sendLocalMail,
        audit: { actorId: actor.user.id, ...meta },
      },
    );
  } catch (error) {
    throwOrganizationWorkflowError(error, input.role);
  }
}

export async function acceptInvitationRequest(
  input: AcceptInvitationInput,
  meta: RequestMeta,
): Promise<AcceptInvitationResponse> {
  const context = await auth.$context;
  const outcome = await acceptInvitation(input, {
    hashPassword: (password) => context.password.hash(password),
    sendVerificationOTP: (email) =>
      auth.api.sendVerificationOTP({
        body: { email, type: 'email-verification' },
      }),
  });

  if (!outcome.ok) {
    const [status, code, message] = ACCEPT_INVITATION_ERRORS[outcome.reason];

    throw new AppError({ status, code, message });
  }

  await writeAudit({
    actorId: outcome.userId,
    hospitalId: outcome.hospitalId,
    action: 'invitation.accept',
    entityType: 'user',
    entityId: outcome.userId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    metadata: { role: outcome.role },
  });

  return {
    user: {
      id: outcome.userId,
      email: outcome.email,
      role: outcome.role,
      hospitalId: outcome.hospitalId,
    },
    verificationRequired: true,
    verificationSent: outcome.verificationSent,
  };
}

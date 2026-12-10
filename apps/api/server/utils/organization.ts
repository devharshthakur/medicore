import { OrganizationWorkflowError } from '@medcore/organization/errors';
import type {
  ApiErrorCode,
  OrganizationWorkflowErrorCode,
} from '@medcore/shared/errors';

import { AppError } from './app-error.ts';

const workflowErrors: Record<
  OrganizationWorkflowErrorCode,
  [number, ApiErrorCode, string]
> = {
  hospital_create_failed: [
    500,
    'HOSPITAL_CREATE_FAILED',
    'Could not create the hospital',
  ],
  hospital_slug_taken: [
    409,
    'HOSPITAL_SLUG_TAKEN',
    'That slug is already in use',
  ],
  hospital_not_found: [404, 'HOSPITAL_NOT_FOUND', 'Hospital not found'],
  hospital_suspended: [
    409,
    'HOSPITAL_SUSPENDED',
    'A suspended hospital cannot be verified',
  ],
  invitation_role_forbidden: [
    403,
    'INVITATION_ROLE_FORBIDDEN',
    'You cannot invite this role',
  ],
  invitation_hospital_not_found: [
    404,
    'HOSPITAL_NOT_FOUND',
    'Hospital not found',
  ],
  invitation_hospital_unverified: [
    409,
    'HOSPITAL_UNVERIFIED',
    'The hospital must be verified first',
  ],
  invitation_existing_user: [
    409,
    'INVITATION_EXISTING_USER',
    'An account with that email already exists',
  ],
};

export function toOrganizationAppError(
  error: OrganizationWorkflowError,
  role?: string,
): AppError {
  const [status, code, message] = workflowErrors[error.code];

  return new AppError({
    status,
    code,
    message:
      error.code === 'invitation_role_forbidden' && role
        ? `You cannot invite the ${role} role`
        : message,
  });
}

export function throwOrganizationWorkflowError(
  error: unknown,
  role?: string,
): never {
  if (!(error instanceof OrganizationWorkflowError)) {
    throw error;
  }

  throw toOrganizationAppError(error, role);
}

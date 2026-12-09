import { OrganizationWorkflowError } from '@medcore/organization/errors';
import type { OrganizationWorkflowErrorCode } from '@medcore/organization/errors';
import { HTTPError } from 'nitro';

const workflowErrors: Record<OrganizationWorkflowErrorCode, [number, string]> = {
  hospital_create_failed: [500, 'Could not create the hospital'],
  hospital_slug_taken: [409, 'That slug is already in use'],
  hospital_not_found: [404, 'Hospital not found'],
  hospital_suspended: [409, 'A suspended hospital cannot be verified'],
  invitation_role_forbidden: [403, 'You cannot invite this role'],
  invitation_hospital_not_found: [404, 'Hospital not found'],
  invitation_hospital_unverified: [409, 'The hospital must be verified first'],
  invitation_existing_user: [409, 'An account with that email already exists'],
};

export function throwOrganizationWorkflowError(error: unknown, role?: string): never {
  if (!(error instanceof OrganizationWorkflowError)) {
    throw error;
  }

  const [status, message] = workflowErrors[error.code];

  throw new HTTPError({
    status,
    message: error.code === 'invitation_role_forbidden' && role ? `You cannot invite the ${role} role` : message,
  });
}

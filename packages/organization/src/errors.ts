export type OrganizationWorkflowErrorCode = 'hospital_create_failed' | 'hospital_slug_taken' | 'hospital_not_found' | 'hospital_suspended' | 'invitation_role_forbidden' | 'invitation_hospital_not_found' | 'invitation_hospital_unverified' | 'invitation_existing_user';

export class OrganizationWorkflowError extends Error {
  constructor(readonly code: OrganizationWorkflowErrorCode) {
    super(code);
    this.name = 'OrganizationWorkflowError';
  }
}

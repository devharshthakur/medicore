export { organizationPlugin } from './plugin';
export {
  createHospital,
  listAllHospitals,
  listVerifiedHospitals,
  verifyHospital,
} from './hospitals';
export {
  OrganizationWorkflowError,
  type OrganizationWorkflowErrorCode,
} from './errors';
export {
  MANAGED_STAFF_ROLES,
  isManagedStaffRole,
  type ManagedStaffRole,
} from './roles';
export {
  acceptInvitation,
  allowedInviteRoles,
  assertInvitationRole,
  createInvitation,
  generateInvitationToken,
  hashInvitationToken,
  isInvitableRole,
  listInvitations,
  type AcceptInvitationOutcome,
} from './invitations';

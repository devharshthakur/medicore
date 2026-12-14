export const ORGANIZATION_WORKFLOW_ERROR_CODES = [
  'hospital_create_failed',
  'hospital_slug_taken',
  'hospital_not_found',
  'hospital_suspended',
  'invitation_role_forbidden',
  'invitation_hospital_not_found',
  'invitation_hospital_unverified',
  'invitation_existing_user',
] as const;

export type OrganizationWorkflowErrorCode =
  (typeof ORGANIZATION_WORKFLOW_ERROR_CODES)[number];

export const API_ERROR_CODES = [
  'UNAUTHORIZED',
  'FORBIDDEN',
  'EMAIL_NOT_VERIFIED',
  'UNTRUSTED_ORIGIN',
  'SESSION_EXPIRED',
  'SESSION_NOT_FOUND',
  'REFRESH_TOKEN_REPLAY',
  'VALIDATION_ERROR',
  'INVALID_JSON',
  'BAD_REQUEST',
  'METHOD_NOT_ALLOWED',
  'NOT_FOUND',
  'CONFLICT',
  'GONE',
  'INTERNAL_ERROR',
  'HOSPITAL_CREATE_FAILED',
  'HOSPITAL_SLUG_TAKEN',
  'HOSPITAL_NOT_FOUND',
  'HOSPITAL_SUSPENDED',
  'HOSPITAL_UNVERIFIED',
  'INVITATION_ROLE_FORBIDDEN',
  'INVITATION_NOT_FOUND',
  'INVITATION_ALREADY_USED',
  'INVITATION_EXPIRED',
  'INVITATION_ROLE_INVALID',
  'INVITATION_EXISTING_USER',
  'USER_NOT_FOUND',
  'USER_ALREADY_DEACTIVATED',
  'USER_ROLE_UNCHANGED',
  'DEPARTMENT_NOT_FOUND',
  'DEPARTMENT_NAME_TAKEN',
  'DOCTOR_NOT_FOUND',
  'DOCTOR_ALREADY_EXISTS',
  'DOCTOR_LICENSE_TAKEN',
  'DOCTOR_USER_INVALID',
  'DOCTOR_DEPARTMENT_INVALID',
  'AVAILABILITY_OVERLAP',
  'AVAILABILITY_INVALID_RANGE',
  'PATIENT_NOT_FOUND',
  'PATIENT_ALREADY_EXISTS',
  'PATIENT_USER_INVALID',
  'PATIENT_MRN_TAKEN',
  'SLOT_UNAVAILABLE',
  'RATE_LIMITED',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorIssue {
  path: string;
  message: string;
}

export interface ApiErrorResponse {
  statusCode: number;
  code: ApiErrorCode;
  message: string;
  issues?: ApiErrorIssue[];
}

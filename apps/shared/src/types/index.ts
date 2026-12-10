import type { AppRole, HospitalStatus, InvitationStatus } from '../constants';

export interface VerifiedHospitalDto {
  id: string;
  name: string;
}

export interface VerifiedHospitalsResponse {
  hospitals: VerifiedHospitalDto[];
}

export interface HospitalDto {
  id: string;
  name: string;
  slug?: string;
  status: HospitalStatus | undefined;
  verifiedAt: string | Date | null | undefined;
}

export interface AdminHospitalDto {
  id: string;
  name: string;
  slug: string;
  status: HospitalStatus;
  verifiedAt: string | Date | null;
  createdAt: string | Date;
}

export interface AdminHospitalsResponse {
  hospitals: AdminHospitalDto[];
}

export interface HospitalResponse {
  hospital: HospitalDto;
}

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  hospitalId: string | null;
  hospitalName: string | null;
  emailVerified: boolean;
}

export interface UserProfileDto extends AuthUserDto {
  banned: boolean | null;
}

export interface ManagedUserDto extends UserProfileDto {
  createdAt: string | Date;
}

export interface ManagedUsersResponse {
  users: ManagedUserDto[];
}

export interface UpdateUserRoleResponse {
  user: {
    id: string;
    role: AppRole;
  };
}

export interface DeactivateUserResponse {
  user: {
    id: string;
    banned: boolean | null;
  };
}

export interface SessionSummaryDto {
  id: string;
  createdAt: string | Date;
  expiresAt: string | Date;
  ipAddress: string | null;
  userAgent: string | null;
  current: boolean;
}

export interface InvitationSummaryDto {
  id: string;
  email: string;
  role: AppRole;
  hospitalId: string;
  expiresAt: string;
}

export interface CreateInvitationResponse {
  invitation: InvitationSummaryDto;
}

export interface InvitationListItemDto {
  id: string;
  email: string;
  role: AppRole;
  status: InvitationStatus;
  hospitalId: string;
  hospitalName: string;
  createdAt: string | Date;
  expiresAt: string | Date;
  acceptedAt: string | Date | null;
}

export interface InvitationsResponse {
  invitations: InvitationListItemDto[];
}

export interface AcceptInvitationResponse {
  user: {
    id: string;
    email: string;
    role: string;
    hospitalId: string;
  };
  verificationRequired: true;
  verificationSent: boolean;
}

export interface TokenIssueResponse {
  accessExpiresIn: number;
  refreshExpiresAt: string;
}

export interface TokenRefreshResponse {
  accessExpiresIn: number;
  refreshExpiresIn: number;
}

export interface OkResponse {
  ok: true;
}

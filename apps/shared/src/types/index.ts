import type { AppRole, HospitalStatus } from '../constants';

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

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  hospitalId: string | null;
  emailVerified: boolean;
}

export interface UserProfileDto extends AuthUserDto {
  banned: boolean | null;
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

import type {
  AppointmentStatus,
  AppRole,
  BloodGroup,
  HospitalStatus,
  InvitationStatus,
  InvoiceCurrency,
  InvoiceStatus,
  PatientGender,
} from '../constants';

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
  timeZone: string;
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

export interface AddressDto {
  id: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface DepartmentDto {
  id: string;
  hospitalId: string;
  hospitalName: string;
  name: string;
  code: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface DepartmentsResponse {
  departments: DepartmentDto[];
}

export interface DepartmentResponse {
  department: DepartmentDto;
}

export interface CandidateUserDto {
  id: string;
  name: string;
  email: string;
  hospitalId: string;
  hospitalName: string;
  emailVerified: boolean;
}

export interface CandidatesResponse {
  candidates: CandidateUserDto[];
}

export interface DoctorDepartmentSummaryDto {
  id: string;
  name: string;
  code: string | null;
  isPrimary: boolean;
}

export interface DoctorAvailabilityDto {
  id: string;
  doctorId: string;
  departmentId: string;
  departmentName: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  isActive: boolean;
}

export interface DoctorDto {
  id: string;
  userId: string;
  hospitalId: string;
  hospitalName: string;
  name: string;
  email: string;
  specialisation: string;
  licenseNumber: string;
  qualification: string | null;
  experienceYears: number | null;
  consultationFeeCents: number;
  phone: string | null;
  bio: string | null;
  departments: DoctorDepartmentSummaryDto[];
  availability: DoctorAvailabilityDto[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface DoctorsResponse {
  doctors: DoctorDto[];
}

export interface DoctorResponse {
  doctor: DoctorDto;
}

export interface DoctorAvailabilityResponse {
  availability: DoctorAvailabilityDto[];
}

export interface PatientDto {
  id: string;
  userId: string;
  hospitalId: string;
  hospitalName: string;
  name: string;
  email: string;
  mrn: string;
  dateOfBirth: string;
  gender: PatientGender;
  bloodGroup: BloodGroup | null;
  phone: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
  address: AddressDto | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface PatientsResponse {
  patients: PatientDto[];
}

export interface PatientResponse {
  patient: PatientDto;
}

export interface OwnPatientResponse {
  patient: PatientDto | null;
}

export interface MedicalRecordEntryDto {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string | Date;
}

export interface MedicalRecordDto {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  appointmentStartsAt: string | Date;
  appointmentStatus: AppointmentStatus;
  entries: MedicalRecordEntryDto[];
  createdAt: string | Date;
}

export interface MedicalRecordsResponse {
  patientId: string;
  records: MedicalRecordDto[];
}

export interface InvoiceItemDto {
  id: string;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  amountMinor: number;
  position: number;
}

export interface InvoiceDto {
  id: string;
  hospitalId: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  patientMrn: string;
  doctorName: string;
  appointmentStartsAt: string | Date;
  appointmentStatus: AppointmentStatus;
  currency: InvoiceCurrency;
  status: InvoiceStatus;
  totalMinor: number;
  items: InvoiceItemDto[];
  finalizedAt: string | Date | null;
  paidAt: string | Date | null;
  receiptSentAt: string | Date | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface InvoiceResponse {
  invoice: InvoiceDto;
}

export interface InvoicesResponse {
  invoices: InvoiceDto[];
}

export interface BillingVisitDto {
  appointmentId: string;
  patientId: string;
  patientName: string;
  patientMrn: string;
  doctorName: string;
  appointmentStartsAt: string | Date;
  appointmentStatus: AppointmentStatus;
  invoiceId: string | null;
  invoiceStatus: InvoiceStatus | null;
  totalMinor: number | null;
}

export interface BillingVisitsResponse {
  visits: BillingVisitDto[];
}

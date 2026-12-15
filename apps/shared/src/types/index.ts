import type {
  AppointmentStatus,
  AppRole,
  BedStatus,
  BloodGroup,
  HospitalStatus,
  InvitationStatus,
  InsuranceClaimStatus,
  InvoiceCurrency,
  InvoiceItemSource,
  InvoiceStatus,
  LabOrderStatus,
  LabResultFlag,
  PatientGender,
  PrescriptionForm,
  RoomType,
  PrescriptionStatus,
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
  hasSignature: boolean;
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

export interface FamilyHistoryDto {
  diabetes: boolean;
  hypertension: boolean;
  cancer: boolean;
  cardiac: boolean;
}

export interface VaccinationDto {
  date: string;
  vaccineName: string;
  batchNumber: string;
  nextDueDate: string | null;
}

export interface MedicalRecordAttachmentDto {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedByName: string;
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
  chiefComplaint: string | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  pulse: number | null;
  temperatureC: number | null;
  spo2: number | null;
  heightCm: number | null;
  weightKg: number | null;
  bmi: number | null;
  diagnosisCode: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
  allergies: string[];
  adverseReactions: string[];
  medicationHistory: string[];
  familyHistory: FamilyHistoryDto | null;
  vaccinations: VaccinationDto[];
  clinicalUpdatedAt: string | Date | null;
  clinicalUpdatedByName: string | null;
  entries: MedicalRecordEntryDto[];
  attachments: MedicalRecordAttachmentDto[];
  createdAt: string | Date;
}

export interface MedicalRecordsResponse {
  patientId: string;
  records: MedicalRecordDto[];
}

export interface InvoiceItemDto {
  id: string;
  description: string;
  sourceType: InvoiceItemSource;
  sourceId: string | null;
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

export interface SuggestedChargeDto {
  description: string;
  quantity: number;
  unitPriceMinor: number;
  sourceType: InvoiceItemSource;
  sourceId: string;
}

export interface SuggestedChargesResponse {
  charges: SuggestedChargeDto[];
}

export interface InsuranceClaimDto {
  id: string;
  hospitalId: string;
  invoiceId: string;
  invoiceTotalMinor: number;
  patientId: string;
  patientName: string;
  insurerName: string;
  policyNumber: string;
  claimReference: string | null;
  claimedAmountMinor: number;
  approvedAmountMinor: number | null;
  status: InsuranceClaimStatus;
  notes: string | null;
  decidedAt: string | Date | null;
  createdAt: string | Date;
}

export interface InsuranceClaimResponse {
  claim: InsuranceClaimDto;
}

export interface InsuranceClaimsResponse {
  claims: InsuranceClaimDto[];
}

export interface MedicineBatchDto {
  id: string;
  batchNumber: string;
  manufactureDate: string;
  expiryDate: string;
  quantity: number;
  unitCostMinor: number;
  mrpMinor: number;
  isExpired: boolean;
  createdAt: string | Date;
}

export interface MedicineDto {
  id: string;
  hospitalId: string;
  name: string;
  genericName: string | null;
  form: PrescriptionForm;
  unit: string;
  reorderLevel: number;
  isActive: boolean;
  totalQuantity: number;
  availableQuantity: number;
  isLowStock: boolean;
  batches: MedicineBatchDto[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface MedicinesResponse {
  medicines: MedicineDto[];
}

export interface MedicineResponse {
  medicine: MedicineDto;
}

export interface PrescriptionItemDto {
  id: string;
  medicineId: string;
  medicineName: string;
  form: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  instructions: string | null;
  quantity: number;
  position: number;
}

export interface PrescriptionDto {
  id: string;
  hospitalId: string;
  recordId: string;
  doctorId: string;
  doctorName: string;
  patientId: string;
  patientName: string;
  patientMrn: string;
  status: PrescriptionStatus;
  items: PrescriptionItemDto[];
  verifiedAt: string | Date | null;
  dispensedAt: string | Date | null;
  createdAt: string | Date;
}

export interface PrescriptionResponse {
  prescription: PrescriptionDto;
}

export interface PrescriptionsResponse {
  prescriptions: PrescriptionDto[];
}

export interface LabTestDto {
  id: string;
  hospitalId: string;
  name: string;
  code: string;
  unit: string;
  referenceMinMale: number | null;
  referenceMaxMale: number | null;
  referenceMinFemale: number | null;
  referenceMaxFemale: number | null;
  priceMinor: number;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface LabTestsResponse {
  tests: LabTestDto[];
}

export interface LabTestResponse {
  test: LabTestDto;
}

export interface LabOrderItemDto {
  id: string;
  testId: string;
  testName: string;
  unit: string;
  resultValue: number | null;
  resultFlag: LabResultFlag | null;
  resultNote: string | null;
  referenceMin: number | null;
  referenceMax: number | null;
  position: number;
}

export interface LabOrderDto {
  id: string;
  hospitalId: string;
  recordId: string;
  patientId: string;
  patientName: string;
  patientMrn: string;
  doctorId: string;
  doctorName: string;
  status: LabOrderStatus;
  items: LabOrderItemDto[];
  hasReport: boolean;
  reportFileName: string | null;
  rejectionNote: string | null;
  receivedAt: string | Date | null;
  resultAt: string | Date | null;
  approvedAt: string | Date | null;
  createdAt: string | Date;
}

export interface LabOrderResponse {
  order: LabOrderDto;
}

export interface LabOrdersResponse {
  orders: LabOrderDto[];
}

export interface RoomDto {
  id: string;
  hospitalId: string;
  departmentId: string | null;
  departmentName: string | null;
  name: string;
  roomType: RoomType;
  dailyRateMinor: number;
  isActive: boolean;
  bedCount: number;
  occupiedCount: number;
  createdAt: string | Date;
}

export interface RoomsResponse {
  rooms: RoomDto[];
}

export interface RoomResponse {
  room: RoomDto;
}

export interface BedDto {
  id: string;
  hospitalId: string;
  roomId: string;
  roomName: string;
  label: string;
  status: BedStatus;
  currentAssignmentId: string | null;
  currentPatientId: string | null;
  currentPatientName: string | null;
  currentPatientMrn: string | null;
  admittedAt: string | Date | null;
}

export interface BedsResponse {
  beds: BedDto[];
}

export interface BedResponse {
  bed: BedDto;
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  entityType: string | null;
  entityId: string | null;
  readAt: string | Date | null;
  createdAt: string | Date;
}

export interface NotificationsResponse {
  notifications: NotificationDto[];
  unreadCount: number;
}

export interface AnalyticsDayPoint {
  date: string;
  value: number;
}

export interface AnalyticsOverviewDto {
  from: string;
  to: string;
  hospitalId: string;
  kpis: {
    patientsToday: number;
    revenueTodayMinor: number;
    activeDoctors: number;
    occupiedBeds: number;
    totalBeds: number;
    pendingLabApprovals: number;
    lowStockMedicines: number;
  };
  revenueByDay: AnalyticsDayPoint[];
  appointmentsByDay: AnalyticsDayPoint[];
  newPatientsByDay: AnalyticsDayPoint[];
}

export interface AuditEntryDto {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  hospitalId: string | null;
  ipAddress: string | null;
  createdAt: string | Date;
}

export interface AuditEntriesResponse {
  entries: AuditEntryDto[];
}

export interface GlobalSearchPatientDto {
  id: string;
  name: string;
  mrn: string;
  email: string;
}

export interface GlobalSearchDoctorDto {
  id: string;
  name: string;
  specialisation: string;
}

export interface GlobalSearchMedicineDto {
  id: string;
  name: string;
  form: string;
  availableQuantity: number;
}

export interface GlobalSearchResponse {
  patients: GlobalSearchPatientDto[];
  doctors: GlobalSearchDoctorDto[];
  medicines: GlobalSearchMedicineDto[];
}

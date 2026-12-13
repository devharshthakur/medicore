import type { AppointmentStatus, AppRole } from '@medcore/shared/constants';
import type {
  AdminHospitalsResponse,
  AuthUserDto,
  BillingVisitsResponse,
  CandidatesResponse,
  DepartmentsResponse,
  DoctorsResponse,
  InvitationsResponse,
  InvoiceResponse,
  InvoicesResponse,
  ManagedUsersResponse,
  MedicalRecordsResponse,
  OwnPatientResponse,
  PatientsResponse,
  SessionSummaryDto,
} from '@medcore/shared/types';
import { queryOptions } from '@tanstack/vue-query';
import type { MaybeRefOrGetter } from 'vue';
import { apiFetch, getErrorStatus } from '~/utils/api';

export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;
export const AUTH_ME_STALE_TIME = 30_000;

export async function fetchCurrentUser(): Promise<AuthUserDto | null> {
  try {
    return await apiFetch<AuthUserDto>('/api/auth/me');
  } catch (error) {
    if (getErrorStatus(error) === 401) {
      return null;
    }

    throw error;
  }
}

export const authMeQueryOptions = queryOptions({
  queryKey: AUTH_ME_QUERY_KEY,
  queryFn: fetchCurrentUser,
  staleTime: AUTH_ME_STALE_TIME,
  retry: false,
});

function isEnabled(flag: MaybeRefOrGetter<boolean> | undefined): boolean {
  return toValue(flag) ?? true;
}

function param(
  value: MaybeRefOrGetter<string | undefined> | undefined,
): string | undefined {
  return toValue(value)?.trim() || undefined;
}

export function sessionsQueryOptions(enabled?: MaybeRefOrGetter<boolean>) {
  return queryOptions(() => ({
    queryKey: ['auth', 'sessions'] as const,
    queryFn: () => apiFetch<SessionSummaryDto[]>('/api/auth/sessions'),
    enabled: isEnabled(enabled),
  }));
}

export function adminHospitalsQueryOptions(
  enabled?: MaybeRefOrGetter<boolean>,
) {
  return queryOptions(() => ({
    queryKey: ['admin', 'hospitals'] as const,
    queryFn: () => apiFetch<AdminHospitalsResponse>('/api/admin/hospitals'),
    enabled: isEnabled(enabled),
  }));
}

export function invitationsQueryOptions(options?: {
  hospitalId?: MaybeRefOrGetter<string | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const hospitalId = param(options?.hospitalId);

    return {
      queryKey: ['invitations', { hospitalId }] as const,
      queryFn: () =>
        apiFetch<InvitationsResponse>('/api/invitations', {
          query: { hospitalId },
        }),
      enabled: isEnabled(options?.enabled),
    };
  });
}

export function usersQueryOptions(options?: {
  hospitalId?: MaybeRefOrGetter<string | undefined>;
  role?: MaybeRefOrGetter<AppRole | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const params = {
      hospitalId: param(options?.hospitalId),
      role: toValue(options?.role) || undefined,
    };

    return {
      queryKey: ['users', params] as const,
      queryFn: () =>
        apiFetch<ManagedUsersResponse>('/api/users', { query: params }),
      enabled: isEnabled(options?.enabled),
    };
  });
}

export function departmentsQueryOptions(options: {
  hospitalId: MaybeRefOrGetter<string | undefined>;
  activeOnly?: MaybeRefOrGetter<boolean | undefined>;
  search?: MaybeRefOrGetter<string | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const hospitalId = param(options.hospitalId);
    const activeOnly = toValue(options.activeOnly);
    const search = param(options.search);

    return {
      queryKey: ['departments', { hospitalId, activeOnly, search }] as const,
      queryFn: () =>
        apiFetch<DepartmentsResponse>(
          `/api/hospitals/${encodeURIComponent(hospitalId!)}/departments`,
          { query: { activeOnly: activeOnly || undefined, search } },
        ),
      enabled: Boolean(hospitalId) && isEnabled(options.enabled),
    };
  });
}

export function doctorsQueryOptions(options?: {
  hospitalId?: MaybeRefOrGetter<string | undefined>;
  departmentId?: MaybeRefOrGetter<string | undefined>;
  specialisation?: MaybeRefOrGetter<string | undefined>;
  search?: MaybeRefOrGetter<string | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const params = {
      hospitalId: param(options?.hospitalId),
      departmentId: param(options?.departmentId),
      specialisation: param(options?.specialisation),
      search: param(options?.search),
    };

    return {
      queryKey: ['doctors', params] as const,
      queryFn: () =>
        apiFetch<DoctorsResponse>('/api/doctors', { query: params }),
      enabled: isEnabled(options?.enabled),
    };
  });
}

export function candidatesQueryOptions(
  resource: 'doctors' | 'patients',
  options?: {
    hospitalId?: MaybeRefOrGetter<string | undefined>;
    enabled?: MaybeRefOrGetter<boolean>;
  },
) {
  return queryOptions(() => {
    const hospitalId = param(options?.hospitalId);

    return {
      queryKey: [resource, 'candidates', { hospitalId }] as const,
      queryFn: () =>
        apiFetch<CandidatesResponse>(`/api/${resource}/candidates`, {
          query: { hospitalId },
        }),
      enabled: isEnabled(options?.enabled),
    };
  });
}

export function patientsQueryOptions(options?: {
  hospitalId?: MaybeRefOrGetter<string | undefined>;
  search?: MaybeRefOrGetter<string | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const params = {
      hospitalId: param(options?.hospitalId),
      search: param(options?.search),
    };

    return {
      queryKey: ['patients', params] as const,
      queryFn: () =>
        apiFetch<PatientsResponse>('/api/patients', { query: params }),
      enabled: isEnabled(options?.enabled),
    };
  });
}

export function ownPatientProfileQueryOptions(
  enabled?: MaybeRefOrGetter<boolean>,
) {
  return queryOptions(() => ({
    queryKey: ['patients', 'me'] as const,
    queryFn: () => apiFetch<OwnPatientResponse>('/api/patients/me'),
    enabled: isEnabled(enabled),
  }));
}

export function medicalRecordsQueryOptions(
  patientId: MaybeRefOrGetter<string | undefined>,
  enabled?: MaybeRefOrGetter<boolean>,
) {
  return queryOptions(() => {
    const id = param(patientId);

    return {
      queryKey: ['medical-records', { patientId: id }] as const,
      queryFn: () =>
        apiFetch<MedicalRecordsResponse>(
          `/api/medical-records/${encodeURIComponent(id!)}`,
        ),
      enabled: Boolean(id) && isEnabled(enabled),
    };
  });
}

export function billingVisitsQueryOptions(enabled?: MaybeRefOrGetter<boolean>) {
  return queryOptions(() => ({
    queryKey: ['billing', 'visits'] as const,
    queryFn: () => apiFetch<BillingVisitsResponse>('/api/billing/visits'),
    enabled: isEnabled(enabled),
  }));
}

export function invoicesQueryOptions(options?: {
  patientId?: MaybeRefOrGetter<string | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const patientId = param(options?.patientId);

    return {
      queryKey: ['invoices', { patientId }] as const,
      queryFn: () =>
        apiFetch<InvoicesResponse>('/api/invoices', { query: { patientId } }),
      enabled: isEnabled(options?.enabled),
    };
  });
}

export function invoiceQueryOptions(
  invoiceId: MaybeRefOrGetter<string | undefined>,
  enabled?: MaybeRefOrGetter<boolean>,
) {
  return queryOptions(() => {
    const id = param(invoiceId);

    return {
      queryKey: ['invoices', { id }] as const,
      queryFn: () =>
        apiFetch<InvoiceResponse>(`/api/invoices/${encodeURIComponent(id!)}`),
      enabled: Boolean(id) && isEnabled(enabled),
    };
  });
}

export interface AppointmentDto {
  id: string;
  doctorId: string;
  patientId: string;
  departmentId: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  isEmergency: boolean;
}

export interface AppointmentsResponse {
  appointments: AppointmentDto[];
}

export interface AppointmentSlot {
  startsAt: string;
  endsAt: string;
}

export interface AppointmentSlotsResponse {
  timeZone: string;
  slots: AppointmentSlot[];
}

export function appointmentsQueryOptions(enabled?: MaybeRefOrGetter<boolean>) {
  return queryOptions(() => ({
    queryKey: ['appointments', 'list'] as const,
    queryFn: () => apiFetch<AppointmentsResponse>('/api/appointments'),
    enabled: isEnabled(enabled),
  }));
}

export function appointmentSlotsQueryOptions(options: {
  hospitalId: MaybeRefOrGetter<string | undefined>;
  doctorId: MaybeRefOrGetter<string | undefined>;
  departmentId: MaybeRefOrGetter<string | undefined>;
  patientId?: MaybeRefOrGetter<string | undefined>;
  date: MaybeRefOrGetter<string | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const params = {
      hospitalId: toValue(options.hospitalId) ?? '',
      doctorId: toValue(options.doctorId) ?? '',
      departmentId: toValue(options.departmentId) ?? '',
      patientId: toValue(options.patientId) || undefined,
      date: toValue(options.date) ?? '',
    };

    return {
      queryKey: ['appointments', 'slots', params] as const,
      queryFn: () =>
        apiFetch<AppointmentSlotsResponse>('/api/appointments/slots', {
          query: params,
        }),
      enabled:
        Boolean(
          params.hospitalId &&
          params.doctorId &&
          params.departmentId &&
          params.date,
        ) && isEnabled(options.enabled),
    };
  });
}

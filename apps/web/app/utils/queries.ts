import type { AppRole } from '@medcore/shared/constants';
import type {
  AdminHospitalsResponse,
  AuthUserDto,
  InvitationsResponse,
  ManagedUsersResponse,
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

export function sessionsQueryOptions(enabled?: MaybeRefOrGetter<boolean>) {
  return queryOptions(() => ({
    queryKey: ['auth', 'sessions'] as const,
    queryFn: () => apiFetch<SessionSummaryDto[]>('/api/auth/sessions'),
    enabled: enabled === undefined ? true : Boolean(toValue(enabled)),
  }));
}

export function adminHospitalsQueryOptions(
  enabled?: MaybeRefOrGetter<boolean>,
) {
  return queryOptions(() => ({
    queryKey: ['admin', 'hospitals'] as const,
    queryFn: () => apiFetch<AdminHospitalsResponse>('/api/admin/hospitals'),
    enabled: enabled === undefined ? true : Boolean(toValue(enabled)),
  }));
}

export function invitationsQueryOptions(options?: {
  hospitalId?: MaybeRefOrGetter<string | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const hospitalId = toValue(options?.hospitalId) || undefined;
    const enabled =
      options?.enabled === undefined ? true : Boolean(toValue(options.enabled));

    return {
      queryKey: ['invitations', { hospitalId }] as const,
      queryFn: () =>
        apiFetch<InvitationsResponse>('/api/invitations', {
          query: hospitalId ? { hospitalId } : undefined,
        }),
      enabled,
    };
  });
}

export function usersQueryOptions(options?: {
  hospitalId?: MaybeRefOrGetter<string | undefined>;
  role?: MaybeRefOrGetter<AppRole | undefined>;
  enabled?: MaybeRefOrGetter<boolean>;
}) {
  return queryOptions(() => {
    const hospitalId = toValue(options?.hospitalId) || undefined;
    const role = toValue(options?.role) || undefined;
    const enabled =
      options?.enabled === undefined ? true : Boolean(toValue(options.enabled));

    return {
      queryKey: ['users', { hospitalId, role }] as const,
      queryFn: () =>
        apiFetch<ManagedUsersResponse>('/api/users', {
          query: {
            ...(hospitalId ? { hospitalId } : {}),
            ...(role ? { role } : {}),
          },
        }),
      enabled,
    };
  });
}

import type { AppRole } from '@medcore/shared/constants';
import type { AuthUserDto } from '@medcore/shared/types';
import { useQuery } from '@tanstack/vue-query';
import { apiFetch } from '~/utils/api';
import {
  authMeQueryOptions,
  clearSessionCache,
  getSessionUser,
} from '~/utils/session';

export function useAuth() {
  const query = useQuery(authMeQueryOptions);

  onServerPrefetch(async () => {
    await query.suspense();
  });

  const user = computed(() => query.data.value ?? null);
  const isAuthenticated = computed(() => user.value !== null);

  function hasRole(...roles: AppRole[]) {
    return computed(() => {
      const role = user.value?.role;
      return role !== undefined && roles.includes(role);
    });
  }

  async function refresh(): Promise<AuthUserDto | null> {
    return getSessionUser({ force: true });
  }

  async function signOut(): Promise<void> {
    await apiFetch('/api/auth/logout', {
      method: 'POST',
      skipAuthRefresh: true,
    });
    clearSessionCache();
    await navigateTo('/auth/login', { replace: true });
  }

  return {
    user,
    isAuthenticated,
    isPending: query.isPending,
    suspense: query.suspense,
    isSuperAdmin: hasRole('super-admin'),
    hasRole,
    refresh,
    signOut,
  };
}

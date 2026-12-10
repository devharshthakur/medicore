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
    refresh,
    signOut,
  };
}

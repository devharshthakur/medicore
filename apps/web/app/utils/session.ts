import type { AuthUserDto } from '@medcore/shared/types';
import { apiFetch } from '~/utils/api';
import { AUTH_ME_STALE_TIME, authMeQueryOptions } from '~/utils/queries';

export {
  AUTH_ME_QUERY_KEY,
  AUTH_ME_STALE_TIME,
  authMeQueryOptions,
  fetchCurrentUser,
} from '~/utils/queries';

export async function getSessionUser(options?: {
  force?: boolean;
}): Promise<AuthUserDto | null> {
  const { $queryClient } = useNuxtApp();

  try {
    return await $queryClient.fetchQuery({
      ...authMeQueryOptions,
      staleTime: options?.force ? 0 : AUTH_ME_STALE_TIME,
    });
  } catch {
    return null;
  }
}

export async function establishAppSession(): Promise<AuthUserDto | null> {
  await apiFetch('/api/auth/token', {
    method: 'POST',
    skipAuthRefresh: true,
  });

  return getSessionUser({ force: true });
}

export function clearSessionCache(): void {
  const { $queryClient } = useNuxtApp();

  $queryClient.clear();
  $queryClient.setQueryData(authMeQueryOptions.queryKey, null);
}

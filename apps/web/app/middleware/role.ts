import type { AppRole } from '@medcore/shared/constants';
import { getSessionUser } from '~/utils/session';

export default defineNuxtRouteMiddleware(async (to) => {
  const allowedRoles = to.meta.roles as readonly AppRole[] | undefined;

  if (!allowedRoles || allowedRoles.length === 0) {
    return;
  }

  const user = await getSessionUser();

  if (!user) {
    return navigateTo('/auth/login', { replace: true });
  }

  if (!allowedRoles.includes(user.role)) {
    return navigateTo('/dashboard', { replace: true });
  }
});

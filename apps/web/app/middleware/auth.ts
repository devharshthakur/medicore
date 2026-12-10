import { getSessionUser } from '~/utils/session';

export default defineNuxtRouteMiddleware(async () => {
  const user = await getSessionUser();

  if (!user) {
    return navigateTo('/auth/login', { replace: true });
  }
});

import { getSessionState } from '~/utils/session'

export default defineNuxtRouteMiddleware(async () => {
  const session = await getSessionState()

  if (session) {
    return navigateTo('/dashboard', { replace: true })
  }
})

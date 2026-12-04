import { authClient } from '~/utils/auth-client'

/**
 * Nuxt dedupes the keyed `useFetch` entry from Better Auth after its first
 * success, so the client reads a fresh `getSession` instead of a stale cache
 * right after sign-in or sign-out. The server keeps the `useFetch` pattern to
 * forward the incoming cookies.
 */
export async function getSessionState() {
  if (import.meta.server) {
    const { data } = await authClient.useSession(useFetch)

    return data.value
  }

  const { data } = await authClient.getSession()

  return data
}

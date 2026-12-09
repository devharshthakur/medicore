import { authClient } from '~/utils/auth-client'

export async function getSessionState() {
  try {
    if (import.meta.server) {
      const { data, error } = await authClient.useSession(useFetch)

      if (error.value) {
        return null
      }

      return data.value ?? null
    }

    const { data, error } = await authClient.getSession()

    if (error) {
      return null
    }

    return data ?? null
  } catch {
    return null
  }
}

import { authClient } from '~/utils/auth-client'

export async function getSessionState() {
  if (import.meta.server) {
    const { data } = await authClient.useSession(useFetch)

    return data.value
  }

  const { data } = await authClient.getSession()

  return data
}

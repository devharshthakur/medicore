import { appendResponseHeader, defineEventHandler, deleteCookie, getCookie } from 'h3'
import { useRuntimeConfig } from 'nuxt/server'

/**
 * Server-rendered pages need a valid 15-minute access token. When the browser
 * has already dropped it but still holds the refresh cookie, rotate once on the
 * server and forward both refreshed cookies to the browser.
 */
export default defineEventHandler(async (event) => {
  const path = event.path.split('?')[0] ?? ''

  if (path.startsWith('/api')) {
    return
  }

  const access = getCookie(event, 'medcore_access')
  const refresh = getCookie(event, 'medcore_refresh')

  if (access || !refresh) {
    return
  }

  const { apiOrigin } = useRuntimeConfig()

  try {
    const response = await $fetch.raw(`${apiOrigin}/api/auth/refresh`, {
      method: 'POST',
      headers: { cookie: `medcore_refresh=${refresh}` }
    })

    for (const cookie of response.headers.getSetCookie()) {
      appendResponseHeader(event, 'set-cookie', cookie)
    }
  } catch {
    deleteCookie(event, 'medcore_access', { path: '/' })
    deleteCookie(event, 'medcore_refresh', { path: '/' })
  }
})

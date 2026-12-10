import {
  appendResponseHeader,
  defineEventHandler,
  deleteCookie,
  getCookie,
} from 'h3';
import { useRuntimeConfig } from 'nuxt/server';

function mergeCookieHeader(
  current: string | undefined,
  setCookies: string[],
): string {
  const cookies = new Map<string, string>();

  if (current) {
    for (const pair of current.split(';')) {
      const idx = pair.indexOf('=');

      if (idx <= 0) {
        continue;
      }

      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();

      if (name) {
        cookies.set(name, value);
      }
    }
  }

  for (const header of setCookies) {
    const first = header.split(';')[0] ?? '';
    const idx = first.indexOf('=');

    if (idx <= 0) {
      continue;
    }

    const name = first.slice(0, idx).trim();
    const value = first.slice(idx + 1).trim();
    const cleared = value === '' || /max-age=0/i.test(header);

    if (cleared) {
      cookies.delete(name);
    } else {
      cookies.set(name, value);
    }
  }

  return Array.from(
    cookies.entries(),
    ([name, value]) => `${name}=${value}`,
  ).join('; ');
}

export default defineEventHandler(async (event) => {
  const path = event.path.split('?')[0] ?? '';

  if (path.startsWith('/api') || path.startsWith('/_nuxt/')) {
    return;
  }

  const access = getCookie(event, 'medcore_access');
  const refresh = getCookie(event, 'medcore_refresh');

  if (access || !refresh) {
    return;
  }

  const { apiOrigin } = useRuntimeConfig();
  const existingCookie = event.node.req.headers.cookie;

  try {
    const response = await $fetch.raw(`${apiOrigin}/api/auth/refresh`, {
      method: 'POST',
      headers: { cookie: `medcore_refresh=${refresh}` },
    });

    const setCookies = response.headers.getSetCookie();

    for (const cookie of setCookies) {
      appendResponseHeader(event, 'set-cookie', cookie);
    }

    const merged = mergeCookieHeader(existingCookie, setCookies);
    event.node.req.headers.cookie = merged;
    event.context.authCookie = merged;
  } catch {
    deleteCookie(event, 'medcore_access', { path: '/' });
    deleteCookie(event, 'medcore_refresh', { path: '/' });

    const cleaned = mergeCookieHeader(existingCookie, [
      'medcore_access=; Max-Age=0',
      'medcore_refresh=; Max-Age=0',
    ]);
    event.node.req.headers.cookie = cleaned;
    event.context.authCookie = cleaned;
  }
});

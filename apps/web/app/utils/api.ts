import type {
  ApiErrorCode,
  ApiErrorIssue,
  ApiErrorResponse,
} from '@medcore/shared/errors';
import { parseCookie, parseSetCookie } from 'cookie-es';

export interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: Record<string, unknown> | BodyInit | null;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: HeadersInit;
  signal?: AbortSignal;
  skipAuthRefresh?: boolean;
}

export interface ParsedApiError {
  statusCode: number;
  code?: ApiErrorCode;
  message: string;
  issues?: ApiErrorIssue[];
}

const NO_REFRESH_PATHS = new Set([
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/token',
]);

let clientRefreshPromise: Promise<boolean> | null = null;
const serverRefreshPromises = new WeakMap<object, Promise<boolean>>();
const serverRefreshFailed = new WeakSet<object>();

interface ServerEventLike {
  context?: Record<string, unknown>;
  node?: {
    req?: { headers?: Record<string, string | string[] | undefined> };
    res?: {
      appendHeader?: (
        name: string,
        value: string | readonly string[],
      ) => unknown;
    };
  };
  req?: { headers?: Headers };
  res?: { headers?: Headers };
}

// Auth cookie values are forwarded to the API verbatim, so they are never
// percent-decoded or encoded here.
function mergeCookieHeader(
  current: string | undefined,
  setCookies: string[],
): string {
  const parsed = parseCookie(current ?? '', { decode: (value) => value });
  const cookies = new Map<string, string>();

  for (const [name, value] of Object.entries(parsed)) {
    if (value !== undefined) {
      cookies.set(name, value);
    }
  }

  for (const header of setCookies) {
    const cookie = parseSetCookie(header, { decode: false });

    if (!cookie || !cookie.name) {
      continue;
    }

    const expired =
      cookie.expires !== undefined && cookie.expires.getTime() <= Date.now();
    const cleared = !cookie.value || cookie.maxAge === 0 || expired;

    if (cleared) {
      cookies.delete(cookie.name);
    } else {
      cookies.set(cookie.name, cookie.value);
    }
  }

  return Array.from(
    cookies.entries(),
    ([name, value]) => `${name}=${value}`,
  ).join('; ');
}

function getEventCookie(
  event: ServerEventLike | undefined,
): string | undefined {
  if (!event) {
    return undefined;
  }

  if (typeof event.context?.authCookie === 'string') {
    return event.context.authCookie;
  }

  const nodeCookie = event.node?.req?.headers?.cookie;

  if (typeof nodeCookie === 'string') {
    return nodeCookie;
  }

  if (Array.isArray(nodeCookie)) {
    return nodeCookie.join('; ');
  }

  return event.req?.headers?.get('cookie') ?? undefined;
}

function applySetCookiesToEvent(
  event: ServerEventLike,
  setCookies: string[],
): void {
  if (setCookies.length === 0) {
    return;
  }

  for (const cookie of setCookies) {
    if (event.node?.res?.appendHeader) {
      event.node.res.appendHeader('set-cookie', cookie);
    } else if (event.res?.headers) {
      event.res.headers.append('set-cookie', cookie);
    }
  }

  const merged = mergeCookieHeader(getEventCookie(event), setCookies);

  if (event.context) {
    event.context.authCookie = merged;
  }

  if (event.node?.req?.headers) {
    event.node.req.headers.cookie = merged;
  }
}

function extractSetCookiesFromError(error: unknown): string[] {
  if (!error || typeof error !== 'object' || !('response' in error)) {
    return [];
  }

  const response = (
    error as { response?: { headers?: { getSetCookie?: () => string[] } } }
  ).response;

  return response?.headers?.getSetCookie?.() ?? [];
}

export function getErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }

  const candidate = error as {
    status?: unknown;
    statusCode?: unknown;
    response?: { status?: unknown };
    data?: { statusCode?: unknown };
  };

  for (const value of [
    candidate.status,
    candidate.statusCode,
    candidate.response?.status,
    candidate.data?.statusCode,
  ]) {
    if (typeof value === 'number') {
      return value;
    }
  }

  return undefined;
}

export function extractApiError(
  error: unknown,
  fallback = 'Something went wrong',
): ParsedApiError {
  const statusCode = getErrorStatus(error) ?? 500;

  if (error && typeof error === 'object' && 'data' in error) {
    const data = (error as { data?: Partial<ApiErrorResponse> }).data;

    if (data && typeof data === 'object' && typeof data.message === 'string') {
      return {
        statusCode:
          typeof data.statusCode === 'number' ? data.statusCode : statusCode,
        code: data.code,
        message: data.message,
        issues: Array.isArray(data.issues) ? data.issues : undefined,
      };
    }
  }

  if (error instanceof Error && error.message) {
    return { statusCode, message: error.message };
  }

  return { statusCode, message: fallback };
}

export function isApiErrorCode(error: unknown, code: ApiErrorCode): boolean {
  return extractApiError(error).code === code;
}

async function refreshClientSession(): Promise<boolean> {
  if (!clientRefreshPromise) {
    clientRefreshPromise = $fetch('/api/auth/refresh', { method: 'POST' })
      .then(() => true)
      .catch(() => false)
      .finally(() => {
        clientRefreshPromise = null;
      });
  }

  return clientRefreshPromise;
}

async function refreshServerSession(
  event: ServerEventLike,
  requestFetch: typeof $fetch,
): Promise<boolean> {
  if (serverRefreshFailed.has(event)) {
    return false;
  }

  const currentCookie = getEventCookie(event);

  if (!currentCookie || !currentCookie.includes('medcore_refresh=')) {
    return false;
  }

  let pending = serverRefreshPromises.get(event);

  if (!pending) {
    pending = requestFetch
      .raw('/api/auth/refresh', {
        method: 'POST',
        headers: { cookie: currentCookie },
      })
      .then((response) => {
        applySetCookiesToEvent(event, response.headers.getSetCookie());
        return true;
      })
      .catch((error) => {
        const clearHeaders = extractSetCookiesFromError(error);
        applySetCookiesToEvent(
          event,
          clearHeaders.length > 0
            ? clearHeaders
            : ['medcore_access=; Max-Age=0', 'medcore_refresh=; Max-Age=0'],
        );
        serverRefreshFailed.add(event);
        return false;
      })
      .finally(() => {
        serverRefreshPromises.delete(event);
      });

    serverRefreshPromises.set(event, pending);
  }

  return pending;
}

function buildHeaders(
  baseHeaders: HeadersInit | undefined,
  cookie: string | undefined,
): Headers | undefined {
  if (!baseHeaders && cookie === undefined) {
    return undefined;
  }

  const headers = new Headers(baseHeaders);

  if (cookie !== undefined) {
    if (cookie) {
      headers.set('cookie', cookie);
    } else {
      headers.delete('cookie');
    }
  }

  return headers;
}

function shouldAttemptRefresh(
  path: string,
  options: ApiFetchOptions | undefined,
): boolean {
  if (options?.skipAuthRefresh) {
    return false;
  }

  const cleanPath = path.split('?')[0] ?? path;
  return !NO_REFRESH_PATHS.has(cleanPath);
}

export async function apiFetch<T>(
  path: string,
  options?: ApiFetchOptions,
): Promise<T> {
  const nuxtApp = tryUseNuxtApp();
  const serverEvent =
    import.meta.server && nuxtApp
      ? (useRequestEvent(nuxtApp) as unknown as ServerEventLike | undefined)
      : undefined;
  const fetcher = import.meta.server && nuxtApp ? useRequestFetch() : $fetch;

  const execute = (): Promise<T> => {
    const cookie = import.meta.server ? getEventCookie(serverEvent) : undefined;
    const headers = buildHeaders(options?.headers, cookie);

    return fetcher<T>(path, {
      method: options?.method,
      body: options?.body,
      query: options?.query,
      headers,
      signal: options?.signal,
    });
  };

  try {
    return await execute();
  } catch (error) {
    if (getErrorStatus(error) !== 401 || !shouldAttemptRefresh(path, options)) {
      throw error;
    }

    const refreshed = import.meta.server
      ? serverEvent
        ? await refreshServerSession(serverEvent, fetcher)
        : false
      : await refreshClientSession();

    if (!refreshed) {
      throw error;
    }

    return execute();
  }
}

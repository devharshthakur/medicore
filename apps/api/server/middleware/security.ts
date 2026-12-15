import { defineMiddleware } from 'nitro';
import { getRequestIP } from 'nitro/h3';

import { AppError } from '#errors/app.ts';

// In-process sliding-window counters. Accepted limit: counts reset on
// restart and are per-instance; the reverse proxy enforces the real
// deployment-wide limit. PRD target: 1000 requests/minute/IP on the API
// (auth endpoints keep Better Auth's stricter 100/15min limit).
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 1000;

const counters = new Map<string, { windowStart: number; count: number }>();

export default defineMiddleware((event) => {
  try {
    const headers = event.res.headers;
    headers.set('x-content-type-options', 'nosniff');
    headers.set('x-frame-options', 'DENY');
    headers.set('referrer-policy', 'no-referrer');
    headers.set(
      'content-security-policy',
      "default-src 'none'; frame-ancestors 'none'",
    );
  } catch {
    // Response headers are best-effort at middleware time.
  }

  const ip = getRequestIP(event) ?? 'unknown';
  const now = Date.now();
  const entry = counters.get(ip);
  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    counters.set(ip, { windowStart: now, count: 1 });
    return;
  }
  entry.count += 1;
  if (entry.count > MAX_REQUESTS_PER_WINDOW) {
    throw new AppError({
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Too many requests',
    });
  }
});

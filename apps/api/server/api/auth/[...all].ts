/**
 * Mounts Better Auth's request handler on the `/api/auth/*` catch-all path,
 * serving every auth endpoint (sign-up, sign-in, email OTP, sign-out, ...).
 * Static sibling routes such as `me.get.ts` take precedence over this file.
 */
import { defineHandler } from 'nitro';
import { auth } from '@medcore/auth/server';

export default defineHandler((event) => auth.handler(event.req));

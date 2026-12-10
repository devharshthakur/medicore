import { REFRESH_COOKIE } from '@medcore/auth/tokens';
import type { OkResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';
import { getCookie } from 'nitro/h3';

import { revokeSessionForLogout } from '#services/auth-tokens.ts';
import {
  assertTrustedOrigin,
  clearAuthCookies,
  readAccessToken,
  requestMeta,
} from '#utils/session.ts';

export default defineHandler(async (event): Promise<OkResponse> => {
  assertTrustedOrigin(event);

  const { setCookies } = await revokeSessionForLogout({
    headers: event.req.headers,
    accessToken: readAccessToken(event),
    refreshToken: getCookie(event, REFRESH_COOKIE),
    meta: requestMeta(event),
  });

  clearAuthCookies(event);

  for (const cookie of setCookies) {
    event.res.headers.append('set-cookie', cookie);
  }

  return { ok: true };
});

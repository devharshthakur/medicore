import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessCookieOptions,
  refreshCookieOptions,
} from '@medcore/auth/tokens';
import type { TokenRefreshResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';
import { getCookie, setCookie } from 'nitro/h3';

import { rotateRefreshToken } from '#services/auth-tokens.ts';
import { AppError } from '#utils/app-error.ts';
import {
  assertTrustedOrigin,
  clearAuthCookies,
  requestMeta,
} from '#utils/session.ts';

export default defineHandler(async (event): Promise<TokenRefreshResponse> => {
  assertTrustedOrigin(event);

  const presented = getCookie(event, REFRESH_COOKIE);

  if (!presented) {
    throw new AppError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized',
    });
  }

  const rotation = await rotateRefreshToken(presented, requestMeta(event));

  if (!rotation.ok) {
    clearAuthCookies(event);
    throw new AppError({
      status: 401,
      code: rotation.code,
      message: rotation.message,
    });
  }

  setCookie(event, ACCESS_COOKIE, rotation.accessToken, accessCookieOptions());
  setCookie(
    event,
    REFRESH_COOKIE,
    rotation.refreshToken,
    refreshCookieOptions(rotation.refreshExpiresIn),
  );

  return {
    accessExpiresIn: rotation.accessExpiresIn,
    refreshExpiresIn: rotation.refreshExpiresIn,
  };
});

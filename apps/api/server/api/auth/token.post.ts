import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessCookieOptions,
  refreshCookieOptions,
} from '@medcore/auth/tokens';
import type { TokenIssueResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';
import { setCookie } from 'nitro/h3';

import { issueAuthTokens } from '#services/auth-tokens.ts';
import { assertTrustedOrigin } from '#utils/session.ts';

export default defineHandler(async (event): Promise<TokenIssueResponse> => {
  assertTrustedOrigin(event);

  const issued = await issueAuthTokens(event.req.headers);

  setCookie(event, ACCESS_COOKIE, issued.accessToken, accessCookieOptions());
  setCookie(
    event,
    REFRESH_COOKIE,
    issued.refreshToken,
    refreshCookieOptions(issued.refreshRemainingSeconds),
  );

  return {
    accessExpiresIn: issued.accessExpiresIn,
    refreshExpiresAt: issued.refreshExpiresAt,
  };
});

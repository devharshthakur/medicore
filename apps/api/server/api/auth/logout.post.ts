import type { OkResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';

import { revokeSessionForLogout } from '#services/auth-tokens.ts';
import { assertTrustedOrigin, clearAuthCookies } from '#utils/session.ts';

export default defineHandler(async (event): Promise<OkResponse> => {
  assertTrustedOrigin(event);

  await revokeSessionForLogout(event.req.headers);
  clearAuthCookies(event);

  return { ok: true };
});

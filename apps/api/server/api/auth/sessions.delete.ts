import type { OkResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';

import { revokeAllUserSessions } from '#services/sessions.ts';
import {
  assertTrustedOrigin,
  clearAuthCookies,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';

export default defineHandler(async (event): Promise<OkResponse> => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);

  await revokeAllUserSessions(context, requestMeta(event));
  clearAuthCookies(event);

  return { ok: true };
});

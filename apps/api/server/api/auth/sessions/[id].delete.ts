import { idParamSchema } from '@medcore/shared/schemas';
import type { OkResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';

import { revokeUserSession } from '#services/sessions.ts';
import {
  assertTrustedOrigin,
  clearAuthCookies,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event): Promise<OkResponse> => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const { revokedCurrent } = await revokeUserSession(
    context,
    id,
    requestMeta(event),
  );

  if (revokedCurrent) {
    clearAuthCookies(event);
  }

  return { ok: true };
});

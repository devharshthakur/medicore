import { idParamSchema } from '@medcore/shared/schemas';
import type { OkResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';

import { markNotificationRead } from '#services/notifications.ts';
import { assertTrustedOrigin, requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  await markNotificationRead(actor, id);
  return { ok: true } satisfies OkResponse;
});

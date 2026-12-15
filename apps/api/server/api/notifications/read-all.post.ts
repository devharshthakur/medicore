import { defineHandler } from 'nitro';

import type { OkResponse } from '@medcore/shared/types';
import { markAllNotificationsRead } from '#services/notifications.ts';
import { assertTrustedOrigin, requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  await markAllNotificationsRead(actor);
  return { ok: true } satisfies OkResponse;
});

import type { SessionSummaryDto } from '@medcore/shared/types';
import { defineHandler } from 'nitro';

import { listActiveSessions } from '#services/sessions.ts';
import { requireVerified } from '#utils/session.ts';

export default defineHandler(async (event): Promise<SessionSummaryDto[]> => {
  const { user, session } = await requireVerified(event);

  return listActiveSessions(user.id, session.id);
});

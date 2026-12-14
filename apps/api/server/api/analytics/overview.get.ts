import { analyticsOverviewQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { getAnalyticsOverview } from '#services/analytics.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, analyticsOverviewQuerySchema);
  return getAnalyticsOverview(actor, query);
});

import { defineHandler } from 'nitro';

import { listBillingVisits } from '#services/invoices.ts';
import { requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  return Response.json(await listBillingVisits(actor), {
    headers: { 'cache-control': 'no-store' },
  });
});

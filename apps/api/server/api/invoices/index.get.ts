import { listInvoicesQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listInvoices } from '#services/invoices.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listInvoicesQuerySchema);
  return Response.json(await listInvoices(actor, query), {
    headers: { 'cache-control': 'no-store' },
  });
});

import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { getInvoice } from '#services/invoices.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const invoice = await getInvoice(actor, id);
  return Response.json(
    { invoice },
    {
      headers: { 'cache-control': 'no-store' },
    },
  );
});

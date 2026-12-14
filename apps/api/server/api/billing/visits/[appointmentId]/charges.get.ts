import { z } from 'zod';
import { defineHandler } from 'nitro';

import { listSuggestedCharges } from '#services/invoices.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

const paramsSchema = z.object({
  appointmentId: z.string().trim().min(1).max(120),
});

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { appointmentId } = readValidatedParams(event, paramsSchema);
  return listSuggestedCharges(actor, appointmentId);
});

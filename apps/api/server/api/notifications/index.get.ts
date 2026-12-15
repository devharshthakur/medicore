import { z } from 'zod';
import { defineHandler } from 'nitro';

import { listMyNotifications } from '#services/notifications.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

const querySchema = z.object({
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, querySchema);
  return listMyNotifications(actor, query);
});

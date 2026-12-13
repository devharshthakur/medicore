import { listAppointmentsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listAppointments } from '#services/appointments.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listAppointmentsQuerySchema);
  return Response.json({ appointments: await listAppointments(actor, query) });
});

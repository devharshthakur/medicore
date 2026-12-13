import { appointmentSlotsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { discoverAppointmentSlots } from '#services/appointments.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, appointmentSlotsQuerySchema);
  return Response.json(await discoverAppointmentSlots(actor, query));
});

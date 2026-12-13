import { bookAppointmentSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { bookAppointment } from '#services/appointments.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const input = await readValidatedBody(event, bookAppointmentSchema);
  const appointment = await bookAppointment(actor, input, requestMeta(event));
  return Response.json({ appointment }, { status: 201 });
});

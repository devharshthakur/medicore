import {
  idParamSchema,
  updateAppointmentStatusSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateAppointmentStatus } from '#services/appointments.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody, readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const input = await readValidatedBody(event, updateAppointmentStatusSchema);
  const appointment = await updateAppointmentStatus(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return Response.json({ appointment });
});

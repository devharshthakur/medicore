import {
  idParamSchema,
  updateHospitalTimeZoneSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateHospitalTimeZone } from '#services/hospitals.ts';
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
  const input = await readValidatedBody(event, updateHospitalTimeZoneSchema);
  const hospital = await updateHospitalTimeZone(
    actor,
    id,
    input.timeZone,
    requestMeta(event),
  );
  return Response.json({ hospital });
});

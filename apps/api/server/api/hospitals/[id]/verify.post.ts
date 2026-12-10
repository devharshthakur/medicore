import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { verifyHospitalForActor } from '#services/hospitals.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'hospitals.verify');
  const { id } = readValidatedParams(event, idParamSchema);
  const hospital = await verifyHospitalForActor(
    context,
    id,
    requestMeta(event),
  );

  return Response.json({ hospital });
});

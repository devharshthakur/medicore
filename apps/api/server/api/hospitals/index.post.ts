import { createHospitalSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createHospitalForActor } from '#services/hospitals.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'hospitals.create');
  const body = await readValidatedBody(event, createHospitalSchema);
  const hospital = await createHospitalForActor(
    context,
    body,
    requestMeta(event),
  );

  return Response.json({ hospital }, { status: 201 });
});

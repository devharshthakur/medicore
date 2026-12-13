import { createDoctorSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createDoctor } from '#services/doctors.ts';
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
  requirePermission(context, 'doctors.create');
  const body = await readValidatedBody(event, createDoctorSchema);
  const doctor = await createDoctor(context, body, requestMeta(event));

  return Response.json({ doctor }, { status: 201 });
});

import { createBedSchema, idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createBed } from '#services/rooms.ts';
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
  const input = await readValidatedBody(event, createBedSchema);
  const bed = await createBed(actor, id, input, requestMeta(event));
  return Response.json({ bed }, { status: 201 });
});

import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { startEncounter } from '#services/medical-records.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const appointment = await startEncounter(actor, id, requestMeta(event));
  return Response.json(
    { appointment },
    { headers: { 'cache-control': 'no-store' } },
  );
});

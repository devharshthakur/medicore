import { idParamSchema } from '@medcore/shared/schemas';
import type { OkResponse } from '@medcore/shared/types';
import { defineHandler } from 'nitro';

import { softDeletePatient } from '#services/patients.ts';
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
  requirePermission(context, 'patients.delete');
  const { id } = readValidatedParams(event, idParamSchema);
  await softDeletePatient(context, id, requestMeta(event));

  return Response.json({ ok: true } satisfies OkResponse);
});

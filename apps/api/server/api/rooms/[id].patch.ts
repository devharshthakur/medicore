import { idParamSchema, updateRoomSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateRoom } from '#services/rooms.ts';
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
  const input = await readValidatedBody(event, updateRoomSchema);
  const room = await updateRoom(actor, id, input, requestMeta(event));
  return { room };
});

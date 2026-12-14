import { createRoomSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createRoom } from '#services/rooms.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const input = await readValidatedBody(event, createRoomSchema);
  const room = await createRoom(actor, input, requestMeta(event));
  return Response.json({ room }, { status: 201 });
});

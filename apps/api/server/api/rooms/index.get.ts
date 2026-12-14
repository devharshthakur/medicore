import { defineHandler } from 'nitro';

import { listRooms } from '#services/rooms.ts';
import { requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  return listRooms(actor);
});

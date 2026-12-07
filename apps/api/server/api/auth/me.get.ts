/**
 * `GET /api/auth/me` - returns the signed-in user's profile (`id`, `name`,
 * `email`, `role`, `hospitalId`, `emailVerified`) for the current 15-minute
 * access token, or 401 when there is no valid access token.
 */
import { defineHandler } from 'nitro';
import { requireAuth } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const { user } = await requireAuth(event);

  return Response.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    hospitalId: user.hospitalId ?? null,
    emailVerified: user.emailVerified,
  });
});

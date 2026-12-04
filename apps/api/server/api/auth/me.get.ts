/**
 * `GET /api/auth/me` — returns the signed-in user's profile (`id`, `name`,
 * `email`, `role`, `hospitalId`) for the current session cookie, or 401 when
 * there is no session.
 */
import { defineHandler } from 'nitro';
import { auth } from '#utils/auth.ts';

export default defineHandler(async (event) => {
  const session = await auth.api.getSession({ headers: event.req.headers });

  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { user } = session;

  return Response.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    hospitalId: user.hospitalId ?? null,
  });
});

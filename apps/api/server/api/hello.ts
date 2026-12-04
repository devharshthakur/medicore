/**
 * `GET /api/hello` — sample route that returns a static greeting; useful as a
 * smoke test that the API server is up.
 */
import { defineHandler } from 'nitro';

export default defineHandler(() => {
  return { message: 'Hello from Nitro!' };
});

import { adminClient, emailOTPClient, inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/vue';
import type { auth } from './server';

export const authClient = createAuthClient({
  plugins: [adminClient(), emailOTPClient(), inferAdditionalFields<typeof auth>()],
});

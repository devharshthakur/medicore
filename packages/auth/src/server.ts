import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { db, schema } from '@medcore/db';
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins/admin';

// BETTER_AUTH_URL is validated once by the root scripts/env/ before the server starts.
const webOrigin = process.env.BETTER_AUTH_URL as string;

export const auth = betterAuth({
  baseURL: webOrigin,
  trustedOrigins: [webOrigin],
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema,
  }),
  emailAndPassword: {
    enabled: true,
  },
  advanced: {
    database: {
      joins: true,
    },
  },
  // The user.role column is the app_role enum, whose values are the MedCore
  // roles. Better Auth's admin plugin defaults to "user", which the enum rejects.
  plugins: [admin({ defaultRole: 'patient' })],
});

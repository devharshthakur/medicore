import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { db, schema } from '@medcore/db';
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins/admin';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { sendLocalMail } from './mail';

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
    // A new account cannot sign in until its email is verified with an OTP.
    requireEmailVerification: true,
    autoSignIn: false,
    // PRD: reset links are single-use, expire after one hour, and a successful
    // reset signs the user out of every device.
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendLocalMail({
        to: user.email,
        subject: 'Reset your MedCore password',
        text: `Use this single-use link within one hour to set a new MedCore password: ${url}`,
      });
    },
  },
  emailVerification: {
    autoSignInAfterVerification: true,
  },
  // One hospital per user; Super Admin works across tenants with a null hospitalId.
  user: {
    additionalFields: {
      hospitalId: {
        type: 'string',
        required: false,
        input: true,
      },
    },
  },
  // PRD: sessions last 7 days; Better Auth slides the expiry on use.
  session: {
    expiresIn: 60 * 60 * 24 * 7,
  },
  // PRD: 100 requests per 15 minutes per IP on auth endpoints. Better Auth
  // applies this to its own endpoints and keeps stricter defaults for
  // sign-in; it stays disabled in development mode.
  rateLimit: {
    window: 900,
    max: 100,
  },
  advanced: {
    database: {
      joins: true,
    },
    // PRD: SameSite=Strict. The browser only ever talks to the web origin,
    // which proxies to the API, so no cross-site sends are needed.
    cookies: {
      session_token: {
        attributes: {
          sameSite: 'strict',
        },
      },
    },
  },
  // The user.role column is the app_role enum, whose values are the MedCore
  // roles. Better Auth's admin plugin defaults to "user", which the enum rejects.
  plugins: [
    admin({ defaultRole: 'patient' }),
    emailOTP({
      // PRD: verify email with a 6-digit OTP. The local inbox captures the
      // message; the OTP itself is never logged.
      sendVerificationOTP: async ({ email, otp }) => {
        await sendLocalMail({
          to: email,
          subject: 'Your MedCore verification code',
          text: `Your MedCore verification code is ${otp}. It expires shortly; never share it.`,
        });
      },
      sendVerificationOnSignUp: true,
      storeOTP: 'hashed',
    }),
  ],
});

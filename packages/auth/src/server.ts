import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { db, schema } from '@medcore/db';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { eq } from 'drizzle-orm';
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
  // Public signup can never choose a role; privileged accounts are created only
  // by the bootstrap command or by accepting an invitation.
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        input: false,
      },
      hospitalId: {
        type: 'string',
        required: false,
        input: true,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Runs for public signup only: bootstrap and invitations insert their
        // accounts directly so they can set a privileged role atomically.
        before: async (newUser) => {
          const hospitalId = typeof newUser.hospitalId === 'string' ? newUser.hospitalId : '';

          if (!hospitalId) {
            throw new APIError('BAD_REQUEST', { message: 'Choose a verified hospital.' });
          }

          const [hospital] = await db.select({ status: schema.hospital.status }).from(schema.hospital).where(eq(schema.hospital.id, hospitalId)).limit(1);

          if (!hospital || hospital.status !== 'verified') {
            throw new APIError('BAD_REQUEST', { message: 'Choose a verified hospital.' });
          }

          return { data: { ...newUser, role: 'patient' } };
        },
      },
    },
  },
  // The seven-day session is the refresh anchor. Access is a separate
  // 15-minute token, and the refresh family enforces the absolute limit, so the
  // session itself must not slide on use.
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    disableSessionRefresh: true,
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
  // roles. Roles are enforced by the API's own authorization helpers, not by a
  // cookie-authenticated admin plugin.
  plugins: [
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

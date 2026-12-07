import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { db, schema } from '@medcore/db';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { eq } from 'drizzle-orm';
import { sendLocalMail } from './mail';

const webOrigin = process.env.BETTER_AUTH_URL as string;

export const auth = betterAuth({
  baseURL: webOrigin,
  trustedOrigins: [webOrigin],
  secret: process.env.BETTER_AUTH_SECRET,
  disabledPaths: ['/list-sessions'],
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema,
  }),
  emailAndPassword: {
    enabled: true,

    requireEmailVerification: true,
    autoSignIn: false,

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

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    disableSessionRefresh: true,
  },

  rateLimit: {
    window: 900,
    max: 100,
  },
  advanced: {
    database: {
      joins: true,
    },

    cookies: {
      session_token: {
        attributes: {
          sameSite: 'strict',
        },
      },
    },
  },

  plugins: [
    emailOTP({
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

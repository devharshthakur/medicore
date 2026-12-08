import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { db, schema, writeAudit } from '@medcore/db';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { eq } from 'drizzle-orm';
import { sendLocalMail } from './mail';

const webOrigin = process.env.BETTER_AUTH_URL as string;

type RequestHeaders = { get(name: string): string | null } | null | undefined;

function hookRequestMeta(headers: RequestHeaders): { ipAddress: string | null; userAgent: string | null } {
  try {
    return {
      ipAddress: headers?.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      userAgent: headers?.get('user-agent') ?? null,
    };
  } catch {
    return { ipAddress: null, userAgent: null };
  }
}

function hospitalScope(user: Record<string, unknown>): string | null {
  return typeof user.hospitalId === 'string' ? user.hospitalId : null;
}

export const auth = betterAuth({
  baseURL: webOrigin,
  trustedOrigins: [webOrigin],
  secret: process.env.BETTER_AUTH_SECRET,
  disabledPaths: ['/list-sessions', '/revoke-session', '/revoke-sessions', '/revoke-other-sessions'],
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
    onPasswordReset: async ({ user }, request) => {
      await writeAudit({
        actorId: user.id,
        hospitalId: hospitalScope(user as Record<string, unknown>),
        action: 'auth.password-reset',
        entityType: 'user',
        entityId: user.id,
        ipAddress: request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
        userAgent: request?.headers.get('user-agent') ?? null,
      });
    },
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
        after: async (createdUser, context) => {
          const meta = hookRequestMeta(context?.headers);

          await writeAudit({
            actorId: createdUser.id,
            hospitalId: hospitalScope(createdUser),
            action: 'user.create',
            entityType: 'user',
            entityId: createdUser.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { role: createdUser.role },
          });
        },
      },
      update: {
        before: async (data) => {
          if (data.role !== undefined || data.hospitalId !== undefined) {
            throw new APIError('FORBIDDEN', { message: 'Role and hospital scope cannot be changed here' });
          }
        },
        after: async (updatedUser, context) => {
          const meta = hookRequestMeta(context?.headers);

          await writeAudit({
            actorId: updatedUser.id,
            hospitalId: hospitalScope(updatedUser),
            action: 'user.update',
            entityType: 'user',
            entityId: updatedUser.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          });
        },
      },
    },
    session: {
      create: {
        before: async (newSession) => {
          const [account] = await db.select({ banned: schema.user.banned }).from(schema.user).where(eq(schema.user.id, newSession.userId)).limit(1);

          if (!account || account.banned) {
            throw new APIError('FORBIDDEN', { message: 'This account is deactivated' });
          }
        },
        after: async (createdSession) => {
          await writeAudit({
            actorId: createdSession.userId,
            action: 'auth.sign-in',
            entityType: 'session',
            entityId: createdSession.id,
            ipAddress: createdSession.ipAddress ?? null,
            userAgent: createdSession.userAgent ?? null,
          });
        },
      },
      delete: {
        after: async (deletedSession) => {
          await writeAudit({
            actorId: deletedSession.userId,
            action: 'auth.sign-out',
            entityType: 'session',
            entityId: deletedSession.id,
            ipAddress: deletedSession.ipAddress ?? null,
            userAgent: deletedSession.userAgent ?? null,
          });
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

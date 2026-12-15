import { z } from 'zod';

const port = z
  .string()
  .refine(
    (value) =>
      /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535,
    'must be a whole number between 1 and 65535',
  );

const optionalPort = port.optional();

const httpUrl = z.url({
  protocol: /^https?$/,
  error: 'must be an http or https URL',
});

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: 'must be a postgres:// or postgresql:// URL',
});

const secret = z
  .string()
  .min(
    32,
    'must be at least 32 characters (generate one with `openssl rand -base64 32`)',
  );

const databasePassword = z
  .string()
  .min(
    16,
    'must be at least 16 characters (generate one with `openssl rand -hex 32`)',
  );

const encryptionKey = z.string().refine((value) => {
  const decoded = Buffer.from(value, 'base64');
  return decoded.length === 32;
}, 'must be a base64-encoded 32-byte key (generate one with `openssl rand -base64 32`)');

export const groups = {
  web: {
    WEB_DEV_PORT: optionalPort,
    WEB_PREVIEW_PORT: optionalPort,
    NUXT_API_ORIGIN: httpUrl.optional(),
  },

  api: {
    API_PORT: optionalPort,
    BETTER_AUTH_URL: httpUrl,
    BETTER_AUTH_SECRET: secret,
    DATABASE_URL: postgresUrl,
    EMR_ENCRYPTION_KEY: encryptionKey,

    MAIL_INBOX_URL: httpUrl.optional(),
    MAIL_SENDER: z.email().optional(),
    SMTP_URL: z.string().min(1).optional(),

    OBJECT_STORAGE_ENDPOINT: httpUrl.optional(),
    OBJECT_STORAGE_BUCKET: z.string().min(1).optional(),
    OBJECT_STORAGE_ACCESS_KEY: z.string().min(1).optional(),
    OBJECT_STORAGE_SECRET_KEY: z.string().min(1).optional(),
  },

  db: {
    DATABASE_URL: postgresUrl,
    POSTGRES_USER: z.string().min(1, 'must not be empty'),
    POSTGRES_DB: z.string().min(1, 'must not be empty'),
    POSTGRES_PORT: port,
  },

  docker: {
    WEB_PORT: port,
    BETTER_AUTH_URL: httpUrl,
    BETTER_AUTH_SECRET: secret,
    EMR_ENCRYPTION_KEY: encryptionKey,
    POSTGRES_USER: z.string().min(1, 'must not be empty'),
    POSTGRES_DB: z.string().min(1, 'must not be empty'),
    POSTGRES_PASSWORD: databasePassword,
  },
} satisfies Record<string, z.ZodRawShape>;

export type GroupName = keyof typeof groups;

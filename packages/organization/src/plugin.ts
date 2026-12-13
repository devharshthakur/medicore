import type { BetterAuthPlugin } from 'better-auth';
import { APIError } from 'better-auth/api';
import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';

export function organizationPlugin() {
  return {
    id: 'medcore-organization',
    init: () => ({
      options: {
        databaseHooks: {
          user: {
            create: {
              before: async (newUser) => {
                const hospitalId =
                  typeof newUser.hospitalId === 'string'
                    ? newUser.hospitalId
                    : '';

                if (!hospitalId) {
                  throw new APIError('BAD_REQUEST', {
                    message: 'Choose a verified hospital.',
                  });
                }

                const [hospital] = await db
                  .select({ status: schema.hospital.status })
                  .from(schema.hospital)
                  .where(eq(schema.hospital.id, hospitalId))
                  .limit(1);

                if (!hospital || hospital.status !== 'verified') {
                  throw new APIError('BAD_REQUEST', {
                    message: 'Choose a verified hospital.',
                  });
                }

                return { data: { ...newUser, role: 'patient' } };
              },
            },
            update: {
              before: async (data) => {
                if (data.role !== undefined || data.hospitalId !== undefined) {
                  throw new APIError('FORBIDDEN', {
                    message: 'Role and hospital scope cannot be changed here',
                  });
                }
              },
            },
          },
        },
      },
    }),
  } satisfies BetterAuthPlugin;
}

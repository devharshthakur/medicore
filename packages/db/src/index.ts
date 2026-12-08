import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { relations } from './relations';
import * as schema from './schema';

export function createDatabaseClient(connectionString: string) {
  const client = postgres(connectionString, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  const db = drizzle({ client, relations });

  return { client, db };
}

export const { client, db } = createDatabaseClient(process.env.DATABASE_URL as string);

export { schema };
export * from './relations';
export * from './schema';

export type Database = typeof db;

export interface AuditEntry {
  actorId?: string | null;
  hospitalId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

type AuditExecutor = Pick<Database, 'insert'>;

export async function writeAudit(entry: AuditEntry, executor: AuditExecutor = db): Promise<void> {
  await executor.insert(schema.auditLog).values({
    id: randomUUID(),
    actorId: entry.actorId ?? null,
    hospitalId: entry.hospitalId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    ipAddress: entry.ipAddress ?? null,
    userAgent: entry.userAgent ?? null,
    metadata: entry.metadata ?? null,
  });
}

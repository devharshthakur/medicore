import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { relations } from './relations';
import * as schema from './schema';

function resolveDatabaseUrl(connectionString?: string): string {
  const url = connectionString ?? process.env.DATABASE_URL;

  if (!url) {
    throw new Error('DATABASE_URL is not set');
  }

  return url;
}

export function createDatabaseClient(connectionString?: string) {
  const client = postgres(resolveDatabaseUrl(connectionString), {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  const db = drizzle({ client, relations });

  return { client, db };
}

export type DatabaseClient = ReturnType<typeof createDatabaseClient>;
export type Database = DatabaseClient['db'];

let defaultConnection: DatabaseClient | undefined;

export function getDatabase(): DatabaseClient {
  defaultConnection ??= createDatabaseClient();

  return defaultConnection;
}

export async function closeDatabase(timeoutSeconds = 5): Promise<void> {
  if (!defaultConnection) {
    return;
  }

  const connection = defaultConnection;
  defaultConnection = undefined;
  await connection.client.end({ timeout: timeoutSeconds });
}

export const { client, db } = getDatabase();

export { schema };
export * from './relations';
export * from './schema';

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

export async function writeAudit(
  entry: AuditEntry,
  executor: AuditExecutor = db,
): Promise<void> {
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

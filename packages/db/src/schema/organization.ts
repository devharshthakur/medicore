import {
  type AnyPgColumn,
  index,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

import { address } from './clinical';
import { hospitalStatus } from './enums';

export const organization = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  metadata: text('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const hospital = pgTable(
  'hospital',
  {
    id: text('id')
      .primaryKey()
      .references(() => organization.id, { onDelete: 'cascade' }),
    status: hospitalStatus('status').default('pending').notNull(),
    timeZone: text('time_zone').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    addressId: text('address_id').references((): AnyPgColumn => address.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('hospital_address_id_idx').on(table.addressId)],
);

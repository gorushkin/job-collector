import { check, integer, jsonb, pgTable, text, timestamp, uuid, boolean } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { SearchFilters } from '../searches/search.validation.js';

export const searches = pgTable('searches', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  enabled: boolean('enabled').notNull().default(false),
  intervalSeconds: integer('interval_seconds').notNull(),
  filters: jsonb('filters').$type<SearchFilters>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check('searches_name_not_blank', sql`length(btrim(${table.name})) > 0`),
  check('searches_interval_positive', sql`${table.intervalSeconds} > 0`),
]);

export type Search = typeof searches.$inferSelect;

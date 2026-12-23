import {
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { SearchFilters } from '../searches/search.validation.js';
import type { VacancyEvent } from '../events/vacancy-event.js';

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

export type CollectionRunTrigger = 'manual' | 'scheduled';
export type CollectionRunStatus = 'running' | 'success' | 'partial' | 'failed';

export const vacancies = pgTable('vacancies', {
  id: uuid('id').primaryKey().defaultRandom(),
  source: text('source').notNull(),
  externalId: text('external_id').notNull(),
  title: text('title'),
  externalUrl: text('external_url').notNull(),
  employerName: text('employer_name'),
  salaryText: text('salary_text'),
  location: text('location'),
  workFormats: text('work_formats').array(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  sourceCreatedAt: timestamp('source_created_at', { withTimezone: true }),
  lastChangedAt: timestamp('last_changed_at', { withTimezone: true }),
  responsesCount: integer('responses_count'),
  totalResponsesCount: integer('total_responses_count'),
  sourceData: jsonb('source_data').$type<Record<string, unknown>>(),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('vacancies_source_external_id_unique').on(table.source, table.externalId),
  index('vacancies_published_at_id_idx').on(
    table.publishedAt.desc().nullsLast(),
    table.id.desc(),
  ),
  index('vacancies_last_changed_at_id_idx').on(
    table.lastChangedAt.desc().nullsLast(),
    table.id.desc(),
  ),
  index('vacancies_source_created_at_id_idx').on(
    table.sourceCreatedAt.desc().nullsLast(),
    table.id.desc(),
  ),
  check('vacancies_responses_count_non_negative', sql`${table.responsesCount} >= 0`),
  check(
    'vacancies_total_responses_count_non_negative',
    sql`${table.totalResponsesCount} >= 0`,
  ),
]);

export type Vacancy = typeof vacancies.$inferSelect;

export const searchVacancies = pgTable('search_vacancies', {
  searchId: uuid('search_id')
    .notNull()
    .references(() => searches.id, { onDelete: 'cascade' }),
  vacancyId: uuid('vacancy_id')
    .notNull()
    .references(() => vacancies.id, { onDelete: 'cascade' }),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.searchId, table.vacancyId] }),
  index('search_vacancies_vacancy_id_idx').on(table.vacancyId),
]);

export type SearchVacancy = typeof searchVacancies.$inferSelect;

export const collectionRuns = pgTable('collection_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  searchId: uuid('search_id')
    .notNull()
    .references(() => searches.id, { onDelete: 'cascade' }),
  trigger: text('trigger').$type<CollectionRunTrigger>().notNull(),
  status: text('status').$type<CollectionRunStatus>().notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  fetchedCount: integer('fetched_count').notNull().default(0),
  insertedCount: integer('inserted_count').notNull().default(0),
  updatedCount: integer('updated_count').notNull().default(0),
  unchangedCount: integer('unchanged_count').notNull().default(0),
  pagesFetched: integer('pages_fetched').notNull().default(0),
  error: text('error'),
}, (table) => [
  check('collection_runs_trigger_valid', sql`${table.trigger} IN ('manual', 'scheduled')`),
  check(
    'collection_runs_status_valid',
    sql`${table.status} IN ('running', 'success', 'partial', 'failed')`,
  ),
  check('collection_runs_fetched_count_non_negative', sql`${table.fetchedCount} >= 0`),
  check('collection_runs_inserted_count_non_negative', sql`${table.insertedCount} >= 0`),
  check('collection_runs_updated_count_non_negative', sql`${table.updatedCount} >= 0`),
  check('collection_runs_unchanged_count_non_negative', sql`${table.unchangedCount} >= 0`),
  check('collection_runs_pages_fetched_non_negative', sql`${table.pagesFetched} >= 0`),
  index('collection_runs_search_started_idx').on(table.searchId, table.startedAt.desc()),
]);

export type CollectionRun = typeof collectionRuns.$inferSelect;

export const vacancyOutbox = pgTable('vacancy_outbox', {
  sequence: bigserial('sequence', { mode: 'number' }).primaryKey(),
  eventId: uuid('event_id').notNull(),
  type: text('type').$type<VacancyEvent['type']>().notNull(),
  vacancyId: uuid('vacancy_id')
    .notNull()
    .references(() => vacancies.id, { onDelete: 'cascade' }),
  payload: jsonb('payload').$type<VacancyEvent>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('vacancy_outbox_event_id_unique').on(table.eventId),
  check(
    'vacancy_outbox_type_valid',
    sql`${table.type} IN ('vacancy.discovered', 'vacancy.updated')`,
  ),
]);

export type VacancyOutboxEntry = typeof vacancyOutbox.$inferSelect;

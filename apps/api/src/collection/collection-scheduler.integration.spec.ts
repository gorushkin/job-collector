import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityLogService } from '../activity-log/activity-log.service.js';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { DatabaseService } from '../db/database.service.js';
import { SearchesService, type SearchWithLastRun } from '../searches/searches.service.js';
import { CollectionSchedulerService } from './collection-scheduler.service.js';
import { CollectionService } from './collection.service.js';
import {
  HhConnectorClient,
  type ConnectorPage,
  type VacancyCard,
} from './hh-connector.client.js';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for database integration tests');
}

process.env.HH_CONNECTOR_BASE_URL = 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY = 'scheduler-integration-test-key';
process.env.ADMIN_API_KEY = 'scheduler-integration-admin-key';
process.env.COLLECTOR_MAX_PAGES_PER_RUN = '2';
process.env.COLLECTOR_SCHEDULER_TICK_SECONDS = '3600';
process.env.NATS_URL = 'nats://127.0.0.1:4222';

const TEST_SEARCH_PREFIX = 'Scheduled collection integration test ';
const TEST_VACANCY_PREFIX = 'scheduler-it-';
const EMPTY_PAGE: ConnectorPage = { items: [], page: 0, hasNextPage: false };

const fetchPage = vi.fn<(filters: unknown, page: number) => Promise<ConnectorPage>>();
const fakeConnector = { fetchPage } as unknown as HhConnectorClient;

class SchedulerTestModule {}

Module({
  providers: [
    DatabaseService,
    ActivityLogService,
    SearchesService,
    CollectorConfigService,
    { provide: HhConnectorClient, useValue: fakeConnector },
    CollectionService,
  ],
})(SchedulerTestModule);

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let app: INestApplication;
let searchesService: SearchesService;
let collectionService: CollectionService;
let configService: CollectorConfigService;

function newExternalId(): string {
  return `${TEST_VACANCY_PREFIX}${randomUUID()}`;
}

function card(id: string): VacancyCard {
  return {
    id,
    title: 'TypeScript developer',
    url: `https://hh.ru/vacancy/${id}`,
    employerName: 'Example',
    salaryText: null,
    location: null,
    workFormats: null,
    publishedAt: null,
    createdAt: null,
    lastChangedAt: null,
    responsesCount: null,
    totalResponsesCount: null,
    sourceData: null,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

async function createSearch(options: {
  enabled?: boolean;
  intervalSeconds?: number;
} = {}): Promise<string> {
  const created = await searchesService.create({
    name: `${TEST_SEARCH_PREFIX}${randomUUID()}`,
    intervalSeconds: options.intervalSeconds ?? 60,
    filters: { text: 'TypeScript', search_field: [], experience: [], work_format: [] },
  });
  if (options.enabled) {
    await searchesService.update(created.id, { enabled: true });
  }
  return created.id;
}

async function insertRun(
  searchId: string,
  options: {
    id?: string;
    trigger?: 'manual' | 'scheduled';
    status?: 'running' | 'success' | 'partial' | 'failed';
    startedAt: Date;
  },
): Promise<string> {
  const id = options.id ?? randomUUID();
  await pool.query(
    `INSERT INTO collection_runs (id, search_id, trigger, status, started_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, searchId, options.trigger ?? 'manual', options.status ?? 'success', options.startedAt],
  );
  return id;
}

async function runsFor(searchId: string): Promise<Record<string, unknown>[]> {
  const result = await pool.query(
    `SELECT id, search_id, trigger, status, started_at, finished_at, pages_fetched,
            fetched_count, inserted_count, updated_count, unchanged_count, error
     FROM collection_runs WHERE search_id = $1 ORDER BY started_at, id`,
    [searchId],
  );
  return result.rows as Record<string, unknown>[];
}

async function waitForRunFinished(runId: string): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const result = await pool.query(
      `SELECT id, search_id, trigger, status, started_at, finished_at, pages_fetched,
              fetched_count, inserted_count, updated_count, unchanged_count, error
       FROM collection_runs WHERE id = $1`,
      [runId],
    );
    const row = result.rows[0] as Record<string, unknown> | undefined;
    if (row && row.status !== 'running') {
      return row;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Scheduled collection run did not finish in time');
}

function schedulerWith(candidates: SearchWithLastRun[]): CollectionSchedulerService {
  const searches = {
    listEnabledWithLastRun: vi.fn().mockResolvedValue(candidates),
  } as unknown as SearchesService;
  return new CollectionSchedulerService(searches, collectionService, configService);
}

beforeAll(async () => {
  await pool.query('DELETE FROM searches WHERE name LIKE $1', [`${TEST_SEARCH_PREFIX}%`]);
  await pool.query('DELETE FROM vacancies WHERE external_id LIKE $1', [`${TEST_VACANCY_PREFIX}%`]);
  app = await NestFactory.create(SchedulerTestModule, { logger: false });
  await app.init();
  searchesService = app.get(SearchesService);
  collectionService = app.get(CollectionService);
  configService = app.get(CollectorConfigService);
});

beforeEach(() => {
  fetchPage.mockReset().mockResolvedValue(EMPTY_PAGE);
});

afterEach(async () => {
  await pool.query('DELETE FROM searches WHERE name LIKE $1', [`${TEST_SEARCH_PREFIX}%`]);
  await pool.query('DELETE FROM vacancies WHERE external_id LIKE $1', [`${TEST_VACANCY_PREFIX}%`]);
});

afterAll(async () => {
  await app?.close();
  await pool.end();
});

describe('scheduled collection scheduling with PostgreSQL', () => {
  it('reads only enabled searches and attaches their latest run', async () => {
    const enabledId = await createSearch({ enabled: true });
    const withoutRunsId = await createSearch({ enabled: true });
    const disabledId = await createSearch({ enabled: false });
    const olderRunId = randomUUID();
    const newerRunId = randomUUID();
    const olderStartedAt = new Date(Date.now() - 120_000);
    const newerStartedAt = new Date(Date.now() - 60_000);
    await insertRun(enabledId, { id: olderRunId, startedAt: olderStartedAt });
    await insertRun(enabledId, {
      id: newerRunId,
      trigger: 'manual',
      startedAt: newerStartedAt,
    });

    const candidates = await searchesService.listEnabledWithLastRun();
    const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));

    expect(candidateById.has(enabledId)).toBe(true);
    expect(candidateById.has(withoutRunsId)).toBe(true);
    expect(candidateById.has(disabledId)).toBe(false);
    expect(candidateById.get(enabledId)?.lastRun).toMatchObject({
      id: newerRunId,
      trigger: 'manual',
    });
    expect(candidateById.get(withoutRunsId)?.lastRun).toBeNull();
  });

  it('breaks equal startedAt ties by the run id', async () => {
    const searchId = await createSearch({ enabled: true });
    const startedAt = new Date(Date.now() - 30_000);
    const lowerId = '00000000-0000-4000-8000-000000000001';
    const higherId = '00000000-0000-4000-8000-000000000002';
    await insertRun(searchId, { id: lowerId, startedAt });
    await insertRun(searchId, { id: higherId, startedAt });

    const candidates = await searchesService.listEnabledWithLastRun();
    const candidate = candidates.find((item) => item.id === searchId);

    expect(candidate?.lastRun?.id).toBe(higherId);
  });

  it('starts a scheduled run asynchronously and uses the regular collection pipeline', async () => {
    const searchId = await createSearch({ enabled: true, intervalSeconds: 60 });
    const search = await searchesService.get(searchId);
    const vacancyId = newExternalId();
    const pending = deferred<ConnectorPage>();
    fetchPage.mockReturnValueOnce(pending.promise);

    try {
      await schedulerWith([search]).runTick();

      const started = await runsFor(searchId);
      expect(started).toHaveLength(1);
      expect(started[0]).toMatchObject({
        id: expect.any(String),
        search_id: searchId,
        trigger: 'scheduled',
        status: 'running',
        pages_fetched: 0,
        fetched_count: 0,
        inserted_count: 0,
        updated_count: 0,
        unchanged_count: 0,
        error: null,
      });

      pending.resolve({ items: [card(vacancyId)], page: 0, hasNextPage: false });
      const finished = await waitForRunFinished(started[0].id as string);
      expect(finished).toMatchObject({
        trigger: 'scheduled',
        status: 'success',
        pages_fetched: 1,
        fetched_count: 1,
        inserted_count: 1,
        error: null,
      });

      const saved = await pool.query(
        'SELECT id FROM vacancies WHERE external_id = $1',
        [vacancyId],
      );
      expect(saved.rows).toHaveLength(1);
      const links = await pool.query(
        'SELECT COUNT(*)::int AS count FROM search_vacancies WHERE search_id = $1 AND vacancy_id = $2',
        [searchId, saved.rows[0].id],
      );
      expect(links.rows[0].count).toBe(1);
    } finally {
      pending.resolve(EMPTY_PAGE);
    }
  });

  it('does not start a scheduled run after the search was disabled or deleted', async () => {
    const disabledSearchId = await createSearch({ enabled: true });
    const deletedSearchId = await createSearch({ enabled: true });
    const disabledCandidate = await searchesService.get(disabledSearchId);
    const deletedCandidate = await searchesService.get(deletedSearchId);
    await searchesService.update(disabledSearchId, { enabled: false });
    await searchesService.remove(deletedSearchId);

    await schedulerWith([disabledCandidate, deletedCandidate]).runTick();

    expect(await runsFor(disabledSearchId)).toHaveLength(0);
    expect(await runsFor(deletedSearchId)).toHaveLength(0);
  });

  it('skips a scheduled run while another run of the same search is active', async () => {
    const searchId = await createSearch({ enabled: true });
    const pending = deferred<ConnectorPage>();
    fetchPage.mockReturnValueOnce(pending.promise);

    try {
      const first = await collectionService.startScheduledRun(searchId);
      expect(first).toMatchObject({ trigger: 'scheduled', status: 'running' });

      const second = await collectionService.startScheduledRun(searchId);
      expect(second).toBeNull();
      expect(await runsFor(searchId)).toHaveLength(1);

      pending.resolve(EMPTY_PAGE);
      await waitForRunFinished(first!.id);
    } finally {
      pending.resolve(EMPTY_PAGE);
    }
  });
});

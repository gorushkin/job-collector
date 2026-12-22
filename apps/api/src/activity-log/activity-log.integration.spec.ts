import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module, type INestApplication } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiKeyGuard } from '../auth/api-key.guard.js';
import {
  HhConnectorClient,
  HhConnectorError,
  type ConnectorPage,
  type VacancyCard,
} from '../collection/hh-connector.client.js';
import { RunsController } from '../collection/runs.controller.js';
import { CollectionService } from '../collection/collection.service.js';
import {
  CollectorConfigService,
  type CollectorConfig,
} from '../config/collector-config.service.js';
import { DatabaseService } from '../db/database.service.js';
import { InteractiveSearchController } from '../interactive-search/interactive-search.controller.js';
import { InteractiveSearchService } from '../interactive-search/interactive-search.service.js';
import { SearchesController } from '../searches/searches.controller.js';
import { SearchesService } from '../searches/searches.service.js';
import type { SearchFilters } from '../searches/search.validation.js';
import { ActivityLogRejectionFilter } from './activity-log-rejection.filter.js';
import { ActivityLogController } from './activity-log.controller.js';
import { activityLogResponseSchema } from './activity-log.openapi.js';
import { ActivityLogService } from './activity-log.service.js';
import type { ActivityLogSnapshot, LogMode } from './activity-log.types.js';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for database integration tests');
}

const ADMIN_API_KEY = 'activity-log-integration-admin-key';
const TEST_SEARCH_PREFIX = 'Activity log integration test ';
const TEST_VACANCY_PREFIX = 'activity-log-it-';

const fetchPage = vi.fn<(filters: SearchFilters, page: number) => Promise<ConnectorPage>>();
const fakeConnector = { fetchPage } as unknown as HhConnectorClient;

const config: CollectorConfig = {
  hhConnectorBaseUrl: 'http://127.0.0.1:9',
  hhConnectorApiKey: 'activity-log-test-connector-key',
  adminApiKey: ADMIN_API_KEY,
  natsUrl: 'nats://127.0.0.1:4222',
  maxPagesPerRun: 5,
  schedulerTickSeconds: 3600,
  logMode: 'basic',
  logMaxEntries: 1000,
};

function createTestModule(logMode: LogMode) {
  class ActivityLogTestModule {}
  Module({
    controllers: [
      ActivityLogController,
      SearchesController,
      RunsController,
      InteractiveSearchController,
    ],
    providers: [
      DatabaseService,
      ActivityLogService,
      SearchesService,
      CollectionService,
      InteractiveSearchService,
      { provide: CollectorConfigService, useValue: { config: { ...config, logMode } } },
      { provide: HhConnectorClient, useValue: fakeConnector },
      { provide: APP_GUARD, useClass: ApiKeyGuard },
      { provide: APP_FILTER, useClass: ActivityLogRejectionFilter },
    ],
  })(ActivityLogTestModule);
  return ActivityLogTestModule;
}

async function createApp(logMode: LogMode): Promise<INestApplication> {
  const app = await NestFactory.create(createTestModule(logMode), { logger: false });
  await app.init();
  return app;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let basicApp: INestApplication;
let fullApp: INestApplication;
let basicServer: ReturnType<INestApplication['getHttpServer']>;
let fullServer: ReturnType<INestApplication['getHttpServer']>;

function api(server: ReturnType<INestApplication['getHttpServer']>) {
  const client = request(server);
  const authorized = (test: ReturnType<typeof client.get>) =>
    test.set('Authorization', `Bearer ${ADMIN_API_KEY}`);
  return {
    get: (path: string) => authorized(client.get(path)),
    post: (path: string) => authorized(client.post(path)),
    patch: (path: string) => authorized(client.patch(path)),
    delete: (path: string) => authorized(client.delete(path)),
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function newExternalId(): string {
  return `${TEST_VACANCY_PREFIX}${randomUUID()}`;
}

function card(id: string, overrides: Partial<VacancyCard> = {}): VacancyCard {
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
    ...overrides,
  };
}

function connectorPage(
  items: VacancyCard[],
  hasNextPage: boolean | null,
  page = 0,
): ConnectorPage {
  return { items, page, hasNextPage };
}

async function cleanup(): Promise<void> {
  await pool.query('DELETE FROM searches WHERE name LIKE $1', [`${TEST_SEARCH_PREFIX}%`]);
  await pool.query('DELETE FROM vacancies WHERE external_id LIKE $1', [`${TEST_VACANCY_PREFIX}%`]);
}

async function createSearch(
  server: ReturnType<INestApplication['getHttpServer']>,
  name = `${TEST_SEARCH_PREFIX}${randomUUID()}`,
): Promise<{ id: string; name: string }> {
  const response = await api(server).post('/api/v1/searches').send({
    name,
    intervalSeconds: 900,
    filters: {
      text: 'InitialFilterValue',
      work_format: ['REMOTE'],
    },
  }).expect(201);
  return response.body as { id: string; name: string };
}

async function readLog(
  server: ReturnType<INestApplication['getHttpServer']>,
): Promise<ActivityLogSnapshot> {
  const response = await api(server).get('/api/v1/logs').expect(200);
  expect(activityLogResponseSchema.safeParse(response.body).success).toBe(true);
  expect(JSON.stringify(response.body)).not.toContain(ADMIN_API_KEY);
  expect(JSON.stringify(response.body)).not.toContain(config.hhConnectorApiKey);
  return response.body as ActivityLogSnapshot;
}

async function waitForRun(
  server: ReturnType<INestApplication['getHttpServer']>,
  searchId: string,
  runId: string,
): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const response = await api(server).get(`/api/v1/searches/${searchId}/runs/${runId}`);
    expect(response.status).toBe(200);
    if (response.body.status !== 'running') {
      return response.body as Record<string, unknown>;
    }
    await delay(10);
  }
  throw new Error('Collection run did not finish in time');
}

async function startRun(
  server: ReturnType<INestApplication['getHttpServer']>,
  searchId: string,
): Promise<Record<string, unknown>> {
  const response = await api(server).post(`/api/v1/searches/${searchId}/runs`).expect(202);
  return response.body as Record<string, unknown>;
}

async function waitForFetchCall(count = 1): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (fetchPage.mock.calls.length >= count) {
      return;
    }
    await delay(10);
  }
  throw new Error('Connector was not called in time');
}

beforeAll(async () => {
  await cleanup();
  basicApp = await createApp('basic');
  fullApp = await createApp('full');
  basicServer = basicApp.getHttpServer();
  fullServer = fullApp.getHttpServer();
});

afterEach(async () => {
  fetchPage.mockReset();
  await cleanup();
});

afterAll(async () => {
  await basicApp?.close();
  await fullApp?.close();
  await pool.end();
});

describe('activity log with PostgreSQL', () => {
  it('records search lifecycle, effective changes and status changes', async () => {
    const search = await createSearch(basicServer, 'Activity log Frontend');

    let log = await readLog(basicServer);
    let searchEntries = log.entries.filter((entry) => entry.searchId === search.id);
    expect(searchEntries).toHaveLength(1);
    expect(searchEntries[0]).toMatchObject({
      type: 'search.created',
      searchId: search.id,
      searchName: search.name,
    });

    const updatedName = 'Activity log Backend';
    const filters = { text: 'React', area: '26', work_format: ['REMOTE'] };
    await api(basicServer).patch(`/api/v1/searches/${search.id}`).send({
      name: updatedName,
      filters,
      enabled: true,
    }).expect(200);

    log = await readLog(basicServer);
    searchEntries = log.entries.filter((entry) => entry.searchId === search.id);
    expect(searchEntries.map((entry) => entry.type)).toEqual([
      'search.status_changed',
      'search.updated',
      'search.created',
    ]);
    expect(searchEntries[1]).toMatchObject({
      type: 'search.updated',
      searchId: search.id,
      searchName: updatedName,
      changedFields: ['name', 'filters'],
    });
    expect(searchEntries[0]).toMatchObject({
      type: 'search.status_changed',
      searchId: search.id,
      searchName: updatedName,
      enabledBefore: false,
      enabledAfter: true,
    });
    expect(JSON.stringify(log)).not.toContain('InitialFilterValue');
    expect(JSON.stringify(log)).not.toContain('React');

    await api(basicServer).patch(`/api/v1/searches/${search.id}`).send({
      name: updatedName,
      filters,
      enabled: true,
    }).expect(200);
    log = await readLog(basicServer);
    expect(log.entries.filter((entry) => entry.searchId === search.id)).toHaveLength(3);

    await api(basicServer).patch(`/api/v1/searches/${search.id}`).send({
      enabled: false,
    }).expect(200);
    log = await readLog(basicServer);
    searchEntries = log.entries.filter((entry) => entry.searchId === search.id);
    expect(searchEntries[0]).toMatchObject({
      type: 'search.status_changed',
      enabledBefore: true,
      enabledAfter: false,
    });
    expect(searchEntries).toHaveLength(4);

    await api(basicServer).delete(`/api/v1/searches/${search.id}`).expect(204);
    log = await readLog(basicServer);
    searchEntries = log.entries.filter((entry) => entry.searchId === search.id);
    expect(searchEntries[0]).toMatchObject({
      type: 'search.deleted',
      searchId: search.id,
      searchName: updatedName,
    });
    expect(searchEntries).toHaveLength(5);
  });

  it('does not record rejected, read, unauthorized or interactive search requests in basic mode', async () => {
    await createSearch(basicServer);
    const before = (await readLog(basicServer)).entries.length;

    await api(basicServer).post('/api/v1/searches').send({ name: 'invalid' }).expect(400);
    await api(basicServer).get('/api/v1/searches').expect(200);
    await api(basicServer).get('/api/v1/searches/invalid-id').expect(400);
    await api(basicServer).patch(`/api/v1/searches/${randomUUID()}`).send({}).expect(404);

    fetchPage.mockResolvedValueOnce(connectorPage([], false));
    await api(basicServer).post('/api/v1/search').send({
      filters: { text: 'anything' },
      page: 1,
    }).expect(200);

    await request(basicServer).post('/api/v1/searches')
      .send({ name: 'unauthorized', intervalSeconds: 900, filters: { text: 'x' } })
      .expect(401);
    const unauthorizedLog = await request(basicServer).get('/api/v1/logs').expect(401);
    expect(unauthorizedLog.body).toEqual({
      message: 'Unauthorized',
      errorCode: 'UNAUTHORIZED',
    });

    expect((await readLog(basicServer)).entries).toHaveLength(before);
  });

  it('records run completion once without events for the start or pages', async () => {
    const search = await createSearch(basicServer);
    const firstPage = deferred<ConnectorPage>();
    const secondPage = deferred<ConnectorPage>();
    fetchPage
      .mockReturnValueOnce(firstPage.promise)
      .mockReturnValueOnce(secondPage.promise);

    const started = await startRun(basicServer, search.id);
    await waitForFetchCall(1);
    let searchEntries = (await readLog(basicServer)).entries.filter((entry) => (
      entry.searchId === search.id
    ));
    expect(searchEntries.map((entry) => entry.type)).toEqual(['search.created']);

    firstPage.resolve(connectorPage([card(newExternalId())], true, 0));
    await waitForFetchCall(2);
    searchEntries = (await readLog(basicServer)).entries.filter((entry) => (
      entry.searchId === search.id
    ));
    expect(searchEntries.map((entry) => entry.type)).toEqual(['search.created']);

    secondPage.resolve(connectorPage([], false, 1));
    const finished = await waitForRun(basicServer, search.id, started.id as string);
    expect(finished.status).toBe('success');

    const log = await readLog(basicServer);
    const runEvents = log.entries.filter((entry) => (
      entry.type === 'run.finished' && entry.searchId === search.id
    ));
    expect(runEvents).toHaveLength(1);
    expect(runEvents[0]).toMatchObject({
      type: 'run.finished',
      searchId: search.id,
      searchName: search.name,
      trigger: 'manual',
      status: 'success',
      fetchedCount: 1,
      insertedCount: 1,
      updatedCount: 0,
      unchangedCount: 0,
      error: null,
    });
  });

  it('keeps inserted, updated and unchanged counters aligned with the run', async () => {
    const search = await createSearch(basicServer);
    const firstId = newExternalId();
    const secondId = newExternalId();
    const thirdId = newExternalId();

    fetchPage.mockResolvedValueOnce(connectorPage([
      card(firstId, { title: 'First' }),
      card(secondId, { title: 'Second' }),
    ], false));
    const firstRun = await startRun(basicServer, search.id);
    await waitForRun(basicServer, search.id, firstRun.id as string);

    let log = await readLog(basicServer);
    expect(log.entries[0]).toMatchObject({
      type: 'run.finished',
      fetchedCount: 2,
      insertedCount: 2,
      updatedCount: 0,
      unchangedCount: 0,
    });

    fetchPage.mockResolvedValueOnce(connectorPage([
      card(firstId, { title: 'First' }),
      card(secondId, { title: 'Second', lastChangedAt: '2026-01-02T00:00:00.000Z' }),
      card(thirdId, { title: 'Third' }),
    ], false));
    const secondRun = await startRun(basicServer, search.id);
    await waitForRun(basicServer, search.id, secondRun.id as string);

    log = await readLog(basicServer);
    expect(log.entries[0]).toMatchObject({
      type: 'run.finished',
      status: 'success',
      fetchedCount: 3,
      insertedCount: 1,
      updatedCount: 1,
      unchangedCount: 1,
      error: null,
    });
  });

  it('records the scheduled trigger and does not record skipped scheduled runs', async () => {
    const search = await createSearch(basicServer);
    await api(basicServer).patch(`/api/v1/searches/${search.id}`).send({
      enabled: true,
    }).expect(200);
    fetchPage.mockResolvedValue(connectorPage([], false));

    const run = await basicApp.get(CollectionService).startScheduledRun(search.id);
    expect(run).not.toBeNull();
    await waitForRun(basicServer, search.id, run!.id);

    const disabled = await createSearch(basicServer);
    expect(await basicApp.get(CollectionService).startScheduledRun(disabled.id)).toBeNull();

    const log = await readLog(basicServer);
    const scheduledEvents = log.entries.filter((entry) => (
      entry.type === 'run.finished' && entry.searchId === search.id
    ));
    expect(scheduledEvents).toHaveLength(1);
    expect(scheduledEvents[0]).toMatchObject({
      trigger: 'scheduled',
      status: 'success',
      fetchedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      error: null,
    });
    expect(log.entries.filter((entry) => (
      entry.type === 'run.finished' && entry.searchId === disabled.id
    ))).toHaveLength(0);
  });

  it('records partial and failed run results with the error', async () => {
    const partialSearch = await createSearch(basicServer);
    fetchPage.mockResolvedValueOnce(connectorPage([card(newExternalId())], null, 0));
    const partialStarted = await startRun(basicServer, partialSearch.id);
    const partialFinished = await waitForRun(
      basicServer,
      partialSearch.id,
      partialStarted.id as string,
    );
    expect(partialFinished).toMatchObject({
      status: 'partial',
      error: 'PAGINATION_UNKNOWN',
      fetchedCount: 1,
      insertedCount: 1,
    });

    const failedSearch = await createSearch(basicServer);
    fetchPage.mockRejectedValueOnce(new HhConnectorError('HH_CONNECTOR_UNAVAILABLE'));
    const failedStarted = await startRun(basicServer, failedSearch.id);
    const failedFinished = await waitForRun(
      basicServer,
      failedSearch.id,
      failedStarted.id as string,
    );
    expect(failedFinished).toMatchObject({
      status: 'failed',
      error: 'HH_CONNECTOR_UNAVAILABLE',
      fetchedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
    });

    const log = await readLog(basicServer);
    expect(log.entries.find((entry) => (
      entry.type === 'run.finished' && entry.searchId === partialSearch.id
    ))).toMatchObject({
      status: 'partial',
      fetchedCount: 1,
      insertedCount: 1,
      updatedCount: 0,
      unchangedCount: 0,
      error: 'PAGINATION_UNKNOWN',
    });
    expect(log.entries.find((entry) => (
      entry.type === 'run.finished' && entry.searchId === failedSearch.id
    ))).toMatchObject({
      status: 'failed',
      fetchedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      error: 'HH_CONNECTOR_UNAVAILABLE',
    });
  });

  it('does not record runs recovered on startup', async () => {
    const inserted = await pool.query(
      `INSERT INTO searches (name, interval_seconds, filters, enabled)
       VALUES ($1, 900, $2::jsonb, true)
       RETURNING id`,
      [
        `${TEST_SEARCH_PREFIX}recovery ${randomUUID()}`,
        JSON.stringify({
          text: 'RecoveryFilterValue',
          search_field: [],
          experience: [],
          work_format: [],
        }),
      ],
    );
    const searchId = inserted.rows[0].id as string;
    await pool.query(
      `INSERT INTO collection_runs (search_id, trigger, status)
       VALUES ($1, 'manual', 'running')`,
      [searchId],
    );

    const app = await createApp('basic');
    try {
      expect(app.get(ActivityLogService).snapshot().entries).toEqual([]);
      const recovered = await pool.query(
        'SELECT status, error FROM collection_runs WHERE search_id = $1',
        [searchId],
      );
      expect(recovered.rows[0]).toMatchObject({
        status: 'failed',
        error: 'RUN_INTERRUPTED',
      });
    } finally {
      await app.close();
    }
  });

  it('records rejected mutations and run starts in full mode without recording reads or authorization failures', async () => {
    const before = (await readLog(fullServer)).entries.length;

    const invalidCreate = await api(fullServer).post('/api/v1/searches')
      .send({ name: 'invalid' })
      .expect(400);
    expect(invalidCreate.body).toMatchObject({
      errorCode: 'INVALID_SEARCH_CONFIGURATION',
      message: 'Invalid search configuration',
    });

    let log = await readLog(fullServer);
    expect(log.entries).toHaveLength(before + 1);
    expect(log.entries[0]).toMatchObject({
      type: 'search.mutation_rejected',
      operation: 'create',
      httpStatus: 400,
      errorCode: 'INVALID_SEARCH_CONFIGURATION',
      searchId: null,
      searchName: null,
    });

    await api(fullServer).patch('/api/v1/searches/not-a-uuid').send({}).expect(400);
    const missingId = randomUUID();
    const missingUpdate = await api(fullServer).patch(`/api/v1/searches/${missingId}`)
      .send({})
      .expect(404);
    expect(missingUpdate.body).toMatchObject({ message: 'Search not found' });
    await api(fullServer).post(`/api/v1/searches/${missingId}/runs`).expect(404);

    log = await readLog(fullServer);
    expect(log.entries.slice(0, 3)).toMatchObject([
      {
        type: 'run.start_rejected',
        operation: 'start_run',
        httpStatus: 404,
        errorCode: null,
        searchId: missingId,
      },
      {
        type: 'search.mutation_rejected',
        operation: 'update',
        httpStatus: 404,
        errorCode: null,
        searchId: missingId,
      },
      {
        type: 'search.mutation_rejected',
        operation: 'update',
        httpStatus: 400,
        errorCode: null,
        searchId: null,
      },
    ]);

    const afterRejections = log.entries.length;
    await api(fullServer).get('/api/v1/searches').expect(200);
    fetchPage.mockResolvedValueOnce(connectorPage([], false));
    await api(fullServer).post('/api/v1/search').send({
      filters: { text: 'anything' },
      page: 1,
    }).expect(200);
    await request(fullServer).post('/api/v1/searches')
      .send({ name: 'unauthorized', intervalSeconds: 900, filters: { text: 'x' } })
      .expect(401);
    expect((await readLog(fullServer)).entries).toHaveLength(afterRejections);
  });

  it('records a rejected run start while a run is already in progress', async () => {
    const search = await createSearch(fullServer);
    const page = deferred<ConnectorPage>();
    fetchPage.mockReturnValueOnce(page.promise);

    const started = await startRun(fullServer, search.id);
    await waitForFetchCall(1);
    const conflict = await api(fullServer).post(`/api/v1/searches/${search.id}/runs`)
      .expect(409);
    expect(conflict.body).toMatchObject({
      errorCode: 'SEARCH_RUN_IN_PROGRESS',
      message: 'Search run already in progress',
      statusCode: 409,
      error: 'Conflict',
    });

    const log = await readLog(fullServer);
    expect(log.entries[0]).toMatchObject({
      type: 'run.start_rejected',
      operation: 'start_run',
      httpStatus: 409,
      errorCode: 'SEARCH_RUN_IN_PROGRESS',
      searchId: search.id,
      searchName: null,
    });
    expect(log.entries.find((entry) => (
      entry.type === 'search.created' && entry.searchId === search.id
    ))).toBeDefined();

    page.resolve(connectorPage([], false));
    await waitForRun(fullServer, search.id, started.id as string);
  });
});

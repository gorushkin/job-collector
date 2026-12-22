import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger, Module, type INestApplication } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiKeyGuard } from '../auth/api-key.guard.js';
import { ActivityLogService } from '../activity-log/activity-log.service.js';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { DatabaseService } from '../db/database.service.js';
import { vacancyEventSchema } from '../events/vacancy-event.js';
import { createHttpRequestLoggingMiddleware } from '../logging/http-request-logging.middleware.js';
import { SearchesController } from '../searches/searches.controller.js';
import { SearchesService } from '../searches/searches.service.js';
import type { SearchFilters } from '../searches/search.validation.js';
import { CollectionService } from './collection.service.js';
import {
  HhConnectorClient,
  HhConnectorError,
  type ConnectorPage,
  type VacancyCard,
} from './hh-connector.client.js';
import { collectionRunResponseSchema } from './run.openapi.js';
import { RunsController } from './runs.controller.js';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for database integration tests');
}

process.env.HH_CONNECTOR_BASE_URL = 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY = 'collection-integration-test-key';
process.env.COLLECTOR_MAX_PAGES_PER_RUN = '2';
process.env.ADMIN_API_KEY = 'collection-integration-admin-key';
process.env.NATS_URL = 'nats://127.0.0.1:4222';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

const TEST_SEARCH_PREFIX = 'Collection integration test ';
const TEST_VACANCY_PREFIX = 'collection-it-';

const fetchPage = vi.fn<(filters: SearchFilters, page: number) => Promise<ConnectorPage>>();
const fakeConnector = { fetchPage } as unknown as HhConnectorClient;

class CollectionTestModule {}

Module({
  controllers: [SearchesController, RunsController],
  providers: [
    DatabaseService,
    ActivityLogService,
    SearchesService,
    CollectorConfigService,
    { provide: HhConnectorClient, useValue: fakeConnector },
    CollectionService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})(CollectionTestModule);

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;

function api() {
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

async function createSearch(): Promise<{ id: string; enabled: boolean }> {
  const response = await api().post('/api/v1/searches').send({
    name: `${TEST_SEARCH_PREFIX}${randomUUID()}`,
    intervalSeconds: 900,
    filters: { text: 'TypeScript' },
  }).expect(201);
  return response.body as { id: string; enabled: boolean };
}

async function startRun(searchId: string): Promise<Record<string, unknown>> {
  const response = await api().post(`/api/v1/searches/${searchId}/runs`).expect(202);
  expect(collectionRunResponseSchema.safeParse(response.body).success).toBe(true);
  return response.body as Record<string, unknown>;
}

async function waitForRun(searchId: string, runId: string): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const response = await api().get(`/api/v1/searches/${searchId}/runs/${runId}`);
    expect(response.status).toBe(200);
    if (response.body.status !== 'running') {
      expect(collectionRunResponseSchema.safeParse(response.body).success).toBe(true);
      return response.body as Record<string, unknown>;
    }
    await delay(10);
  }
  throw new Error('Collection run did not finish in time');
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
  await pool.query('DELETE FROM searches WHERE name LIKE $1', [`${TEST_SEARCH_PREFIX}%`]);
  await pool.query('DELETE FROM vacancies WHERE external_id LIKE $1', [`${TEST_VACANCY_PREFIX}%`]);
  app = await NestFactory.create(CollectionTestModule, { logger: false });
  app.use(createHttpRequestLoggingMiddleware());
  await app.init();
  server = app.getHttpServer();
});

afterEach(async () => {
  fetchPage.mockReset();
  await pool.query('DELETE FROM searches WHERE name LIKE $1', [`${TEST_SEARCH_PREFIX}%`]);
  await pool.query('DELETE FROM vacancies WHERE external_id LIKE $1', [`${TEST_VACANCY_PREFIX}%`]);
});

afterAll(async () => {
  await app?.close();
  await pool.end();
});

describe('manual collection runs with PostgreSQL', () => {
  it('starts a disabled search, saves unique cards page by page and exposes lastRun', async () => {
    const idA = newExternalId();
    const idB = newExternalId();
    const idC = newExternalId();
    fetchPage
      .mockResolvedValueOnce(connectorPage([
        card(idA, { title: 'A', salaryText: '100' }),
        card(idB),
      ], true, 0))
      .mockResolvedValueOnce(connectorPage([card(idB), card(idC)], false, 1));

    const search = await createSearch();
    expect(search.enabled).toBe(false);

    const started = await startRun(search.id);
    expect(started).toMatchObject({
      searchId: search.id,
      trigger: 'manual',
      status: 'running',
      finishedAt: null,
      error: null,
      pagesFetched: 0,
      fetchedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
    });

    const finished = await waitForRun(search.id, started.id as string);
    expect(finished).toMatchObject({
      id: started.id,
      searchId: search.id,
      trigger: 'manual',
      status: 'success',
      pagesFetched: 2,
      fetchedCount: 3,
      insertedCount: 3,
      updatedCount: 0,
      unchangedCount: 0,
      error: null,
    });
    expect(finished.finishedAt).toEqual(expect.any(String));
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage.mock.calls[0][1]).toBe(0);
    expect(fetchPage.mock.calls[1][1]).toBe(1);

    const vacancies = await pool.query(
      'SELECT external_id, title, salary_text, location FROM vacancies WHERE external_id = ANY($1)',
      [[idA, idB, idC]],
    );
    expect(vacancies.rows).toHaveLength(3);
    expect(vacancies.rows.find((row) => row.external_id === idA)).toMatchObject({
      title: 'A',
      salary_text: '100',
    });
    const links = await pool.query(
      'SELECT COUNT(*)::int AS count FROM search_vacancies WHERE search_id = $1',
      [search.id],
    );
    expect(links.rows[0].count).toBe(3);

    const read = await api().get(`/api/v1/searches/${search.id}`).expect(200);
    expect(read.body.enabled).toBe(false);
    expect(read.body.lastRun).toMatchObject({
      id: started.id,
      searchId: search.id,
      status: 'success',
      fetchedCount: 3,
      insertedCount: 3,
      updatedCount: 0,
      unchangedCount: 0,
      pagesFetched: 2,
    });
    expect(read.body.lastRun.finishedAt).toBe(finished.finishedAt);
    expect(collectionRunResponseSchema.safeParse(read.body.lastRun).success).toBe(true);

    const list = await api().get('/api/v1/searches').expect(200);
    const listed = list.body.find((item: { id: string }) => item.id === search.id);
    expect(listed).toMatchObject({
      enabled: false,
      lastRun: { id: started.id, status: 'success' },
    });
  });

  it('stores the expanded card and accepts a missing title', async () => {
    const id = newExternalId();
    const sourceData = { vacancyId: 140461136, nested: { ok: true } };
    fetchPage.mockResolvedValueOnce(connectorPage([card(id, {
      title: null,
      employerName: null,
      publishedAt: '2026-12-14T10:00:00.000Z',
      createdAt: '2026-12-01T10:00:00.000Z',
      lastChangedAt: '2026-12-15T10:00:00.000Z',
      workFormats: ['ON_SITE', 'REMOTE', 'NEW_FORMAT'],
      responsesCount: 14,
      totalResponsesCount: 302,
      sourceData,
    })], false));
    const search = await createSearch();

    const started = await startRun(search.id);
    const finished = await waitForRun(search.id, started.id as string);

    expect(finished).toMatchObject({
      status: 'success',
      fetchedCount: 1,
      insertedCount: 1,
    });
    const saved = await pool.query(
      `SELECT title, employer_name, published_at, source_created_at, last_changed_at,
              work_formats, responses_count, total_responses_count, source_data
       FROM vacancies WHERE external_id = $1`,
      [id],
    );
    expect(saved.rows[0]).toMatchObject({
      title: null,
      employer_name: null,
      work_formats: ['ON_SITE', 'REMOTE', 'NEW_FORMAT'],
      responses_count: 14,
      total_responses_count: 302,
      source_data: sourceData,
    });
    expect((saved.rows[0].published_at as Date).toISOString())
      .toBe('2026-12-14T10:00:00.000Z');
    expect((saved.rows[0].source_created_at as Date).toISOString())
      .toBe('2026-12-01T10:00:00.000Z');
    expect((saved.rows[0].last_changed_at as Date).toISOString())
      .toBe('2026-12-15T10:00:00.000Z');
  });

  it('logs recognized connector issues without failing the run', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const logWarn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const id = newExternalId();
      fetchPage.mockResolvedValueOnce({
        ...connectorPage([card(id)], false),
        issues: [
          {
            severity: 'error',
            code: 'HH_FIELD_MISSING',
            field: 'title',
            pageUrl: 'https://hh.ru/search/vacancy?page=0',
          },
          {
            severity: 'warning',
            code: 'HH_NODE_MISSING',
            field: 'employerName',
            pageUrl: 'https://hh.ru/search/vacancy?page=0',
          },
          { unexpected: true },
        ],
        diagnostics: { summary: [] },
      });
      const search = await createSearch();

      const started = await startRun(search.id);
      const finished = await waitForRun(search.id, started.id as string);

      expect(finished.status).toBe('success');
      expect(logError).toHaveBeenCalledWith(
        expect.stringContaining('HH_FIELD_MISSING'),
        expect.objectContaining({
          event: 'collection.issue',
          code: 'HH_FIELD_MISSING',
          field: 'title',
          page: 0,
        }),
      );
      expect(logWarn).toHaveBeenCalledWith(
        expect.stringContaining('HH_NODE_MISSING'),
        expect.objectContaining({
          event: 'collection.issue',
          code: 'HH_NODE_MISSING',
          field: 'employerName',
          page: 0,
        }),
      );
      expect(logError.mock.calls.flat().join('\n'))
        .not.toContain('collection-integration-test-key');
      expect(JSON.stringify([logError.mock.calls, logWarn.mock.calls]))
        .not.toContain('pageUrl');
      expect(JSON.stringify([logError.mock.calls, logWarn.mock.calls]))
        .not.toContain('hh.ru/search');
    } finally {
      logError.mockRestore();
      logWarn.mockRestore();
    }
  });

  it('marks the run partial with PAGINATION_UNKNOWN when pagination is unknown', async () => {
    const id = newExternalId();
    fetchPage.mockResolvedValueOnce(connectorPage([card(id)], null));
    const search = await createSearch();

    const started = await startRun(search.id);
    const finished = await waitForRun(search.id, started.id as string);

    expect(finished).toMatchObject({
      status: 'partial',
      pagesFetched: 1,
      fetchedCount: 1,
      insertedCount: 1,
      updatedCount: 0,
      unchangedCount: 0,
      error: 'PAGINATION_UNKNOWN',
    });
    expect(fetchPage).toHaveBeenCalledTimes(1);
    const vacancy = await pool.query('SELECT id FROM vacancies WHERE external_id = $1', [id]);
    expect(vacancy.rows).toHaveLength(1);
  });

  it('keeps saved pages when a later page reports unknown pagination', async () => {
    const idA = newExternalId();
    const idB = newExternalId();
    fetchPage
      .mockResolvedValueOnce(connectorPage([card(idA)], true, 0))
      .mockResolvedValueOnce(connectorPage([card(idB)], null, 1));
    const search = await createSearch();

    const started = await startRun(search.id);
    const finished = await waitForRun(search.id, started.id as string);

    expect(finished).toMatchObject({
      status: 'partial',
      pagesFetched: 2,
      fetchedCount: 2,
      insertedCount: 2,
      error: 'PAGINATION_UNKNOWN',
    });
    expect(fetchPage).toHaveBeenCalledTimes(2);
    const vacancies = await pool.query(
      'SELECT COUNT(*)::int AS count FROM vacancies WHERE external_id = ANY($1)',
      [[idA, idB]],
    );
    expect(vacancies.rows[0].count).toBe(2);
  });

  it('saves counter changes without marking the vacancy as updated', async () => {
    const id = newExternalId();
    const search = await createSearch();

    fetchPage.mockResolvedValueOnce(connectorPage([card(id, { responsesCount: 1 })], false));
    const first = await startRun(search.id);
    await waitForRun(search.id, first.id as string);

    fetchPage.mockResolvedValueOnce(connectorPage([card(id, { responsesCount: 2 })], false));
    const second = await startRun(search.id);
    const finished = await waitForRun(search.id, second.id as string);

    expect(finished).toMatchObject({
      status: 'success',
      fetchedCount: 1,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 1,
    });
    const saved = await pool.query(
      'SELECT responses_count FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(saved.rows[0].responses_count).toBe(2);
    const events = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM vacancy_outbox o
       JOIN vacancies v ON v.id = o.vacancy_id
       WHERE v.external_id = $1`,
      [id],
    );
    expect(events.rows[0].count).toBe(1);
  });

  it('writes discovered and updated events and skips unchanged vacancies', async () => {
    const id = newExternalId();
    const search = await createSearch();

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { title: 'Original', sourceData: { secret: true } })], false),
    );
    const first = await startRun(search.id);
    await waitForRun(search.id, first.id as string);

    const discovered = await pool.query(
      `SELECT o.type, o.payload
       FROM vacancy_outbox o
       JOIN vacancies v ON v.id = o.vacancy_id
       WHERE v.external_id = $1
       ORDER BY o.sequence`,
      [id],
    );
    expect(discovered.rows).toHaveLength(1);
    expect(discovered.rows[0].type).toBe('vacancy.discovered');
    expect(vacancyEventSchema.parse(discovered.rows[0].payload)).toMatchObject({
      type: 'vacancy.discovered',
      schemaVersion: 1,
      vacancy: { externalId: id, title: 'Original' },
    });
    expect(discovered.rows[0].payload.vacancy).not.toHaveProperty('sourceData');
    expect(discovered.rows[0].payload.vacancy).not.toHaveProperty('status');
    expect(discovered.rows[0].payload.vacancy).not.toHaveProperty('novelty');

    fetchPage.mockResolvedValueOnce(connectorPage([card(id, { title: 'Original' })], false));
    const second = await startRun(search.id);
    await waitForRun(search.id, second.id as string);

    const unchanged = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM vacancy_outbox o
       JOIN vacancies v ON v.id = o.vacancy_id
       WHERE v.external_id = $1`,
      [id],
    );
    expect(unchanged.rows[0].count).toBe(1);

    fetchPage.mockResolvedValueOnce(connectorPage([card(id, {
      title: 'Updated',
      lastChangedAt: '2026-01-02T00:00:00.000Z',
    })], false));
    const third = await startRun(search.id);
    await waitForRun(search.id, third.id as string);

    const events = await pool.query(
      `SELECT o.type, o.payload
       FROM vacancy_outbox o
       JOIN vacancies v ON v.id = o.vacancy_id
       WHERE v.external_id = $1
       ORDER BY o.sequence`,
      [id],
    );
    expect(events.rows.map((row) => row.type)).toEqual([
      'vacancy.discovered',
      'vacancy.updated',
    ]);
    expect(events.rows[1].payload).toMatchObject({
      type: 'vacancy.updated',
      vacancy: { externalId: id, title: 'Updated' },
    });
  });

  it('logs run lifecycle, queued events and connector issues without card data or page URLs', async () => {
    const id = newExternalId();
    const vacancy = card(id, { title: `Private title ${id}` });
    const issue = {
      severity: 'error',
      code: 'HH_FIELD_MISSING',
      field: 'title',
      pageUrl: 'https://hh.ru/search/vacancy?text=secret-query',
    };
    const logInfo = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const logWarn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    try {
      const search = await createSearch();
      fetchPage.mockResolvedValueOnce({
        ...connectorPage([vacancy], false),
        issues: [issue],
      });
      const started = await startRun(search.id);
      await waitForRun(search.id, started.id as string);

      const infoParams = logInfo.mock.calls.map((call) => call[1] as Record<string, unknown>);
      const runRequestLog = infoParams.find((params) => (
        params?.event === 'http.request.completed'
        && params.method === 'POST'
        && params.path === `/api/v1/searches/${search.id}/runs`
      ));
      expect(runRequestLog?.requestId).toEqual(expect.any(String));
      expect(infoParams.find((params) => params?.event === 'collection.run.started'))
        .toMatchObject({
          runId: started.id,
          searchId: search.id,
          trigger: 'manual',
          requestId: runRequestLog?.requestId,
        });
      expect(infoParams.find((params) => params?.event === 'collection.run.finished'))
        .toMatchObject({
          runId: started.id,
          searchId: search.id,
          status: 'success',
          fetchedCount: 1,
          insertedCount: 1,
          updatedCount: 0,
          unchangedCount: 0,
          pagesFetched: 1,
          errorCode: null,
          requestId: runRequestLog?.requestId,
        });
      expect(infoParams.filter((params) => params?.event === 'outbox.events_queued'))
        .toEqual([expect.objectContaining({
          source: 'collection',
          runId: started.id,
          searchId: search.id,
          page: 0,
          discovered: 1,
          updated: 0,
          queued: 1,
          requestId: runRequestLog?.requestId,
        })]);

      const errorParams = logError.mock.calls.map((call) => call[1] as Record<string, unknown>);
      expect(errorParams.find((params) => params?.event === 'collection.issue'))
        .toMatchObject({
          runId: started.id,
          code: 'HH_FIELD_MISSING',
          severity: 'error',
          field: 'title',
          page: 0,
        });
      const allLogs = JSON.stringify([
        logInfo.mock.calls,
        logWarn.mock.calls,
        logError.mock.calls,
      ]);
      expect(allLogs).not.toContain('pageUrl');
      expect(allLogs).not.toContain('secret-query');
      expect(allLogs).not.toContain(`Private title ${id}`);

      fetchPage.mockResolvedValueOnce(connectorPage([vacancy], false));
      const second = await startRun(search.id);
      const finished = await waitForRun(search.id, second.id as string);
      expect(finished).toMatchObject({
        status: 'success',
        insertedCount: 0,
        updatedCount: 0,
        unchangedCount: 1,
      });
      expect(logInfo.mock.calls
        .map((call) => call[1] as Record<string, unknown>)
        .filter((params) => params?.event === 'outbox.events_queued'))
        .toHaveLength(1);
    } finally {
      logInfo.mockRestore();
      logWarn.mockRestore();
      logError.mockRestore();
    }
  });

  it('rolls back the vacancy change when writing an outbox event fails', async () => {
    const id = newExternalId();
    const search = await createSearch();
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const logInfo = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await pool.query(`
      DROP TRIGGER IF EXISTS test_fail_vacancy_outbox ON vacancy_outbox;
      DROP FUNCTION IF EXISTS test_fail_vacancy_outbox_fn();
      CREATE FUNCTION test_fail_vacancy_outbox_fn() RETURNS trigger AS $$
      BEGIN
        IF (NEW.payload->'vacancy'->>'externalId') = '${id}' THEN
          RAISE EXCEPTION 'forced outbox failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER test_fail_vacancy_outbox
        BEFORE INSERT ON vacancy_outbox
        FOR EACH ROW EXECUTE FUNCTION test_fail_vacancy_outbox_fn();
    `);

    try {
      fetchPage.mockResolvedValueOnce(connectorPage([card(id)], false));
      const started = await startRun(search.id);
      const finished = await waitForRun(search.id, started.id as string);

      expect(finished).toMatchObject({
        status: 'failed',
        pagesFetched: 0,
        fetchedCount: 0,
        insertedCount: 0,
        error: 'COLLECTION_FAILED',
      });

      const vacancy = await pool.query(
        'SELECT COUNT(*)::int AS count FROM vacancies WHERE external_id = $1',
        [id],
      );
      expect(vacancy.rows[0].count).toBe(0);
      expect(logInfo.mock.calls
        .map((call) => call[1] as Record<string, unknown>)
        .filter((params) => params?.event === 'outbox.events_queued'))
        .toHaveLength(0);
    } finally {
      await pool.query('DROP TRIGGER IF EXISTS test_fail_vacancy_outbox ON vacancy_outbox');
      await pool.query('DROP FUNCTION IF EXISTS test_fail_vacancy_outbox_fn()');
      logError.mockRestore();
      logInfo.mockRestore();
    }
  });

  it('does not count a sourceData-only change as an update', async () => {
    const id = newExternalId();
    const search = await createSearch();

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { sourceData: { version: 1 } })], false),
    );
    const first = await startRun(search.id);
    await waitForRun(search.id, first.id as string);

    const before = await pool.query(
      'SELECT updated_at, source_data FROM vacancies WHERE external_id = $1',
      [id],
    );
    await delay(20);

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { sourceData: { version: 2 } })], false),
    );
    const second = await startRun(search.id);
    const finished = await waitForRun(search.id, second.id as string);

    expect(finished).toMatchObject({
      status: 'success',
      fetchedCount: 1,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 1,
    });
    const after = await pool.query(
      'SELECT updated_at, source_data FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(new Date(after.rows[0].updated_at).getTime())
      .toBe(new Date(before.rows[0].updated_at).getTime());
    expect(after.rows[0].source_data).toEqual({ version: 1 });
  });

  it('saves workFormats changes without marking the vacancy as updated', async () => {
    const id = newExternalId();
    const search = await createSearch();

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { workFormats: ['REMOTE'] })], false),
    );
    const first = await startRun(search.id);
    await waitForRun(search.id, first.id as string);

    const before = await pool.query(
      'SELECT updated_at, work_formats FROM vacancies WHERE external_id = $1',
      [id],
    );
    await delay(20);

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, {
        workFormats: ['HYBRID', 'REMOTE', 'NEW_FORMAT'],
      })], false),
    );
    const second = await startRun(search.id);
    const finished = await waitForRun(search.id, second.id as string);

    expect(finished).toMatchObject({
      status: 'success',
      fetchedCount: 1,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 1,
    });
    const after = await pool.query(
      'SELECT updated_at, work_formats FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(new Date(after.rows[0].updated_at).getTime())
      .toBeGreaterThan(new Date(before.rows[0].updated_at).getTime());
    expect(after.rows[0].work_formats).toEqual(['HYBRID', 'REMOTE', 'NEW_FORMAT']);
    const events = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM vacancy_outbox o
       JOIN vacancies v ON v.id = o.vacancy_id
       WHERE v.external_id = $1`,
      [id],
    );
    expect(events.rows[0].count).toBe(1);
  });

  it('does not count a workFormats reorder as an update', async () => {
    const id = newExternalId();
    const search = await createSearch();

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { workFormats: ['REMOTE', 'HYBRID'] })], false),
    );
    const first = await startRun(search.id);
    await waitForRun(search.id, first.id as string);

    const before = await pool.query(
      'SELECT updated_at FROM vacancies WHERE external_id = $1',
      [id],
    );
    await delay(20);

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { workFormats: ['HYBRID', 'REMOTE'] })], false),
    );
    const second = await startRun(search.id);
    const finished = await waitForRun(search.id, second.id as string);

    expect(finished).toMatchObject({
      status: 'success',
      fetchedCount: 1,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 1,
    });
    const after = await pool.query(
      'SELECT updated_at FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(new Date(after.rows[0].updated_at).getTime())
      .toBe(new Date(before.rows[0].updated_at).getTime());
  });

  it('counts unchanged and updated vacancies on repeated runs and returns the latest lastRun', async () => {
    const id = newExternalId();
    const search = await createSearch();

    fetchPage.mockResolvedValueOnce(connectorPage([card(id, { title: 'Original' })], false));
    const first = await startRun(search.id);
    await waitForRun(search.id, first.id as string);

    const before = await pool.query(
      'SELECT updated_at, last_seen_at FROM vacancies WHERE external_id = $1',
      [id],
    );

    await delay(20);
    fetchPage.mockResolvedValueOnce(connectorPage([card(id, { title: 'Original' })], false));
    const second = await startRun(search.id);
    const secondFinished = await waitForRun(search.id, second.id as string);
    expect(secondFinished).toMatchObject({
      status: 'success',
      fetchedCount: 1,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 1,
    });

    const afterSecond = await pool.query(
      'SELECT updated_at, last_seen_at FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(new Date(afterSecond.rows[0].updated_at).getTime())
      .toBe(new Date(before.rows[0].updated_at).getTime());
    expect(new Date(afterSecond.rows[0].last_seen_at).getTime())
      .toBeGreaterThan(new Date(before.rows[0].last_seen_at).getTime());

    await delay(20);
    fetchPage.mockResolvedValueOnce(connectorPage([card(id, {
      title: 'Updated',
      lastChangedAt: '2026-01-02T00:00:00.000Z',
    })], false));
    const third = await startRun(search.id);
    const thirdFinished = await waitForRun(search.id, third.id as string);
    expect(thirdFinished).toMatchObject({
      status: 'success',
      fetchedCount: 1,
      insertedCount: 0,
      updatedCount: 1,
      unchangedCount: 0,
    });

    const afterThird = await pool.query(
      'SELECT title, updated_at FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(afterThird.rows[0].title).toBe('Updated');
    expect(new Date(afterThird.rows[0].updated_at).getTime())
      .toBeGreaterThan(new Date(afterSecond.rows[0].updated_at).getTime());

    const read = await api().get(`/api/v1/searches/${search.id}`).expect(200);
    expect(read.body.lastRun).toMatchObject({
      id: third.id,
      status: 'success',
      updatedCount: 1,
      unchangedCount: 0,
    });
    expect(read.body.lastRun.id).not.toBe(second.id);
  });

  it('marks the run failed when the first page cannot be fetched', async () => {
    fetchPage.mockRejectedValueOnce(new HhConnectorError('HH_UPSTREAM_UNAVAILABLE'));
    const search = await createSearch();

    const started = await startRun(search.id);
    const finished = await waitForRun(search.id, started.id as string);

    expect(finished).toMatchObject({
      status: 'failed',
      pagesFetched: 0,
      fetchedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      error: 'HH_UPSTREAM_UNAVAILABLE',
    });
    expect(finished.finishedAt).toEqual(expect.any(String));
    expect(fetchPage).toHaveBeenCalledTimes(1);
    const vacancies = await pool.query(
      'SELECT COUNT(*)::int AS count FROM vacancies WHERE external_id LIKE $1',
      [`${TEST_VACANCY_PREFIX}%`],
    );
    expect(vacancies.rows[0].count).toBe(0);
  });

  it('keeps saved pages and marks a run partial when a later page fails', async () => {
    const id = newExternalId();
    fetchPage
      .mockResolvedValueOnce(connectorPage([card(id)], true))
      .mockRejectedValueOnce(new HhConnectorError('HH_CHALLENGE_REQUIRED'));
    const search = await createSearch();

    const started = await startRun(search.id);
    const finished = await waitForRun(search.id, started.id as string);

    expect(finished).toMatchObject({
      status: 'partial',
      pagesFetched: 1,
      fetchedCount: 1,
      insertedCount: 1,
      updatedCount: 0,
      unchangedCount: 0,
      error: 'HH_CHALLENGE_REQUIRED',
    });
    expect(fetchPage).toHaveBeenCalledTimes(2);
    const vacancy = await pool.query('SELECT id FROM vacancies WHERE external_id = $1', [id]);
    expect(vacancy.rows).toHaveLength(1);
    const links = await pool.query(
      'SELECT COUNT(*)::int AS count FROM search_vacancies WHERE search_id = $1',
      [search.id],
    );
    expect(links.rows[0].count).toBe(1);
  });

  it('stops at the configured page limit with PAGE_LIMIT_REACHED', async () => {
    const idA = newExternalId();
    const idB = newExternalId();
    fetchPage
      .mockResolvedValueOnce(connectorPage([card(idA)], true, 0))
      .mockResolvedValueOnce(connectorPage([card(idB)], true, 1));
    const search = await createSearch();

    const started = await startRun(search.id);
    const finished = await waitForRun(search.id, started.id as string);

    expect(finished).toMatchObject({
      status: 'partial',
      pagesFetched: 2,
      fetchedCount: 2,
      insertedCount: 2,
      error: 'PAGE_LIMIT_REACHED',
    });
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('returns before completion and rejects a second run while one is active', async () => {
    const gate = deferred<ConnectorPage>();
    fetchPage.mockImplementationOnce(() => gate.promise);
    const search = await createSearch();

    const started = await startRun(search.id);
    expect(started.status).toBe('running');

    const conflict = await api()
      .post(`/api/v1/searches/${search.id}/runs`)
      .expect(409);
    expect(conflict.body).toMatchObject({
      errorCode: 'SEARCH_RUN_IN_PROGRESS',
      statusCode: 409,
    });
    const runs = await pool.query(
      'SELECT COUNT(*)::int AS count FROM collection_runs WHERE search_id = $1',
      [search.id],
    );
    expect(runs.rows[0].count).toBe(1);

    gate.resolve(connectorPage([], false));
    const finished = await waitForRun(search.id, started.id as string);
    expect(finished.status).toBe('success');
  });

  it('cascades search deletion during a run and stops background work', async () => {
    const gate = deferred<ConnectorPage>();
    const id = newExternalId();
    fetchPage.mockImplementationOnce(() => gate.promise);
    const search = await createSearch();
    const started = await startRun(search.id);
    await waitForFetchCall(1);

    await api().delete(`/api/v1/searches/${search.id}`).expect(204);
    await api().get(`/api/v1/searches/${search.id}`).expect(404);
    await api()
      .get(`/api/v1/searches/${search.id}/runs/${started.id as string}`)
      .expect(404);

    gate.resolve(connectorPage([card(id)], true));
    await delay(200);

    expect(fetchPage).toHaveBeenCalledTimes(1);
    const vacancy = await pool.query(
      'SELECT COUNT(*)::int AS count FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(vacancy.rows[0].count).toBe(0);
    const outbox = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM vacancy_outbox
       WHERE payload->'vacancy'->>'externalId' = $1`,
      [id],
    );
    expect(outbox.rows[0].count).toBe(0);
  });

  it('returns 400 and 404 for invalid or unknown run references', async () => {
    const missingId = '00000000-0000-4000-8000-000000000000';
    const search = await createSearch();
    const other = await createSearch();
    const otherRun = await pool.query(
      "INSERT INTO collection_runs (search_id, trigger, status) VALUES ($1, 'manual', 'success') RETURNING id",
      [other.id],
    );

    await api().post(`/api/v1/searches/${missingId}/runs`).expect(404);
    await api().post('/api/v1/searches/invalid-id/runs').expect(400);
    await api()
      .get(`/api/v1/searches/${search.id}/runs/invalid-id`)
      .expect(400);
    await api()
      .get(`/api/v1/searches/${search.id}/runs/${missingId}`)
      .expect(404);
    await api()
      .get(`/api/v1/searches/${search.id}/runs/${otherRun.rows[0].id as string}`)
      .expect(404);
  });

  it('marks runs left running by a previous process as failed on startup', async () => {
    const search = await createSearch();
    const inserted = await pool.query(
      "INSERT INTO collection_runs (search_id, trigger, status) VALUES ($1, 'manual', 'running') RETURNING id",
      [search.id],
    );
    const runId = inserted.rows[0].id as string;

    const secondApp = await NestFactory.create(CollectionTestModule, { logger: false });
    await secondApp.init();
    await secondApp.close();

    const recovered = await api()
      .get(`/api/v1/searches/${search.id}/runs/${runId}`)
      .expect(200);
    expect(recovered.body).toMatchObject({
      status: 'failed',
      error: 'RUN_INTERRUPTED',
    });
    expect(recovered.body.finishedAt).toEqual(expect.any(String));

    fetchPage.mockResolvedValueOnce(connectorPage([], false));
    const started = await startRun(search.id);
    const finished = await waitForRun(search.id, started.id as string);
    expect(finished.status).toBe('success');
  });

  it('requires the API key for search and run routes', async () => {
    const search = await createSearch();

    await request(server).get('/api/v1/searches').expect(401);
    await request(server).post(`/api/v1/searches/${search.id}/runs`).expect(401);
    await request(server).get(`/api/v1/searches/${search.id}/runs/invalid-id`).expect(401);
  });
});

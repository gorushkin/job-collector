import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger, Module, type INestApplication } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiKeyGuard } from '../auth/api-key.guard.js';
import { ActivityLogService } from '../activity-log/activity-log.service.js';
import {
  HhConnectorClient,
  HhConnectorError,
  type ConnectorPage,
  type VacancyCard,
} from '../collection/hh-connector.client.js';
import { DatabaseService } from '../db/database.service.js';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { vacancyEventSchema } from '../events/vacancy-event.js';
import { createHttpRequestLoggingMiddleware } from '../logging/http-request-logging.middleware.js';
import { SearchesController } from '../searches/searches.controller.js';
import { SearchesService } from '../searches/searches.service.js';
import { VacanciesController } from '../vacancies/vacancies.controller.js';
import { VacanciesService } from '../vacancies/vacancies.service.js';
import { InteractiveSearchController } from './interactive-search.controller.js';
import { interactiveSearchResponseSchema } from './interactive-search.openapi.js';
import { InteractiveSearchService } from './interactive-search.service.js';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for database integration tests');
}

process.env.HH_CONNECTOR_BASE_URL = 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY = 'interactive-search-integration-key';
process.env.ADMIN_API_KEY = 'interactive-search-integration-admin-key';
process.env.NATS_URL = 'nats://127.0.0.1:4222';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

const TEST_SEARCH_PREFIX = 'Interactive search integration test ';
const TEST_VACANCY_PREFIX = 'interactive-search-it-';

const fetchPage = vi.fn<(filters: unknown, page: number) => Promise<ConnectorPage>>();
const fakeConnector = { fetchPage } as unknown as HhConnectorClient;

class InteractiveSearchTestModule {}

Module({
  controllers: [InteractiveSearchController, SearchesController, VacanciesController],
  providers: [
    DatabaseService,
    ActivityLogService,
    InteractiveSearchService,
    SearchesService,
    VacanciesService,
    { provide: HhConnectorClient, useValue: fakeConnector },
    CollectorConfigService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})(InteractiveSearchTestModule);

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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createSearch(): Promise<{ id: string; enabled: boolean; lastRun: null }> {
  const response = await api().post('/api/v1/searches').send({
    name: `${TEST_SEARCH_PREFIX}${randomUUID()}`,
    intervalSeconds: 900,
    filters: { text: 'TypeScript' },
  }).expect(201);
  return response.body as { id: string; enabled: boolean; lastRun: null };
}

async function catalogContains(externalIds: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  let page = 1;
  let totalPages = 1;
  do {
    const response = await api()
      .get(`/api/v1/vacancies?page=${page}&limit=100`)
      .expect(200);
    totalPages = response.body.total > 0 ? Math.ceil(response.body.total / 100) : 0;
    for (const item of response.body.items as Array<{ externalId: string }>) {
      if (externalIds.includes(item.externalId)) {
        found.add(item.externalId);
      }
    }
    page += 1;
  } while (page <= totalPages && found.size < externalIds.length);
  return found;
}

beforeAll(async () => {
  await pool.query('DELETE FROM searches WHERE name LIKE $1', [`${TEST_SEARCH_PREFIX}%`]);
  await pool.query('DELETE FROM vacancies WHERE external_id LIKE $1', [`${TEST_VACANCY_PREFIX}%`]);
  app = await NestFactory.create(InteractiveSearchTestModule, { logger: false });
  app.use(createHttpRequestLoggingMiddleware());
  await app.init();
  server = app.getHttpServer();
});

afterEach(async () => {
  fetchPage.mockReset();
  await pool.query('DELETE FROM searches WHERE name LIKE $1', [`${TEST_SEARCH_PREFIX}%`]);
  await pool.query(
    'DELETE FROM vacancies WHERE external_id LIKE $1',
    [`${TEST_VACANCY_PREFIX}%`],
  );
});

afterAll(async () => {
  await app?.close();
  await pool.end();
});

describe('interactive search with PostgreSQL', () => {
  it('returns one connector page, deduplicates cards and stores them in the catalog', async () => {
    const search = await createSearch();
    const idA = newExternalId();
    const idB = newExternalId();
    fetchPage.mockResolvedValueOnce(connectorPage([
      card(idA, { title: 'A' }),
      card(idB, { title: 'B', salaryText: '100' }),
      card(idA, { title: 'Duplicate A' }),
    ], true, 1));

    const response = await api().post('/api/v1/search').send({
      filters: {
        text: ' TypeScript ',
        search_field: ['name', 'name'],
        work_format: ['REMOTE', 'REMOTE'],
      },
      page: 2,
    }).expect(200);

    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith({
      text: 'TypeScript',
      search_field: ['name'],
      experience: [],
      work_format: ['REMOTE'],
    }, 1);
    expect(response.body).toMatchObject({
      page: 2,
      hasNextPage: true,
    });
    expect(response.body.items).toHaveLength(2);
    expect(response.body.items.map((item: { externalId: string }) => item.externalId))
      .toEqual([idA, idB]);
    expect(response.body.items[0]).toMatchObject({
      source: 'hh',
      externalId: idA,
      title: 'A',
      employerName: 'Example',
      salaryText: null,
      location: null,
      workFormats: null,
      novelty: null,
      publishedAt: null,
      sourceCreatedAt: null,
      lastChangedAt: null,
      status: 'unknown',
      responsesCount: null,
      totalResponsesCount: null,
      changeKind: 'discovered',
    });
    expect(response.body.items[0]).not.toHaveProperty('sourceData');
    expect(interactiveSearchResponseSchema.safeParse(response.body).success).toBe(true);

    expect(await catalogContains([idA, idB])).toEqual(new Set([idA, idB]));

    const runs = await pool.query(
      'SELECT COUNT(*)::int AS count FROM collection_runs WHERE search_id = $1',
      [search.id],
    );
    expect(runs.rows[0].count).toBe(0);
    const links = await pool.query(
      'SELECT COUNT(*)::int AS count FROM search_vacancies WHERE search_id = $1',
      [search.id],
    );
    expect(links.rows[0].count).toBe(0);
    const read = await api().get(`/api/v1/searches/${search.id}`).expect(200);
    expect(read.body).toMatchObject({ enabled: false, lastRun: null });
  });

  it('returns and stores workFormats and computes novelty', async () => {
    const id = newExternalId();
    fetchPage.mockResolvedValueOnce(connectorPage([
      card(id, {
        workFormats: ['REMOTE', 'NEW_FORMAT'],
        publishedAt: '2026-01-01T00:00:00.000Z',
        lastChangedAt: '2026-01-04T00:00:00.000Z',
      }),
    ], false));

    const response = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    expect(interactiveSearchResponseSchema.safeParse(response.body).success).toBe(true);
    expect(response.body.items[0]).toMatchObject({
      externalId: id,
      workFormats: ['REMOTE', 'NEW_FORMAT'],
      novelty: 'W',
    });
    const saved = await pool.query(
      'SELECT work_formats FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(saved.rows[0].work_formats).toEqual(['REMOTE', 'NEW_FORMAT']);
  });

  it('writes vacancy events only when dates change and returns changeKind', async () => {
    const id = newExternalId();
    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { title: 'Original', responsesCount: 1 })], false),
    );
    const first = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);
    expect(first.body.items[0]).toMatchObject({ changeKind: 'discovered' });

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
      vacancy: { externalId: id, title: 'Original' },
    });

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { title: 'Edited', responsesCount: 2 })], false),
    );
    const second = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);
    expect(second.body.items[0]).toMatchObject({
      title: 'Edited',
      responsesCount: 2,
      changeKind: 'unchanged',
    });

    const unchanged = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM vacancy_outbox o
       JOIN vacancies v ON v.id = o.vacancy_id
       WHERE v.external_id = $1`,
      [id],
    );
    expect(unchanged.rows[0].count).toBe(1);

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, {
        title: 'Updated',
        responsesCount: 3,
        lastChangedAt: '2026-01-02T00:00:00.000Z',
      })], false),
    );
    const third = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);
    expect(third.body.items[0]).toMatchObject({ changeKind: 'updated' });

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

  it('logs queued outbox counts with the requestId of the interactive search', async () => {
    const id = newExternalId();
    fetchPage.mockResolvedValueOnce(connectorPage([card(id)], false));
    const logInfo = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    try {
      await api().post('/api/v1/search')
        .send({ filters: { text: 'TypeScript' } })
        .expect(200);

      const params = logInfo.mock.calls
        .map((call) => call[1] as Record<string, unknown>);
      const requestLog = params.find((entry) => (
        entry?.event === 'http.request.completed'
        && entry.method === 'POST'
        && entry.path === '/api/v1/search'
      ));
      const queued = params.find((entry) => entry?.event === 'outbox.events_queued');
      expect(requestLog).toMatchObject({ statusCode: 200, itemsCount: 1 });
      expect(queued).toMatchObject({
        source: 'interactive_search',
        discovered: 1,
        updated: 0,
        queued: 1,
      });
      expect(queued?.requestId).toEqual(expect.any(String));
      expect(queued?.requestId).toBe(requestLog?.requestId);
    } finally {
      logInfo.mockRestore();
    }
  });

  it('updates a vacancy when only workFormats changes', async () => {
    const id = newExternalId();
    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { workFormats: ['REMOTE'] })], false),
    );
    await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    const first = await pool.query(
      'SELECT updated_at, work_formats FROM vacancies WHERE external_id = $1',
      [id],
    );
    await delay(20);

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { workFormats: ['HYBRID', 'REMOTE'] })], false),
    );
    const response = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    const second = await pool.query(
      'SELECT updated_at, work_formats FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(new Date(second.rows[0].updated_at).getTime())
      .toBeGreaterThan(new Date(first.rows[0].updated_at).getTime());
    expect(second.rows[0].work_formats).toEqual(['HYBRID', 'REMOTE']);
    expect(response.body.items[0]).toMatchObject({ changeKind: 'unchanged' });
  });

  it('computes status for returned vacancies relative to the request time', async () => {
    const now = Date.now();
    const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
    const threeDaysAgo = minutesAgo(3 * 24 * 60);
    const scenarios: Array<{ overrides: Partial<VacancyCard>; expected: string }> = [
      { overrides: { createdAt: minutesAgo(1) }, expected: 'c5min' },
      { overrides: { createdAt: minutesAgo(30) }, expected: 'c1h' },
      { overrides: { createdAt: minutesAgo(120) }, expected: 'c24h' },
      {
        overrides: { createdAt: threeDaysAgo, lastChangedAt: minutesAgo(1) },
        expected: 'u5min',
      },
      {
        overrides: { createdAt: threeDaysAgo, lastChangedAt: minutesAgo(30) },
        expected: 'u1h',
      },
      {
        overrides: { createdAt: threeDaysAgo, lastChangedAt: minutesAgo(120) },
        expected: 'u24h',
      },
      {
        overrides: { createdAt: minutesAgo(20 * 60), lastChangedAt: minutesAgo(1) },
        expected: 'c24h',
      },
      {
        overrides: {
          publishedAt: minutesAgo(1),
          createdAt: threeDaysAgo,
          lastChangedAt: threeDaysAgo,
        },
        expected: 'old',
      },
      { overrides: {}, expected: 'unknown' },
    ];
    const prepared = scenarios.map((scenario) => ({
      ...scenario,
      id: newExternalId(),
    }));
    fetchPage.mockResolvedValueOnce(connectorPage(
      prepared.map((scenario) => card(scenario.id, scenario.overrides)),
      false,
    ));

    const response = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    expect(interactiveSearchResponseSchema.safeParse(response.body).success).toBe(true);
    const statuses = Object.fromEntries(
      (response.body.items as Array<{ externalId: string; status: string }>)
        .map((item) => [item.externalId, item.status]),
    );
    expect(statuses).toEqual(
      Object.fromEntries(prepared.map((scenario) => [scenario.id, scenario.expected])),
    );
  });

  it('stores null optional values, accepts connector issues and unknown pagination', async () => {
    const id = newExternalId();
    fetchPage.mockResolvedValueOnce({
      ...connectorPage([
        card(id, {
          title: null,
          employerName: null,
          salaryText: null,
          location: null,
          sourceData: null,
        }),
      ], null),
      issues: [
        {
          severity: 'warning',
          code: 'HH_FIELD_MISSING',
          field: 'title',
          pageUrl: 'https://hh.ru/search/vacancy?page=0',
        },
      ],
      diagnostics: { summary: [] },
    });

    const response = await api().post('/api/v1/search').send({
      filters: { text: 'TypeScript' },
    }).expect(200);

    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage.mock.calls[0][1]).toBe(0);
    expect(response.body).toMatchObject({
      page: 1,
      hasNextPage: null,
    });
    expect(response.body.items[0]).toMatchObject({
      externalId: id,
      title: null,
      employerName: null,
      salaryText: null,
      location: null,
    });
    const saved = await pool.query(
      'SELECT title, employer_name, salary_text, location FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(saved.rows[0]).toEqual({
      title: null,
      employer_name: null,
      salary_text: null,
      location: null,
    });
  });

  it('updates changed cards without touching unchanged timestamps or stored sourceData', async () => {
    const id = newExternalId();
    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { sourceData: { version: 1 } })], false),
    );
    await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    const first = await pool.query(
      `SELECT id, updated_at, last_seen_at, first_seen_at, source_data
       FROM vacancies WHERE external_id = $1`,
      [id],
    );
    await delay(20);

    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, { sourceData: { version: 2 } })], false),
    );
    const secondResponse = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);
    expect(secondResponse.body.items[0]).toMatchObject({ changeKind: 'unchanged' });

    const second = await pool.query(
      'SELECT updated_at, last_seen_at, source_data FROM vacancies WHERE external_id = $1',
      [id],
    );
    expect(new Date(second.rows[0].updated_at).getTime())
      .toBe(new Date(first.rows[0].updated_at).getTime());
    expect(new Date(second.rows[0].last_seen_at).getTime())
      .toBeGreaterThan(new Date(first.rows[0].last_seen_at).getTime());
    expect(second.rows[0].source_data).toEqual({ version: 1 });

    await delay(20);
    fetchPage.mockResolvedValueOnce(
      connectorPage([card(id, {
        title: 'Updated',
        responsesCount: 5,
        sourceData: { version: 3 },
      })], false),
    );
    const response = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    expect(response.body.items[0]).toMatchObject({
      externalId: id,
      title: 'Updated',
      responsesCount: 5,
      changeKind: 'unchanged',
    });
    const third = await pool.query(
      `SELECT title, responses_count, updated_at, first_seen_at, source_data
       FROM vacancies WHERE external_id = $1`,
      [id],
    );
    expect(third.rows[0]).toMatchObject({
      title: 'Updated',
      responses_count: 5,
      source_data: { version: 3 },
    });
    expect(new Date(third.rows[0].updated_at).getTime())
      .toBeGreaterThan(new Date(second.rows[0].updated_at).getTime());
    expect(new Date(third.rows[0].first_seen_at).getTime())
      .toBe(new Date(first.rows[0].first_seen_at).getTime());
  });

  it('keeps previously saved vacancies when they are absent from a new page', async () => {
    const idA = newExternalId();
    const idB = newExternalId();
    fetchPage.mockResolvedValueOnce(connectorPage([card(idA), card(idB)], false));
    await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    fetchPage.mockResolvedValueOnce(connectorPage([card(idA)], false));
    await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(200);

    const saved = await pool.query(
      'SELECT COUNT(*)::int AS count FROM vacancies WHERE external_id = ANY($1)',
      [[idA, idB]],
    );
    expect(saved.rows[0].count).toBe(2);
  });

  it.each([
    { filters: {} },
    { filters: { text: 'x', page: 2 } },
    { filters: { text: 'x', all: true } },
    { filters: { text: 'x', unknown: true } },
    { filters: { text: 'x' }, page: 0 },
    { filters: { text: 'x' }, unexpected: true },
  ])('rejects invalid requests without calling the connector: %j', async (body) => {
    const response = await api().post('/api/v1/search').send(body).expect(400);
    expect(response.body).toMatchObject({
      errorCode: 'INVALID_SEARCH_QUERY',
    });
    expect(response.body.issues).toEqual(expect.any(Array));
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it.each([
    'HH_CONNECTOR_UNAVAILABLE',
    'HH_CONNECTOR_TIMEOUT',
    'HH_CONNECTOR_INVALID_RESPONSE',
    'HH_CONNECTOR_HTTP_503',
  ])('maps connector error %s to 502 without items', async (code) => {
    fetchPage.mockRejectedValueOnce(new HhConnectorError(code));

    const response = await api().post('/api/v1/search')
      .send({ filters: { text: 'TypeScript' } }).expect(502);

    expect(response.body).toMatchObject({
      errorCode: code,
      statusCode: 502,
    });
    expect(response.body).not.toHaveProperty('items');
  });

  it('requires the API key for interactive search and search routes', async () => {
    await request(server).post('/api/v1/search').send({ filters: { text: 'TypeScript' } }).expect(401);
    await request(server).get('/api/v1/searches').expect(401);
    await request(server).get('/api/v1/vacancies').expect(401);
    expect(fetchPage).not.toHaveBeenCalled();
  });
});

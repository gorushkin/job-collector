import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module, type INestApplication } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiKeyGuard } from '../auth/api-key.guard.js';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { DatabaseService } from '../db/database.service.js';
import { vacancies } from '../db/schema.js';
import { vacancyPageResponseSchema, vacancyResponseSchema } from './vacancy.openapi.js';
import { vacancyStatsResponseSchema } from './vacancy-stats.openapi.js';
import { VacanciesController } from './vacancies.controller.js';
import { VacanciesService } from './vacancies.service.js';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for database integration tests');
}

process.env.HH_CONNECTOR_BASE_URL = 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY = 'vacancy-catalog-integration-key';
process.env.ADMIN_API_KEY = 'vacancy-catalog-integration-admin-key';
process.env.NATS_URL = 'nats://127.0.0.1:4222';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

let client: Client;
let db: ReturnType<typeof drizzle>;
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

class CatalogTestModule {}

function values(overrides: Partial<typeof vacancies.$inferInsert> = {}): typeof vacancies.$inferInsert {
  const firstSeenAt = new Date('2026-01-01T00:00:00.000Z');
  const externalId = `catalog-it-${randomUUID()}`;
  return {
    source: 'hh',
    externalId,
    title: `Vacancy ${externalId}`,
    externalUrl: `https://hh.ru/vacancy/${externalId}`,
    employerName: 'Employer',
    salaryText: null,
    location: null,
    firstSeenAt,
    lastSeenAt: firstSeenAt,
    createdAt: firstSeenAt,
    updatedAt: firstSeenAt,
    ...overrides,
  };
}

beforeAll(async () => {
  client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  db = drizzle(client);

  Module({
    controllers: [VacanciesController],
    providers: [
      VacanciesService,
      CollectorConfigService,
      { provide: APP_GUARD, useClass: ApiKeyGuard },
      { provide: DatabaseService, useValue: { db } },
    ],
  })(CatalogTestModule);

  app = await NestFactory.create(CatalogTestModule, { logger: false });
  await app.init();
  server = app.getHttpServer();
});

beforeEach(async () => {
  await client.query('BEGIN');
  await db.delete(vacancies);
});

afterEach(async () => {
  await client.query('ROLLBACK');
});

afterAll(async () => {
  await app?.close();
  await client.end();
});

describe('vacancy catalog HTTP API with PostgreSQL', () => {
  it('returns pages ordered by publishedAt descending with nulls last and a stable total', async () => {
    await db.insert(vacancies).values([
      values({ title: 'Vacancy 1', publishedAt: new Date('2026-01-01T00:00:00.000Z') }),
      values({
        title: 'Vacancy 2',
        publishedAt: new Date('2026-01-02T00:00:00.000Z'),
        employerName: null,
        salaryText: '100 000',
        location: 'Remote',
      }),
      values({ title: 'Vacancy 3', publishedAt: new Date('2026-01-03T00:00:00.000Z') }),
      values({ title: 'Vacancy 4', publishedAt: new Date('2026-01-04T00:00:00.000Z') }),
      values({ title: 'Undated', publishedAt: null }),
    ]);

    const first = await api().get('/api/v1/vacancies').expect(200);
    expect(first.body.page).toBe(1);
    expect(first.body.limit).toBe(20);
    expect(first.body.total).toBe(5);
    expect(vacancyPageResponseSchema.safeParse(first.body).success).toBe(true);
    expect(first.body.items.map((item: { title: string }) => item.title)).toEqual(
      ['Vacancy 4', 'Vacancy 3', 'Vacancy 2', 'Vacancy 1', 'Undated'],
    );
    const newest = first.body.items[0];
    expect(newest).toHaveProperty('id');
    expect(newest).toHaveProperty('publishedAt');
    expect(newest).toHaveProperty('firstSeenAt');
    expect(newest).toHaveProperty('lastSeenAt');
    expect(newest).toHaveProperty('createdAt');
    expect(newest).toHaveProperty('updatedAt');
    expect(first.body.items.every((item: { status: string }) => item.status === 'unknown')).toBe(true);
    expect(first.body.items[2]).toMatchObject({
      employerName: null,
      salaryText: '100 000',
      location: 'Remote',
    });

    const second = await api().get('/api/v1/vacancies?page=2&limit=2').expect(200);
    expect(second.body).toMatchObject({ page: 2, limit: 2, total: 5 });
    expect(vacancyPageResponseSchema.safeParse(second.body).success).toBe(true);
    expect(second.body.items.map((item: { title: string }) => item.title)).toEqual(
      first.body.items.slice(2, 4).map((item: { title: string }) => item.title),
    );

    const third = await api().get('/api/v1/vacancies?page=3&limit=2').expect(200);
    expect(third.body).toMatchObject({ page: 3, limit: 2, total: 5 });
    expect(third.body.items).toHaveLength(1);
    expect(third.body.items[0].title).toBe('Undated');

    const explicit = await api().get('/api/v1/vacancies?sort=publishedAt').expect(200);
    expect(explicit.body.items.map((item: { title: string }) => item.title)).toEqual(
      first.body.items.map((item: { title: string }) => item.title),
    );
  });

  it('orders equal publishedAt by id descending and keeps a re-seen vacancy in place', async () => {
    const publishedAt = new Date('2026-02-01T00:00:00.000Z');
    const older = values({ id: '00000000-0000-4000-8000-000000000001', publishedAt, title: 'Older' });
    const newer = values({ id: '00000000-0000-4000-8000-000000000002', publishedAt, title: 'Newer id' });
    const latest = values({ publishedAt: new Date('2026-02-02T00:00:00.000Z'), title: 'Latest' });
    await db.insert(vacancies).values([older, newer, latest]);

    await db.update(vacancies)
      .set({ lastSeenAt: new Date('2026-03-01T00:00:00.000Z') })
      .where(eq(vacancies.id, older.id!));

    const response = await api().get('/api/v1/vacancies').expect(200);
    expect(response.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Latest',
      'Newer id',
      'Older',
    ]);
  });

  it('moves a vacancy when its publishedAt changes', async () => {
    const firstPublished = values({
      id: '00000000-0000-4000-8000-000000000003',
      title: 'First published',
      publishedAt: new Date('2026-03-01T00:00:00.000Z'),
    });
    const secondPublished = values({
      id: '00000000-0000-4000-8000-000000000004',
      title: 'Second published',
      publishedAt: new Date('2026-03-02T00:00:00.000Z'),
    });
    await db.insert(vacancies).values([firstPublished, secondPublished]);

    await db.update(vacancies)
      .set({ publishedAt: new Date('2026-03-03T00:00:00.000Z') })
      .where(eq(vacancies.id, firstPublished.id!));

    const response = await api().get('/api/v1/vacancies').expect(200);
    expect(response.body.items.map((item: { title: string }) => item.title)).toEqual([
      'First published',
      'Second published',
    ]);
  });

  it('orders by lastChangedAt descending with nulls last, id tie-break and pagination', async () => {
    const sharedChangedAt = new Date('2026-06-03T00:00:00.000Z');
    await db.insert(vacancies).values([
      values({
        id: '00000000-0000-4000-8000-000000000011',
        title: 'Tie lower id',
        publishedAt: new Date('2026-06-20T00:00:00.000Z'),
        lastChangedAt: sharedChangedAt,
        sourceCreatedAt: new Date('2026-06-01T00:00:00.000Z'),
      }),
      values({
        id: '00000000-0000-4000-8000-000000000012',
        title: 'Tie higher id',
        publishedAt: new Date('2026-06-01T00:00:00.000Z'),
        lastChangedAt: sharedChangedAt,
        sourceCreatedAt: new Date('2026-06-20T00:00:00.000Z'),
      }),
      values({
        id: '00000000-0000-4000-8000-000000000013',
        title: 'Changed newest',
        publishedAt: new Date('2026-06-01T00:00:00.000Z'),
        lastChangedAt: new Date('2026-06-05T00:00:00.000Z'),
        sourceCreatedAt: new Date('2026-06-01T00:00:00.000Z'),
      }),
      values({
        id: '00000000-0000-4000-8000-000000000014',
        title: 'No change date',
        publishedAt: new Date('2026-06-20T00:00:00.000Z'),
        lastChangedAt: null,
        sourceCreatedAt: new Date('2026-06-20T00:00:00.000Z'),
      }),
    ]);

    const first = await api().get('/api/v1/vacancies?sort=lastChangedAt&limit=2').expect(200);
    expect(vacancyPageResponseSchema.safeParse(first.body).success).toBe(true);
    expect(first.body).toMatchObject({ page: 1, limit: 2, total: 4 });
    expect(first.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Changed newest',
      'Tie higher id',
    ]);

    const second = await api()
      .get('/api/v1/vacancies?sort=lastChangedAt&page=2&limit=2')
      .expect(200);
    expect(second.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Tie lower id',
      'No change date',
    ]);
  });

  it('orders by sourceCreatedAt descending with nulls last and id tie-break', async () => {
    const sharedCreatedAt = new Date('2026-06-03T00:00:00.000Z');
    await db.insert(vacancies).values([
      values({
        id: '00000000-0000-4000-8000-000000000021',
        title: 'Tie lower id',
        publishedAt: new Date('2026-06-20T00:00:00.000Z'),
        lastChangedAt: new Date('2026-06-20T00:00:00.000Z'),
        sourceCreatedAt: sharedCreatedAt,
      }),
      values({
        id: '00000000-0000-4000-8000-000000000022',
        title: 'Tie higher id',
        publishedAt: new Date('2026-06-01T00:00:00.000Z'),
        lastChangedAt: new Date('2026-06-01T00:00:00.000Z'),
        sourceCreatedAt: sharedCreatedAt,
      }),
      values({
        id: '00000000-0000-4000-8000-000000000023',
        title: 'Created newest',
        publishedAt: new Date('2026-06-01T00:00:00.000Z'),
        lastChangedAt: new Date('2026-06-01T00:00:00.000Z'),
        sourceCreatedAt: new Date('2026-06-05T00:00:00.000Z'),
      }),
      values({
        id: '00000000-0000-4000-8000-000000000024',
        title: 'No creation date',
        publishedAt: new Date('2026-06-20T00:00:00.000Z'),
        lastChangedAt: new Date('2026-06-20T00:00:00.000Z'),
        sourceCreatedAt: null,
      }),
    ]);

    const response = await api().get('/api/v1/vacancies?sort=sourceCreatedAt').expect(200);
    expect(vacancyPageResponseSchema.safeParse(response.body).success).toBe(true);
    expect(response.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Created newest',
      'Tie higher id',
      'Tie lower id',
      'No creation date',
    ]);
  });

  it('keeps the lastChangedAt position stable until that date changes', async () => {
    const unchanged = values({
      id: '00000000-0000-4000-8000-000000000031',
      title: 'Unchanged change date',
      publishedAt: new Date('2026-06-01T00:00:00.000Z'),
      lastChangedAt: new Date('2026-06-03T00:00:00.000Z'),
    });
    const other = values({
      id: '00000000-0000-4000-8000-000000000032',
      title: 'Other',
      publishedAt: new Date('2026-06-02T00:00:00.000Z'),
      lastChangedAt: new Date('2026-06-02T00:00:00.000Z'),
    });
    await db.insert(vacancies).values([unchanged, other]);

    await db.update(vacancies)
      .set({ lastSeenAt: new Date('2026-12-31T00:00:00.000Z') })
      .where(eq(vacancies.id, unchanged.id!));
    const stable = await api().get('/api/v1/vacancies?sort=lastChangedAt').expect(200);
    expect(stable.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Unchanged change date',
      'Other',
    ]);

    await db.update(vacancies)
      .set({ lastChangedAt: new Date('2026-06-01T00:00:00.000Z') })
      .where(eq(vacancies.id, unchanged.id!));
    const moved = await api().get('/api/v1/vacancies?sort=lastChangedAt').expect(200);
    expect(moved.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Other',
      'Unchanged change date',
    ]);
  });

  it('keeps the sourceCreatedAt position stable until that date changes', async () => {
    const unchanged = values({
      id: '00000000-0000-4000-8000-000000000041',
      title: 'Unchanged creation date',
      publishedAt: new Date('2026-06-01T00:00:00.000Z'),
      sourceCreatedAt: new Date('2026-06-03T00:00:00.000Z'),
    });
    const other = values({
      id: '00000000-0000-4000-8000-000000000042',
      title: 'Other',
      publishedAt: new Date('2026-06-02T00:00:00.000Z'),
      sourceCreatedAt: new Date('2026-06-02T00:00:00.000Z'),
    });
    await db.insert(vacancies).values([unchanged, other]);

    await db.update(vacancies)
      .set({ lastSeenAt: new Date('2026-12-31T00:00:00.000Z') })
      .where(eq(vacancies.id, unchanged.id!));
    const stable = await api().get('/api/v1/vacancies?sort=sourceCreatedAt').expect(200);
    expect(stable.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Unchanged creation date',
      'Other',
    ]);

    await db.update(vacancies)
      .set({ sourceCreatedAt: new Date('2026-06-01T00:00:00.000Z') })
      .where(eq(vacancies.id, unchanged.id!));
    const moved = await api().get('/api/v1/vacancies?sort=sourceCreatedAt').expect(200);
    expect(moved.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Other',
      'Unchanged creation date',
    ]);
  });

  it('ignores processing dates for all three sorts', async () => {
    await db.insert(vacancies).values([
      values({
        title: 'Connector dates newest',
        publishedAt: new Date('2026-06-10T00:00:00.000Z'),
        lastChangedAt: new Date('2026-06-10T00:00:00.000Z'),
        sourceCreatedAt: new Date('2026-06-10T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
      values({
        title: 'Processing dates newest',
        publishedAt: new Date('2026-06-01T00:00:00.000Z'),
        lastChangedAt: new Date('2026-06-01T00:00:00.000Z'),
        sourceCreatedAt: new Date('2026-06-01T00:00:00.000Z'),
        createdAt: new Date('2026-12-31T00:00:00.000Z'),
        updatedAt: new Date('2026-12-31T00:00:00.000Z'),
      }),
    ]);

    for (const sort of ['publishedAt', 'lastChangedAt', 'sourceCreatedAt']) {
      const response = await api().get(`/api/v1/vacancies?sort=${sort}`).expect(200);
      expect(response.body.items.map((item: { title: string }) => item.title)).toEqual([
        'Connector dates newest',
        'Processing dates newest',
      ]);
    }
  });

  it('returns expanded nullable fields and omits sourceData', async () => {
    await db.insert(vacancies).values(values({
      title: null,
      publishedAt: new Date('2026-05-01T00:00:00.000Z'),
      sourceCreatedAt: new Date('2026-04-01T00:00:00.000Z'),
      lastChangedAt: new Date('2026-05-02T00:00:00.000Z'),
      workFormats: ['ON_SITE', 'REMOTE', 'NEW_FORMAT'],
      responsesCount: 14,
      totalResponsesCount: 302,
      sourceData: { vacancyId: 123, nested: { ok: true } },
    }));

    const response = await api().get('/api/v1/vacancies').expect(200);

    expect(vacancyPageResponseSchema.safeParse(response.body).success).toBe(true);
    const item = response.body.items[0];
    expect(item).toMatchObject({
      title: null,
      publishedAt: '2026-05-01T00:00:00.000Z',
      sourceCreatedAt: '2026-04-01T00:00:00.000Z',
      lastChangedAt: '2026-05-02T00:00:00.000Z',
      workFormats: ['ON_SITE', 'REMOTE', 'NEW_FORMAT'],
      responsesCount: 14,
      totalResponsesCount: 302,
      novelty: 'W',
    });
    expect(item.status).toBe('old');
    expect(item).not.toHaveProperty('sourceData');
    expect(item).not.toHaveProperty('changeKind');
  });

  it('returns a single vacancy by id with computed fields and without sourceData', async () => {
    const now = Date.now();
    const minute = 60_000;
    const day = 24 * 60 * minute;
    const inserted = values({
      id: '00000000-0000-4000-8000-000000000005',
      title: 'Detailed vacancy',
      sourceData: { vacancyId: 123, nested: { ok: true } },
      publishedAt: new Date(now - 3 * day),
      sourceCreatedAt: new Date(now - 30 * minute),
      lastChangedAt: new Date(now - 2 * day),
      responsesCount: 14,
      totalResponsesCount: 302,
      workFormats: ['ON_SITE', 'REMOTE', 'NEW_FORMAT'],
    });
    await db.insert(vacancies).values(inserted);

    const response = await api().get(`/api/v1/vacancies/${inserted.id}`).expect(200);

    expect(vacancyResponseSchema.safeParse(response.body).success).toBe(true);
    expect(response.body).toMatchObject({
      id: inserted.id,
      title: 'Detailed vacancy',
      responsesCount: 14,
      totalResponsesCount: 302,
      workFormats: ['ON_SITE', 'REMOTE', 'NEW_FORMAT'],
      status: 'c1h',
      novelty: 'W',
    });
    expect(response.body).not.toHaveProperty('sourceData');
    expect(response.body).not.toHaveProperty('changeKind');
  });

  it('rejects an invalid vacancy id', async () => {
    const response = await api().get('/api/v1/vacancies/not-a-uuid').expect(400);

    expect(response.body).toMatchObject({
      errorCode: 'INVALID_VACANCY_ID',
      message: 'Invalid vacancy id',
    });
    expect(response.body.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'id' })]),
    );
  });

  it('returns 404 for an unknown vacancy id', async () => {
    const response = await api()
      .get('/api/v1/vacancies/00000000-0000-4000-8000-000000000000')
      .expect(404);

    expect(response.body).toMatchObject({
      errorCode: 'VACANCY_NOT_FOUND',
      message: 'Vacancy not found',
    });
  });

  it('requires the API key for the vacancy detail route', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    await request(server).get(`/api/v1/vacancies/${id}`).expect(401);
    await request(server).get(`/api/v1/vacancies/${id}`)
      .set('Authorization', 'Bearer wrong')
      .expect(401);
  });

  it('computes novelty from publishedAt and lastChangedAt', async () => {
    const publishedAt = new Date('2026-06-01T00:00:00.000Z');
    const minute = 60_000;
    const hour = 60 * minute;
    const day = 24 * hour;
    const cases = [
      { title: 'Under hour', difference: hour - minute, expected: 'H' },
      { title: 'Exactly hour', difference: hour, expected: 'D' },
      { title: 'Under day', difference: day - minute, expected: 'D' },
      { title: 'Exactly day', difference: day, expected: 'W' },
      { title: 'Under week', difference: 6 * day, expected: 'W' },
      { title: 'Exactly week', difference: 7 * day, expected: 'M' },
      { title: 'Under month', difference: 29 * day, expected: 'M' },
      { title: 'Exactly month', difference: 30 * day, expected: null },
      { title: 'No change date', difference: null, expected: null },
    ];

    await db.insert(vacancies).values(cases.map(({ title, difference }) => values({
      title,
      publishedAt,
      lastChangedAt: difference === null
        ? null
        : new Date(publishedAt.getTime() + difference),
    })));

    const response = await api().get('/api/v1/vacancies?limit=100').expect(200);
    expect(vacancyPageResponseSchema.safeParse(response.body).success).toBe(true);

    const novelties = Object.fromEntries(
      (response.body.items as Array<{ title: string; novelty: string | null }>)
        .map((item) => [item.title, item.novelty]),
    );
    expect(novelties).toEqual(
      Object.fromEntries(cases.map(({ title, expected }) => [title, expected])),
    );
  });

  it('computes status from created and changed dates relative to the request', async () => {
    const now = Date.now();
    const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000);
    const threeDaysAgo = minutesAgo(3 * 24 * 60);

    await db.insert(vacancies).values([
      values({ title: 'Created 1 min', sourceCreatedAt: minutesAgo(1) }),
      values({ title: 'Created 30 min', sourceCreatedAt: minutesAgo(30) }),
      values({ title: 'Created 2 hours', sourceCreatedAt: minutesAgo(120) }),
      values({
        title: 'Changed 1 min',
        sourceCreatedAt: threeDaysAgo,
        lastChangedAt: minutesAgo(1),
      }),
      values({
        title: 'Changed 30 min',
        sourceCreatedAt: threeDaysAgo,
        lastChangedAt: minutesAgo(30),
      }),
      values({
        title: 'Changed 2 hours',
        sourceCreatedAt: threeDaysAgo,
        lastChangedAt: minutesAgo(120),
      }),
      values({
        title: 'Created priority',
        sourceCreatedAt: minutesAgo(20 * 60),
        lastChangedAt: minutesAgo(1),
      }),
      values({
        title: 'Published only',
        publishedAt: minutesAgo(1),
        sourceCreatedAt: threeDaysAgo,
        lastChangedAt: threeDaysAgo,
      }),
      values({ title: 'No dates' }),
    ]);

    const response = await api().get('/api/v1/vacancies?limit=100').expect(200);

    expect(vacancyPageResponseSchema.safeParse(response.body).success).toBe(true);
    const statuses = Object.fromEntries(
      (response.body.items as Array<{ title: string; status: string }>)
        .map((item) => [item.title, item.status]),
    );
    expect(statuses).toEqual({
      'Created 1 min': 'c5min',
      'Created 30 min': 'c1h',
      'Created 2 hours': 'c24h',
      'Changed 1 min': 'u5min',
      'Changed 30 min': 'u1h',
      'Changed 2 hours': 'u24h',
      'Created priority': 'c24h',
      'Published only': 'old',
      'No dates': 'unknown',
    });
  });

  it('returns an empty catalog and an empty page beyond the last vacancy', async () => {
    const empty = await api().get('/api/v1/vacancies').expect(200);
    expect(empty.body).toEqual({ items: [], total: 0, page: 1, limit: 20 });
    expect(vacancyPageResponseSchema.safeParse(empty.body).success).toBe(true);

    await db.insert(vacancies).values([
      values({ firstSeenAt: new Date('2026-04-01T00:00:00.000Z') }),
      values({ firstSeenAt: new Date('2026-04-02T00:00:00.000Z') }),
      values({ firstSeenAt: new Date('2026-04-03T00:00:00.000Z') }),
    ]);

    const beyond = await api().get('/api/v1/vacancies?page=5&limit=2').expect(200);
    expect(beyond.body).toEqual({ items: [], total: 3, page: 5, limit: 2 });
  });

  it.each([
    ['/api/v1/vacancies?page=0', 'page'],
    ['/api/v1/vacancies?page=abc', 'page'],
    ['/api/v1/vacancies?limit=101', 'limit'],
    ['/api/v1/vacancies?sort=createdAt', 'sort'],
    ['/api/v1/vacancies?sort=updatedAt', 'sort'],
    ['/api/v1/vacancies?sort=', 'sort'],
    ['/api/v1/vacancies?searchId=00000000-0000-4000-8000-000000000000', 'searchId'],
  ])('rejects invalid query %s', async (path, issuePath) => {
    const response = await api().get(path).expect(400);
    expect(response.body).toMatchObject({
      errorCode: 'INVALID_CATALOG_QUERY',
      message: 'Invalid catalog query',
    });
    expect(response.body.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: issuePath })]),
    );
  });

  it('requires the API key for the catalog route', async () => {
    await request(server).get('/api/v1/vacancies').expect(401);
    await request(server).get('/api/v1/vacancies').set('Authorization', 'Bearer wrong').expect(401);
  });

  it('returns zero stats for an empty catalog and ignores query parameters', async () => {
    const response = await api().get('/api/v1/vacancies/stats?window=7d').expect(200);

    expect(vacancyStatsResponseSchema.safeParse(response.body).success).toBe(true);
    expect(response.body.windows.map((window: { window: string }) => window.window)).toEqual([
      '1h',
      '6h',
      '24h',
    ]);
    for (const window of response.body.windows as Array<{
      added: unknown;
      updated: unknown;
    }>) {
      expect(window.added).toEqual({ total: 0, remote: 0, nonRemote: 0 });
      expect(window.updated).toEqual({ total: 0, remote: 0, nonRemote: 0 });
    }
    expect(new Date(response.body.generatedAt).toISOString()).toBe(response.body.generatedAt);
  });

  it('counts added and updated vacancies in rolling windows and ignores new ones in updated', async () => {
    const now = Date.now();
    const ago = (minutes: number) => new Date(now - minutes * 60_000);

    await db.insert(vacancies).values([
      values({
        title: 'Added 30m remote',
        createdAt: ago(30),
        updatedAt: ago(30),
        workFormats: ['REMOTE'],
      }),
      values({
        title: 'Added 2h hybrid',
        createdAt: ago(120),
        updatedAt: ago(120),
        workFormats: ['HYBRID'],
      }),
      values({
        title: 'Updated 30m old remote',
        createdAt: ago(3 * 24 * 60),
        updatedAt: ago(30),
        workFormats: ['ON_SITE', 'REMOTE'],
      }),
      values({
        title: 'Updated 2h old without format',
        createdAt: ago(3 * 24 * 60),
        updatedAt: ago(120),
        workFormats: null,
      }),
      values({
        title: 'Old and outdated',
        createdAt: ago(3 * 24 * 60),
        updatedAt: ago(3 * 24 * 60),
        workFormats: ['REMOTE'],
      }),
      values({
        title: 'Added 30m and updated 10m',
        createdAt: ago(30),
        updatedAt: ago(10),
        workFormats: ['FIELD_WORK'],
      }),
      values({
        title: 'Added 20h with empty format',
        createdAt: ago(20 * 60),
        updatedAt: ago(20 * 60),
        workFormats: [],
      }),
    ]);

    const response = await api().get('/api/v1/vacancies/stats').expect(200);
    expect(vacancyStatsResponseSchema.safeParse(response.body).success).toBe(true);

    const windows = Object.fromEntries(
      (response.body.windows as Array<{ window: string }>).map((window) => [
        window.window,
        window,
      ]),
    );
    expect(windows['1h']).toEqual({
      window: '1h',
      added: { total: 2, remote: 1, nonRemote: 1 },
      updated: { total: 1, remote: 1, nonRemote: 0 },
    });
    expect(windows['6h']).toEqual({
      window: '6h',
      added: { total: 3, remote: 1, nonRemote: 2 },
      updated: { total: 2, remote: 1, nonRemote: 1 },
    });
    expect(windows['24h']).toEqual({
      window: '24h',
      added: { total: 4, remote: 1, nonRemote: 3 },
      updated: { total: 2, remote: 1, nonRemote: 1 },
    });
  });

  it('splits added vacancies by remote and nonRemote formats', async () => {
    const now = Date.now();
    const createdAt = new Date(now - 30 * 60_000);
    await db.insert(vacancies).values([
      values({ title: 'Remote', createdAt, updatedAt: createdAt, workFormats: ['REMOTE'] }),
      values({
        title: 'Remote with hybrid',
        createdAt,
        updatedAt: createdAt,
        workFormats: ['HYBRID', 'REMOTE'],
      }),
      values({ title: 'Hybrid', createdAt, updatedAt: createdAt, workFormats: ['HYBRID'] }),
      values({ title: 'On site', createdAt, updatedAt: createdAt, workFormats: ['ON_SITE'] }),
      values({ title: 'Field work', createdAt, updatedAt: createdAt, workFormats: ['FIELD_WORK'] }),
      values({
        title: 'Unknown code',
        createdAt,
        updatedAt: createdAt,
        workFormats: ['NEW_FORMAT'],
      }),
      values({ title: 'Null format', createdAt, updatedAt: createdAt, workFormats: null }),
      values({ title: 'Empty format', createdAt, updatedAt: createdAt, workFormats: [] }),
    ]);

    const response = await api().get('/api/v1/vacancies/stats').expect(200);
    expect(vacancyStatsResponseSchema.safeParse(response.body).success).toBe(true);
    for (const window of response.body.windows as Array<{
      added: { total: number; remote: number; nonRemote: number };
      updated: { total: number; remote: number; nonRemote: number };
    }>) {
      expect(window.added).toEqual({ total: 8, remote: 2, nonRemote: 6 });
      expect(window.updated).toEqual({ total: 0, remote: 0, nonRemote: 0 });
    }
  });

  it('counts repeated updates once, ignores rediscovery without a card change and includes future dates', async () => {
    const now = Date.now();
    const ago = (minutes: number) => new Date(now - minutes * 60_000);
    const multi = values({
      title: 'Updated twice',
      createdAt: ago(3 * 24 * 60),
      updatedAt: ago(30),
      workFormats: ['REMOTE'],
    });
    const rediscovered = values({
      title: 'Rediscovered only',
      createdAt: ago(3 * 24 * 60),
      updatedAt: ago(3 * 24 * 60),
      workFormats: ['REMOTE'],
    });
    const future = values({
      title: 'Future vacancy',
      createdAt: new Date(now + 10 * 60_000),
      updatedAt: new Date(now + 10 * 60_000),
      workFormats: ['REMOTE'],
    });
    await db.insert(vacancies).values([multi, rediscovered, future]);

    await db.update(vacancies)
      .set({ updatedAt: ago(10) })
      .where(eq(vacancies.externalId, multi.externalId));
    await db.update(vacancies)
      .set({ lastSeenAt: new Date(now) })
      .where(eq(vacancies.externalId, rediscovered.externalId));

    const response = await api().get('/api/v1/vacancies/stats').expect(200);
    const oneHour = response.body.windows.find(
      (window: { window: string }) => window.window === '1h',
    );
    expect(oneHour).toEqual({
      window: '1h',
      added: { total: 1, remote: 1, nonRemote: 0 },
      updated: { total: 1, remote: 1, nonRemote: 0 },
    });
  });

  it('requires the API key for the stats route', async () => {
    await request(server).get('/api/v1/vacancies/stats').expect(401);
    await request(server).get('/api/v1/vacancies/stats')
      .set('Authorization', 'Bearer wrong')
      .expect(401);
  });
});

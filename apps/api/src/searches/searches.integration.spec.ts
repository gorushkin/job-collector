import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { searchResponseSchema } from './search.openapi.js';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for database integration tests');
}

process.env.HH_CONNECTOR_BASE_URL ??= 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY ??= 'search-integration-test-key';
process.env.ADMIN_API_KEY ??= 'search-integration-admin-key';
process.env.COLLECTOR_SCHEDULER_TICK_SECONDS ??= '3600';
process.env.NATS_URL ??= 'nats://127.0.0.1:4222';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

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

beforeAll(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  server = app.getHttpServer();
});

afterAll(async () => {
  await pool.query("DELETE FROM searches WHERE name LIKE 'HTTP test %'");
  await pool.end();
  await app?.close();
});

const payload = {
  name: 'HTTP test frontend',
  description: 'First version',
  intervalSeconds: 900,
  enabled: true,
  filters: { text: ' TypeScript ', work_format: ['REMOTE', 'HYBRID'] },
};

describe('search configuration HTTP API with PostgreSQL', () => {
  it('creates a disabled search, lists it, reads it and rejects invalid input', async () => {
    const created = await api().post('/api/v1/searches').send(payload).expect(201);
    expect(created.body).toMatchObject({
      name: payload.name,
      description: payload.description,
      intervalSeconds: 900,
      enabled: false,
      filters: {
        text: 'TypeScript',
        work_format: ['REMOTE', 'HYBRID'],
        search_field: [],
        experience: [],
      },
    });
    expect(created.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.body.createdAt).toBeTruthy();
    expect(created.body.updatedAt).toBeTruthy();
    expect(created.body.lastRun).toBeNull();
    expect(searchResponseSchema.safeParse(created.body).success).toBe(true);

    const list = await api().get('/api/v1/searches').expect(200);
    expect(list.body.some((search: { id: string }) => search.id === created.body.id)).toBe(true);
    expect(searchResponseSchema.safeParse(list.body.find((search: { id: string }) => search.id === created.body.id)).success).toBe(true);
    const read = await api().get(`/api/v1/searches/${created.body.id}`).expect(200);
    expect(read.body).toEqual(created.body);
    expect(searchResponseSchema.safeParse(read.body).success).toBe(true);

    const invalid = await api().post('/api/v1/searches').send({ ...payload, filters: { text: 'x', page: 1 } }).expect(400);
    expect(invalid.body).toMatchObject({ errorCode: 'INVALID_SEARCH_CONFIGURATION', message: 'Invalid search configuration' });
    expect(invalid.body.issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'filters' })]));
    const missing = await api().get('/api/v1/searches/00000000-0000-4000-8000-000000000000').expect(404);
    expect(missing.body).toMatchObject({ statusCode: 404, error: 'Not Found', message: 'Search not found' });
    const badId = await api().get('/api/v1/searches/invalid-id').expect(400);
    expect(badId.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
  });

  it('replaces filters, preserves omitted fields, toggles and deletes a search', async () => {
    const created = await api().post('/api/v1/searches').send(payload).expect(201);
    const id = created.body.id as string;
    const updated = await api().patch(`/api/v1/searches/${id}`).send({
      enabled: true,
      filters: { text: 'React', area: '26' },
    }).expect(200);
    expect(updated.body).toMatchObject({
      name: payload.name,
      description: payload.description,
      intervalSeconds: 900,
      enabled: true,
      filters: { text: 'React', area: '26', search_field: [], experience: [], work_format: [] },
    });
    expect(updated.body.filters).not.toHaveProperty('work_format', ['REMOTE', 'HYBRID']);
    expect(searchResponseSchema.safeParse(updated.body).success).toBe(true);

    const invalid = await api().patch(`/api/v1/searches/${id}`).send({ intervalSeconds: 0 }).expect(400);
    expect(invalid.body.errorCode).toBe('INVALID_SEARCH_CONFIGURATION');
    const deleted = await api().delete(`/api/v1/searches/${id}`).expect(204);
    expect(deleted.text).toBe('');
    await api().get(`/api/v1/searches/${id}`).expect(404);
    await api().delete(`/api/v1/searches/${id}`).expect(404);
  });
});

describe('API key protection of HTTP routes', () => {
  it('rejects missing, malformed and wrong keys without changing data', async () => {
    const name = `HTTP test unauthorized ${randomUUID()}`;

    const missing = await request(server).post('/api/v1/searches')
      .send({ ...payload, name })
      .expect(401);
    expect(missing.body).toEqual({ message: 'Unauthorized', errorCode: 'UNAUTHORIZED' });

    const wrong = await request(server).get('/api/v1/searches')
      .set('Authorization', `Bearer ${ADMIN_API_KEY}-wrong`)
      .expect(401);
    expect(wrong.body).toEqual({ message: 'Unauthorized', errorCode: 'UNAUTHORIZED' });

    await request(server).get('/api/v1/searches')
      .set('Authorization', `Basic ${ADMIN_API_KEY}`)
      .expect(401);

    const stored = await pool.query('SELECT COUNT(*)::int AS count FROM searches WHERE name = $1', [name]);
    expect(stored.rows[0].count).toBe(0);
  });

  it('accepts the configured key and does not expose it in responses', async () => {
    const response = await api().get('/api/v1/searches').expect(200);
    expect(JSON.stringify(response.body)).not.toContain(ADMIN_API_KEY);

    const catalog = await api().get('/api/v1/vacancies').expect(200);
    expect(JSON.stringify(catalog.body)).not.toContain(ADMIN_API_KEY);
  });
});

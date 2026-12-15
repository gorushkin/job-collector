import 'reflect-metadata';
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

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;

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
    const created = await request(server).post('/api/v1/searches').send(payload).expect(201);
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

    const list = await request(server).get('/api/v1/searches').expect(200);
    expect(list.body.some((search: { id: string }) => search.id === created.body.id)).toBe(true);
    expect(searchResponseSchema.safeParse(list.body.find((search: { id: string }) => search.id === created.body.id)).success).toBe(true);
    const read = await request(server).get(`/api/v1/searches/${created.body.id}`).expect(200);
    expect(read.body).toEqual(created.body);
    expect(searchResponseSchema.safeParse(read.body).success).toBe(true);

    const invalid = await request(server).post('/api/v1/searches').send({ ...payload, filters: { text: 'x', page: 1 } }).expect(400);
    expect(invalid.body).toMatchObject({ errorCode: 'INVALID_SEARCH_CONFIGURATION', message: 'Invalid search configuration' });
    expect(invalid.body.issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'filters' })]));
    const missing = await request(server).get('/api/v1/searches/00000000-0000-4000-8000-000000000000').expect(404);
    expect(missing.body).toMatchObject({ statusCode: 404, error: 'Not Found', message: 'Search not found' });
    const badId = await request(server).get('/api/v1/searches/invalid-id').expect(400);
    expect(badId.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
  });

  it('replaces filters, preserves omitted fields, toggles and deletes a search', async () => {
    const created = await request(server).post('/api/v1/searches').send(payload).expect(201);
    const id = created.body.id as string;
    const updated = await request(server).patch(`/api/v1/searches/${id}`).send({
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

    const invalid = await request(server).patch(`/api/v1/searches/${id}`).send({ intervalSeconds: 0 }).expect(400);
    expect(invalid.body.errorCode).toBe('INVALID_SEARCH_CONFIGURATION');
    const deleted = await request(server).delete(`/api/v1/searches/${id}`).expect(204);
    expect(deleted.text).toBe('');
    await request(server).get(`/api/v1/searches/${id}`).expect(404);
    await request(server).delete(`/api/v1/searches/${id}`).expect(404);
  });
});

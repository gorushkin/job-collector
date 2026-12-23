import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiKeyGuard } from './auth/api-key.guard.js';
import { ActivityLogController } from './activity-log/activity-log.controller.js';
import { ActivityLogService } from './activity-log/activity-log.service.js';
import { ACTIVITY_LOG_EVENT_TYPES } from './activity-log/activity-log.types.js';
import { CollectorConfigService } from './config/collector-config.service.js';
import { SearchesController } from './searches/searches.controller.js';
import { SearchesService } from './searches/searches.service.js';
import { configureSwagger } from './swagger.js';
import { RunsController } from './collection/runs.controller.js';
import { CollectionService } from './collection/collection.service.js';
import { HhConnectorDiagnosticsController } from './collection/hh-connector-diagnostics.controller.js';
import { HhConnectorDiagnosticsService } from './collection/hh-connector-diagnostics.service.js';
import { VacanciesController } from './vacancies/vacancies.controller.js';
import { VacanciesService } from './vacancies/vacancies.service.js';
import { InteractiveSearchController } from './interactive-search/interactive-search.controller.js';
import { InteractiveSearchService } from './interactive-search/interactive-search.service.js';

process.env.HH_CONNECTOR_BASE_URL = 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY = 'swagger-test-connector-key';
process.env.ADMIN_API_KEY = 'swagger-test-admin-key';
process.env.NATS_URL = 'nats://127.0.0.1:4222';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY;
const vacancyStatuses = [
  'c5min',
  'c1h',
  'c24h',
  'u5min',
  'u1h',
  'u24h',
  'old',
  'unknown',
];
const vacancyNovelties = ['H', 'D', 'W', 'M'];

class TestModule {}

Module({
  controllers: [
    ActivityLogController,
    SearchesController,
    RunsController,
    VacanciesController,
    HhConnectorDiagnosticsController,
    InteractiveSearchController,
  ],
  providers: [
    ActivityLogService,
    { provide: SearchesService, useValue: {} },
    { provide: CollectionService, useValue: {} },
    { provide: VacanciesService, useValue: {} },
    { provide: HhConnectorDiagnosticsService, useValue: {} },
    { provide: InteractiveSearchService, useValue: {} },
    CollectorConfigService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})(TestModule);

const apps: INestApplication[] = [];

async function createApp(environment: string): Promise<INestApplication> {
  const app = await NestFactory.create(TestModule, { logger: false });
  configureSwagger(app, environment);
  await app.init();
  apps.push(app);
  return app;
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('Swagger availability', () => {
  it.each(['development', 'test'])('serves UI and JSON in %s', async (environment) => {
    const app = await createApp(environment);
    const server = app.getHttpServer();
    const ui = await request(server).get('/docs').expect(200);
    expect(ui.headers['content-type']).toContain('text/html');
    const json = await request(server).get('/docs-json').expect(200);
    expect(json.body.openapi).toMatch(/^3\./);
  });

  it('does not expose documentation in production', async () => {
    const app = await createApp('production');
    const server = app.getHttpServer();
    await request(server).get('/docs').expect(404);
    await request(server).get('/docs-json').expect(404);
  });

  it('keeps documentation accessible without the key while protecting API routes', async () => {
    const app = await createApp('test');
    const server = app.getHttpServer();

    await request(server).get('/docs').expect(200);
    await request(server).get('/docs-json').expect(200);
    const unauthorized = await request(server).get('/api/v1/searches').expect(401);
    expect(unauthorized.body).toEqual({ message: 'Unauthorized', errorCode: 'UNAUTHORIZED' });
  });
});

describe('OpenAPI request bodies', () => {
  it('uses the accepted Zod input instead of the normalized output', async () => {
    const app = await createApp('test');
    const { body } = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const create = body.paths['/api/v1/searches'].post.requestBody.content['application/json'].schema;
    const patch = body.paths['/api/v1/searches/{id}'].patch.requestBody.content['application/json'].schema;

    expect(create.required).toEqual(['name', 'intervalSeconds', 'filters']);
    expect(create.additionalProperties).toBe(false);
    expect(create.properties.filters.required).toEqual(['text']);
    expect(create.properties.filters.additionalProperties).toBe(false);
    expect(create.properties.filters.properties.work_format.items.enum).toEqual([
      'ON_SITE', 'REMOTE', 'HYBRID', 'FIELD_WORK',
    ]);
    expect(create.properties.filters.properties.area.pattern).toBe('^[1-9]\\d*$');
    expect(create.properties.filters.properties.page).toBeUndefined();
    expect(create.properties.filters.required).not.toContain('work_format');
    expect(patch.required).toBeUndefined();
    expect(patch.properties.filters.required).toEqual(['text']);
  });
});

describe('OpenAPI operations', () => {
  it('describes methods, parameters, responses, and errors', async () => {
    const app = await createApp('test');
    const { body } = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const collection = body.paths['/api/v1/searches'];
    const item = body.paths['/api/v1/searches/{id}'];
    const runStart = body.paths['/api/v1/searches/{id}/runs'];
    const runItem = body.paths['/api/v1/searches/{id}/runs/{runId}'];
    const catalog = body.paths['/api/v1/vacancies'];
    const vacancy = body.paths['/api/v1/vacancies/{id}'];
    const stats = body.paths['/api/v1/vacancies/stats'];
    const diagnostics = body.paths['/api/v1/hh-connector/diagnostics'];
    const interactiveSearch = body.paths['/api/v1/search'];
    const logs = body.paths['/api/v1/logs'];

    expect(Object.keys(body.paths).sort()).toEqual([
      '/api/v1/hh-connector/diagnostics',
      '/api/v1/logs',
      '/api/v1/search',
      '/api/v1/searches',
      '/api/v1/searches/{id}',
      '/api/v1/searches/{id}/runs',
      '/api/v1/searches/{id}/runs/{runId}',
      '/api/v1/vacancies',
      '/api/v1/vacancies/stats',
      '/api/v1/vacancies/{id}',
    ]);
    expect(Object.keys(collection).sort()).toEqual(['get', 'post']);
    expect(Object.keys(item).sort()).toEqual(['delete', 'get', 'patch']);
    expect(Object.keys(runStart)).toEqual(['post']);
    expect(Object.keys(runItem)).toEqual(['get']);
    expect(Object.keys(catalog)).toEqual(['get']);
    expect(Object.keys(vacancy)).toEqual(['get']);
    expect(Object.keys(stats)).toEqual(['get']);
    expect(Object.keys(diagnostics)).toEqual(['get']);
    expect(Object.keys(interactiveSearch)).toEqual(['post']);
    expect(Object.keys(logs)).toEqual(['get']);
    expect(Object.keys(collection.post.responses).sort()).toEqual(['201', '400', '401']);
    expect(Object.keys(collection.get.responses)).toEqual(['200', '401']);
    expect(Object.keys(item.get.responses).sort()).toEqual(['200', '400', '401', '404']);
    expect(Object.keys(item.patch.responses).sort()).toEqual(['200', '400', '401', '404']);
    expect(Object.keys(item.delete.responses).sort()).toEqual(['204', '400', '401', '404']);
    expect(Object.keys(runStart.post.responses).sort()).toEqual(['202', '400', '401', '404', '409']);
    expect(Object.keys(runItem.get.responses).sort()).toEqual(['200', '400', '401', '404']);
    expect(Object.keys(catalog.get.responses).sort()).toEqual(['200', '400', '401']);
    expect(Object.keys(vacancy.get.responses).sort()).toEqual(['200', '400', '401', '404']);
    expect(Object.keys(stats.get.responses).sort()).toEqual(['200', '401']);
    expect(Object.keys(diagnostics.get.responses).sort()).toEqual(['200', '401', '502']);
    expect(Object.keys(interactiveSearch.post.responses).sort()).toEqual(['200', '400', '401', '502']);
    expect(Object.keys(logs.get.responses).sort()).toEqual(['200', '401']);
    expect(collection.get.responses['401'].content['application/json'].schema.properties.errorCode.enum)
      .toEqual(['UNAUTHORIZED']);

    for (const operation of [item.get, item.patch, item.delete]) {
      expect(operation.parameters).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: 'id', in: 'path', required: true, schema: expect.objectContaining({ format: 'uuid' }) }),
      ]));
    }
    expect(vacancy.get.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'id',
        in: 'path',
        required: true,
        schema: expect.objectContaining({ format: 'uuid' }),
      }),
    ]));
    expect(runStart.post.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'id', in: 'path', required: true, schema: expect.objectContaining({ format: 'uuid' }) }),
    ]));
    expect(runItem.get.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'id', in: 'path', required: true, schema: expect.objectContaining({ format: 'uuid' }) }),
      expect.objectContaining({ name: 'runId', in: 'path', required: true, schema: expect.objectContaining({ format: 'uuid' }) }),
    ]));

    const created = collection.post.responses['201'].content['application/json'].schema;
    expect(created.required).toEqual(expect.arrayContaining([
      'id', 'name', 'description', 'enabled', 'intervalSeconds', 'filters', 'createdAt', 'updatedAt', 'lastRun',
    ]));
    expect(created.properties.id.format).toBe('uuid');
    expect(created.properties.createdAt.format).toBe('date-time');
    expect(created.properties.lastRun).toBeDefined();
    expect(created.properties.filters.required).toEqual(expect.arrayContaining([
      'text', 'search_field', 'experience', 'work_format',
    ]));
    expect(collection.get.responses['200'].content['application/json'].schema.type).toBe('array');
    const started = runStart.post.responses['202'].content['application/json'].schema;
    expect(started.required).toEqual(expect.arrayContaining([
      'id', 'searchId', 'trigger', 'status', 'startedAt', 'finishedAt', 'pagesFetched',
      'fetchedCount', 'insertedCount', 'updatedCount', 'unchangedCount', 'error',
    ]));
    expect(started.properties.status.enum).toEqual(['running', 'success', 'partial', 'failed']);
    expect(started.properties.trigger.enum).toEqual(['manual', 'scheduled']);
    expect(runItem.get.responses['200'].content['application/json'].schema.properties.id.format).toBe('uuid');
    expect(runStart.post.responses['409'].content['application/json'].schema.properties.errorCode.enum).toEqual([
      'SEARCH_RUN_IN_PROGRESS',
    ]);
    expect(catalog.get.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'page',
        in: 'query',
        required: false,
        schema: expect.objectContaining({ type: 'integer', minimum: 1, default: 1 }),
      }),
      expect.objectContaining({
        name: 'limit',
        in: 'query',
        required: false,
        schema: expect.objectContaining({ type: 'integer', minimum: 1, maximum: 100, default: 20 }),
      }),
      expect.objectContaining({
        name: 'sort',
        in: 'query',
        required: false,
        schema: expect.objectContaining({
          type: 'string',
          enum: ['publishedAt', 'lastChangedAt', 'sourceCreatedAt'],
          default: 'publishedAt',
        }),
      }),
    ]));
    const catalogPage = catalog.get.responses['200'].content['application/json'].schema;
    expect(catalogPage.required).toEqual(['items', 'total', 'page', 'limit']);
    expect(catalogPage.properties.items.type).toBe('array');
    expect(catalogPage.properties.items.items.required).toEqual(
      expect.arrayContaining([
        'id', 'source', 'externalId', 'title', 'externalUrl', 'employerName',
        'salaryText', 'location', 'workFormats', 'publishedAt', 'sourceCreatedAt', 'lastChangedAt',
        'responsesCount', 'totalResponsesCount', 'firstSeenAt', 'lastSeenAt',
        'createdAt', 'updatedAt', 'status', 'novelty',
      ]),
    );
    expect(catalogPage.properties.items.items.properties.title.nullable).toBe(true);
    expect(catalogPage.properties.items.items.properties.publishedAt.nullable).toBe(true);
    expect(catalogPage.properties.items.items.properties.sourceCreatedAt.nullable).toBe(true);
    expect(catalogPage.properties.items.items.properties.lastChangedAt.nullable).toBe(true);
    expect(catalogPage.properties.items.items.properties.responsesCount.nullable).toBe(true);
    expect(catalogPage.properties.items.items.properties.totalResponsesCount.nullable).toBe(true);
    expect(catalogPage.properties.items.items.properties.sourceData).toBeUndefined();
    expect(catalogPage.properties.items.items.properties.changeKind).toBeUndefined();
    expect(catalogPage.properties.items.items.properties.workFormats).toMatchObject({
      type: 'array',
      nullable: true,
      items: { type: 'string' },
    });
    expect(catalogPage.properties.items.items.properties.novelty.enum).toEqual(vacancyNovelties);
    expect(catalogPage.properties.items.items.properties.novelty.nullable).toBe(true);
    expect(catalogPage.properties.items.items.properties.status.enum).toEqual(vacancyStatuses);
    expect(catalogPage.properties.items.items.properties.status.nullable).toBeUndefined();
    expect(catalogPage.properties.items.items.properties.employerName.type).toBe('string');
    expect(catalogPage.properties.items.items.properties.employerName.nullable).toBe(true);
    expect(catalog.get.responses['400'].content['application/json'].schema.properties.errorCode.enum).toEqual([
      'INVALID_CATALOG_QUERY',
    ]);
    const vacancyResponse = vacancy.get.responses['200'].content['application/json'].schema;
    expect(vacancyResponse.required).toEqual(expect.arrayContaining([
      'id', 'source', 'externalId', 'title', 'externalUrl', 'employerName',
      'salaryText', 'location', 'workFormats', 'publishedAt', 'sourceCreatedAt', 'lastChangedAt',
      'responsesCount', 'totalResponsesCount', 'firstSeenAt', 'lastSeenAt',
      'createdAt', 'updatedAt', 'status', 'novelty',
    ]));
    expect(vacancyResponse.properties.title.nullable).toBe(true);
    expect(vacancyResponse.properties.sourceData).toBeUndefined();
    expect(vacancyResponse.properties.changeKind).toBeUndefined();
    expect(vacancyResponse.properties.status.enum).toEqual(vacancyStatuses);
    expect(vacancyResponse.properties.status.nullable).toBeUndefined();
    expect(vacancyResponse.properties.novelty.enum).toEqual(vacancyNovelties);
    expect(vacancyResponse.properties.novelty.nullable).toBe(true);
    expect(vacancyResponse.properties.workFormats).toMatchObject({
      type: 'array',
      nullable: true,
      items: { type: 'string' },
    });
    expect(vacancy.get.responses['400'].content['application/json']
      .schema.properties.errorCode.enum).toEqual(['INVALID_VACANCY_ID']);
    expect(vacancy.get.responses['404'].content['application/json']
      .schema.properties.errorCode.enum).toEqual(['VACANCY_NOT_FOUND']);
    expect(vacancy.get.responses['401'].content['application/json']
      .schema.properties.errorCode.enum).toEqual(['UNAUTHORIZED']);
    expect(stats.get.parameters ?? []).toEqual([]);
    const statsResponse = stats.get.responses['200'].content['application/json'].schema;
    expect(statsResponse.required).toEqual(['generatedAt', 'windows']);
    expect(statsResponse.properties.generatedAt.format).toBe('date-time');
    expect(statsResponse.properties.windows.type).toBe('array');
    expect(statsResponse.properties.windows.minItems).toBe(3);
    expect(statsResponse.properties.windows.maxItems).toBe(3);
    const statsWindow = statsResponse.properties.windows.items;
    expect(statsWindow.required).toEqual(['window', 'added', 'updated']);
    expect(statsWindow.properties.window.enum).toEqual(['1h', '6h', '24h']);
    for (const bucket of ['added', 'updated']) {
      expect(statsWindow.properties[bucket].required).toEqual(['total', 'remote', 'nonRemote']);
      for (const field of ['total', 'remote', 'nonRemote']) {
        expect(statsWindow.properties[bucket].properties[field]).toMatchObject({
          type: 'integer',
          minimum: 0,
        });
      }
    }
    expect(stats.get.responses['401'].content['application/json']
      .schema.properties.errorCode.enum).toEqual(['UNAUTHORIZED']);
    const diagnosticsSnapshot = diagnostics.get.responses['200'].content['application/json'].schema;
    expect(diagnosticsSnapshot.required).toEqual(['startedAt', 'summary', 'history']);
    expect(diagnosticsSnapshot.properties.summary.type).toBe('array');
    expect(diagnosticsSnapshot.properties.history.type).toBe('array');
    expect(diagnostics.get.responses['502'].content['application/json'].schema.required).toEqual([
      'errorCode', 'message', 'statusCode', 'error',
    ]);
    const interactiveBody = interactiveSearch.post.requestBody.content['application/json'].schema;
    expect(interactiveBody.required).toEqual(['filters']);
    expect(interactiveBody.additionalProperties).toBe(false);
    expect(interactiveBody.properties.filters.required).toEqual(['text']);
    expect(interactiveBody.properties.filters.additionalProperties).toBe(false);
    expect(interactiveBody.properties.filters.properties.page).toBeUndefined();
    expect(interactiveBody.properties.filters.properties.all).toBeUndefined();
    expect(interactiveBody.properties.page).toMatchObject({
      type: 'integer', minimum: 1, default: 1,
    });
    const interactivePage = interactiveSearch.post.responses['200']
      .content['application/json'].schema;
    expect(interactivePage.required).toEqual(['items', 'page', 'hasNextPage']);
    expect(interactivePage.properties.hasNextPage.nullable).toBe(true);
    expect(interactivePage.properties.items.type).toBe('array');
    expect(interactivePage.properties.items.items.required).toEqual(expect.arrayContaining([
      'id', 'source', 'externalId', 'title', 'externalUrl', 'employerName',
      'salaryText', 'location', 'workFormats', 'publishedAt', 'sourceCreatedAt', 'lastChangedAt',
      'responsesCount', 'totalResponsesCount', 'firstSeenAt', 'lastSeenAt',
      'createdAt', 'updatedAt', 'status', 'novelty', 'changeKind',
    ]));
    expect(interactivePage.properties.items.items.properties.sourceData).toBeUndefined();
    expect(interactivePage.properties.items.items.properties.changeKind).toMatchObject({
      enum: ['discovered', 'updated', 'unchanged'],
    });
    expect(interactivePage.properties.items.items.properties.changeKind.nullable)
      .toBeUndefined();
    expect(interactivePage.properties.items.items.properties.workFormats).toMatchObject({
      type: 'array',
      nullable: true,
      items: { type: 'string' },
    });
    expect(interactivePage.properties.items.items.properties.novelty.enum).toEqual(vacancyNovelties);
    expect(interactivePage.properties.items.items.properties.novelty.nullable).toBe(true);
    expect(interactivePage.properties.items.items.properties.status.enum).toEqual(vacancyStatuses);
    expect(interactivePage.properties.items.items.properties.status.nullable).toBeUndefined();
    expect(interactivePage.properties.items.items.properties.title.nullable).toBe(true);
    expect(interactiveSearch.post.responses['400'].content['application/json']
      .schema.properties.errorCode.enum).toEqual(['INVALID_SEARCH_QUERY']);
    expect(interactiveSearch.post.responses['502'].content['application/json']
      .schema.required).toEqual(['errorCode', 'message', 'statusCode', 'error']);
    const logResponse = logs.get.responses['200'].content['application/json'].schema;
    expect(logResponse.required).toEqual(['mode', 'maxEntries', 'entries']);
    expect(logResponse.properties.mode.enum).toEqual(['basic', 'full']);
    expect(logResponse.properties.maxEntries.type).toBe('integer');
    expect(logResponse.properties.entries.type).toBe('array');
    const logEntry = logResponse.properties.entries.items;
    expect(logEntry.required).toEqual(['id', 'occurredAt', 'type', 'searchId', 'searchName']);
    expect(logEntry.properties.type.enum).toEqual([...ACTIVITY_LOG_EVENT_TYPES]);
    expect(logEntry.properties.id.type).toBe('integer');
    expect(logEntry.properties.occurredAt.format).toBe('date-time');
    expect(logEntry.properties.searchId.nullable).toBe(true);
    expect(logEntry.properties.searchName.nullable).toBe(true);
    for (const field of [
      'changedFields', 'enabledBefore', 'enabledAfter', 'trigger', 'status',
      'fetchedCount', 'insertedCount', 'updatedCount', 'unchangedCount',
      'error', 'operation', 'httpStatus', 'errorCode',
    ]) {
      expect(logEntry.properties[field]).toBeDefined();
    }
    expect(logs.get.responses['401'].content['application/json']
      .schema.properties.errorCode.enum).toEqual(['UNAUTHORIZED']);
    expect(JSON.stringify(diagnostics)).not.toContain('HH_CONNECTOR_BASE_URL');
    expect(JSON.stringify(diagnostics)).not.toContain('HH_CONNECTOR_API_KEY');
    expect(JSON.stringify(body)).not.toContain(ADMIN_API_KEY);
    expect(item.delete.responses['204'].content).toBeUndefined();
    expect(collection.post.responses['400'].content['application/json'].schema.properties.errorCode.enum).toEqual([
      'INVALID_SEARCH_CONFIGURATION',
    ]);
    for (const path of Object.values(body.paths) as Record<string, unknown>[]) {
      for (const operation of Object.values(path) as { responses: Record<string, { content?: Record<string, { schema: unknown }> }> }[]) {
        const successful = Object.entries(operation.responses).filter(([status]) => status.startsWith('2'));
        expect(successful).toHaveLength(1);
        for (const [status, response] of successful) {
          if (status === '204') expect(response.content).toBeUndefined();
          else expect(response.content?.['application/json']?.schema).toBeDefined();
        }
      }
    }
  });
});

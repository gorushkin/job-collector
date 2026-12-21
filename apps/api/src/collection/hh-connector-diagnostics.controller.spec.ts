import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiKeyGuard } from '../auth/api-key.guard.js';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { HhConnectorClient, HhConnectorError } from './hh-connector.client.js';
import { HhConnectorDiagnosticsController } from './hh-connector-diagnostics.controller.js';
import { HhConnectorDiagnosticsService } from './hh-connector-diagnostics.service.js';

process.env.HH_CONNECTOR_BASE_URL = 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY = 'diagnostics-test-connector-key';
process.env.ADMIN_API_KEY = 'diagnostics-test-admin-key';
process.env.NATS_URL = 'nats://127.0.0.1:4222';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY;

const snapshot = {
  startedAt: '2026-12-16T07:00:00.000Z',
  summary: [],
  history: [],
};

const fetchDiagnostics = vi.fn<() => Promise<typeof snapshot>>();

class TestModule {}

Module({
  controllers: [HhConnectorDiagnosticsController],
  providers: [
    HhConnectorDiagnosticsService,
    { provide: HhConnectorClient, useValue: { fetchDiagnostics } },
    CollectorConfigService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})(TestModule);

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
  app = await NestFactory.create(TestModule, { logger: false });
  await app.init();
  server = app.getHttpServer();
});

afterEach(() => {
  fetchDiagnostics.mockReset();
});

afterAll(async () => {
  await app?.close();
});

describe('HH Connector diagnostics HTTP route', () => {
  it('returns the connector snapshot', async () => {
    fetchDiagnostics.mockResolvedValueOnce(snapshot);

    const response = await api()
      .get('/api/v1/hh-connector/diagnostics')
      .expect(200);

    expect(response.body).toEqual(snapshot);
    expect(fetchDiagnostics).toHaveBeenCalledTimes(1);
  });

  it.each([
    'HH_CONNECTOR_UNAVAILABLE',
    'HH_CONNECTOR_TIMEOUT',
    'HH_CONNECTOR_INVALID_RESPONSE',
    'HH_CONNECTOR_HTTP_503',
  ])('maps %s to 502', async (errorCode) => {
    fetchDiagnostics.mockRejectedValueOnce(new HhConnectorError(errorCode));

    const response = await api()
      .get('/api/v1/hh-connector/diagnostics')
      .expect(502);

    expect(response.body).toMatchObject({
      errorCode,
      statusCode: 502,
      error: 'Bad Gateway',
    });
    expect(response.body).not.toHaveProperty('summary');
    expect(response.body).not.toHaveProperty('history');
  });

  it('requires the API key for diagnostics', async () => {
    await request(server).get('/api/v1/hh-connector/diagnostics').expect(401);
    expect(fetchDiagnostics).not.toHaveBeenCalled();
  });
});

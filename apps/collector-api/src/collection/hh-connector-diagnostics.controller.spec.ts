import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { HhConnectorClient, HhConnectorError } from './hh-connector.client.js';
import { HhConnectorDiagnosticsController } from './hh-connector-diagnostics.controller.js';
import { HhConnectorDiagnosticsService } from './hh-connector-diagnostics.service.js';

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
  ],
})(TestModule);

let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;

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

    const response = await request(server)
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

    const response = await request(server)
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
});

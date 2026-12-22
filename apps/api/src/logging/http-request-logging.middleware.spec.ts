import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentLogContext } from './log-context.js';
import { createHttpRequestLoggingMiddleware } from './http-request-logging.middleware.js';

function fakeLogger() {
  return {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
}

type FakeLogger = ReturnType<typeof fakeLogger>;

function createApp(logger: FakeLogger): express.Express {
  const app = express();
  app.use(createHttpRequestLoggingMiddleware(logger));
  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });
  app.get('/api/v1/vacancies', (req, response) => {
    response.json({
      items: [{ id: '1' }, { id: '2' }],
      total: 2,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
  });
  app.post('/api/v1/search', (_request, response) => {
    response.json({ items: [{ id: '1' }, { id: '2' }], page: 1, hasNextPage: true });
  });
  app.post('/api/v1/searches/:id/runs', (_request, response) => {
    response.json({
      id: 'run-1',
      searchId: 'search-1',
      trigger: 'manual',
      status: 'running',
    });
  });
  app.get('/api/v1/logs', (_request, response) => {
    response.json({ mode: 'basic', maxEntries: 500, entries: [{}, {}] });
  });
  app.get('/api/v1/vacancies/stats', (_request, response) => {
    response.json({ generatedAt: '2026-01-01T00:00:00.000Z', windows: [{}, {}, {}] });
  });
  app.get('/api/v1/hh-connector/diagnostics', (_request, response) => {
    response.json({
      startedAt: '2026-01-01T00:00:00.000Z',
      summary: [{}],
      history: [{}, {}],
    });
  });
  app.get('/api/v1/context', (_request, response) => {
    response.json({ requestId: currentLogContext().requestId });
  });
  app.get('/api/v1/unauthorized', (_request, response) => {
    response.status(401).json({ errorCode: 'UNAUTHORIZED' });
  });
  app.get('/api/v1/bad-gateway', (_request, response) => {
    response.status(502).json({ errorCode: 'HH_CONNECTOR_TIMEOUT' });
  });
  app.get('/docs', (_request, response) => {
    response.send('docs');
  });
  return app;
}

function paramsOf(call: unknown[] | undefined): Record<string, unknown> {
  return (call?.[1] ?? {}) as Record<string, unknown>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('HTTP request logging middleware', () => {
  it('logs a successful GET at debug with a safe paged summary and no query string', async () => {
    const logger = fakeLogger();
    const app = createApp(logger);

    const response = await request(app)
      .get('/api/v1/vacancies')
      .query({ page: 2, limit: 20 });

    expect(response.body).toMatchObject({ items: [{ id: '1' }, { id: '2' }], page: 2 });
    expect(logger.debug).toHaveBeenCalledTimes(1);
    const params = paramsOf(logger.debug.mock.calls[0]);
    expect(params).toMatchObject({
      event: 'http.request.completed',
      method: 'GET',
      path: '/api/v1/vacancies',
      statusCode: 200,
      itemsCount: 2,
      total: 2,
      page: 2,
      limit: 20,
    });
    expect(params.requestId).toEqual(expect.stringMatching(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    ));
    expect(params.durationMs).toEqual(expect.any(Number));
    expect(JSON.stringify(logger.debug.mock.calls)).not.toContain('?page=');
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs successful interactive search at log level and keeps request body values out', async () => {
    const logger = fakeLogger();
    const app = createApp(logger);

    const response = await request(app)
      .post('/api/v1/search')
      .send({ filters: { text: 'confidential search text' } });

    expect(response.body).toMatchObject({ page: 1, hasNextPage: true });
    expect(logger.log).toHaveBeenCalledTimes(1);
    expect(paramsOf(logger.log.mock.calls[0])).toMatchObject({
      event: 'http.request.completed',
      method: 'POST',
      path: '/api/v1/search',
      statusCode: 200,
      itemsCount: 2,
      page: 1,
      hasNextPage: true,
    });
    expect(JSON.stringify([logger.log.mock.calls, logger.warn.mock.calls, logger.error.mock.calls]))
      .not.toContain('confidential search text');
  });

  it('logs the requestId inside the request context', async () => {
    const logger = fakeLogger();
    const app = createApp(logger);

    const response = await request(app).get('/api/v1/context');

    expect(paramsOf(logger.debug.mock.calls[0]).requestId).toBe(response.body.requestId);
  });

  it('logs 4xx at warn and 5xx at error with their error codes', async () => {
    const logger = fakeLogger();
    const app = createApp(logger);

    await request(app)
      .get('/api/v1/unauthorized')
      .set('Authorization', 'Bearer secret-token')
      .set('Cookie', 'session=secret-cookie')
      .expect(401);
    await request(app).get('/api/v1/bad-gateway').expect(502);

    expect(paramsOf(logger.warn.mock.calls[0])).toMatchObject({
      statusCode: 401,
      errorCode: 'UNAUTHORIZED',
    });
    expect(paramsOf(logger.error.mock.calls[0])).toMatchObject({
      statusCode: 502,
      errorCode: 'HH_CONNECTOR_TIMEOUT',
    });
    expect(JSON.stringify([
      logger.debug.mock.calls,
      logger.log.mock.calls,
      logger.warn.mock.calls,
      logger.error.mock.calls,
    ])).not.toContain('secret-token');
    expect(JSON.stringify([
      logger.debug.mock.calls,
      logger.log.mock.calls,
      logger.warn.mock.calls,
      logger.error.mock.calls,
    ])).not.toContain('secret-cookie');
  });

  it('summarizes runs, logs, stats and diagnostics for successful requests', async () => {
    const logger = fakeLogger();
    const app = createApp(logger);

    await request(app).post('/api/v1/searches/search-1/runs').expect(200);
    await request(app).get('/api/v1/logs').expect(200);
    await request(app).get('/api/v1/vacancies/stats').expect(200);
    await request(app).get('/api/v1/hh-connector/diagnostics').expect(200);

    expect(paramsOf(logger.log.mock.calls[0])).toMatchObject({
      runId: 'run-1',
      searchId: 'search-1',
      runStatus: 'running',
    });
    expect(paramsOf(logger.debug.mock.calls[0])).toMatchObject({
      mode: 'basic',
      entriesCount: 2,
    });
    expect(paramsOf(logger.debug.mock.calls[1])).toMatchObject({ windowsCount: 3 });
    expect(paramsOf(logger.debug.mock.calls[2])).toMatchObject({
      summaryCount: 1,
      historyCount: 2,
    });
  });

  it('logs health but excludes non-API paths such as Swagger', async () => {
    const logger = fakeLogger();
    const app = createApp(logger);

    await request(app).get('/health').expect(200);
    await request(app).get('/docs').expect(200);

    expect(logger.debug).toHaveBeenCalledTimes(1);
    expect(paramsOf(logger.debug.mock.calls[0])).toMatchObject({
      path: '/health',
      statusCode: 200,
    });
  });
});

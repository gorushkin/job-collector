import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { getRun, listSearches, startRun, type Run } from './api';
import { server } from '../test/setup';

const run: Run = {
  id: 'd4a6a6cb-3e9d-4c41-b7f9-6f5c9f74a1d0',
  searchId: 'bd96d718-15f4-4ed1-9cfd-3923d379f149',
  trigger: 'manual',
  status: 'running',
  startedAt: '2026-12-15T10:00:00.000Z',
  finishedAt: null,
  pagesFetched: 0,
  fetchedCount: 0,
  insertedCount: 0,
  updatedCount: 0,
  unchangedCount: 0,
  error: null,
};

describe('searches HTTP client', () => {
  it('loads the list through the relative API path', async () => {
    server.use(http.get('/api/v1/searches', () => HttpResponse.json([])));

    await expect(listSearches()).resolves.toEqual([]);
  });

  it('preserves API status and validation details', async () => {
    server.use(http.get('/api/v1/searches', () =>
      HttpResponse.json({ message: 'Unavailable' }, { status: 503 })));

    await expect(listSearches()).rejects.toMatchObject({
      status: 503,
      message: 'Unavailable',
    });
  });

  it('starts a run through the nested runs path', async () => {
    server.use(http.post('/api/v1/searches/:id/runs', ({ params }) => {
      expect(params.id).toBe(run.searchId);
      return HttpResponse.json(run, { status: 202 });
    }));

    await expect(startRun(run.searchId)).resolves.toEqual(run);
  });

  it('reads the state of a run', async () => {
    const finished = { ...run, status: 'success' as const, finishedAt: '2026-12-15T10:01:00.000Z' };
    server.use(http.get('/api/v1/searches/:id/runs/:runId', ({ params }) => {
      expect(params.id).toBe(run.searchId);
      expect(params.runId).toBe(run.id);
      return HttpResponse.json(finished);
    }));

    await expect(getRun(run.searchId, run.id)).resolves.toEqual(finished);
  });

  it('preserves the conflict error code', async () => {
    server.use(http.post('/api/v1/searches/:id/runs', () => HttpResponse.json({
      message: 'Search run already in progress',
      errorCode: 'SEARCH_RUN_IN_PROGRESS',
    }, { status: 409 })));

    await expect(startRun(run.searchId)).rejects.toMatchObject({
      status: 409,
      message: 'Search run already in progress',
      details: { errorCode: 'SEARCH_RUN_IN_PROGRESS' },
    });
  });
});

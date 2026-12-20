import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server, TEST_API_KEY } from '../test/setup';
import { getActivityLog, type ActivityLogResponse } from './api';

const response: ActivityLogResponse = {
  mode: 'basic',
  maxEntries: 500,
  entries: [
    {
      id: 2,
      occurredAt: '2026-12-20T10:00:00.000Z',
      type: 'run.finished',
      searchId: 'bd96d718-15f4-4ed1-9cfd-3923d379f149',
      searchName: 'Frontend',
      trigger: 'manual',
      status: 'success',
      fetchedCount: 10,
      insertedCount: 3,
      updatedCount: 2,
      unchangedCount: 5,
      error: null,
    },
    {
      id: 1,
      occurredAt: '2026-12-20T09:00:00.000Z',
      type: 'search.created',
      searchId: 'bd96d718-15f4-4ed1-9cfd-3923d379f149',
      searchName: 'Frontend',
    },
  ],
};

describe('activity log HTTP client', () => {
  it('requests the log with the admin API key and returns the snapshot', async () => {
    server.use(http.get('/api/v1/logs', ({ request }) => {
      expect(new URL(request.url).pathname).toBe('/api/v1/logs');
      expect(request.headers.get('authorization')).toBe(`Bearer ${TEST_API_KEY}`);
      return HttpResponse.json(response);
    }));

    await expect(getActivityLog()).resolves.toEqual(response);
  });

  it('preserves the API status and error details', async () => {
    server.use(http.get('/api/v1/logs', () => HttpResponse.json({
      message: 'Internal server error',
    }, { status: 503 })));

    await expect(getActivityLog()).rejects.toMatchObject({
      status: 503,
      message: 'Internal server error',
    });
  });
});

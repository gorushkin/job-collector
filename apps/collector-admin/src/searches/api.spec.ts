import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { listSearches } from './api';
import { server } from '../test/setup';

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
});

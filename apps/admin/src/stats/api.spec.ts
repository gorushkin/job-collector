import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { getVacancyStats, type VacancyStats } from './api';

const stats: VacancyStats = {
  generatedAt: '2026-12-21T10:29:00.000Z',
  windows: [
    {
      window: '1h',
      added: { total: 12, remote: 5, nonRemote: 7 },
      updated: { total: 3, remote: 1, nonRemote: 2 },
    },
    {
      window: '6h',
      added: { total: 40, remote: 15, nonRemote: 25 },
      updated: { total: 15, remote: 6, nonRemote: 9 },
    },
    {
      window: '24h',
      added: { total: 120, remote: 50, nonRemote: 70 },
      updated: { total: 60, remote: 20, nonRemote: 40 },
    },
  ],
};

describe('vacancy stats HTTP client', () => {
  it('requests the stats endpoint without query parameters and returns the response', async () => {
    server.use(http.get('/api/v1/vacancies/stats', ({ request }) => {
      expect(new URL(request.url).search).toBe('');
      return HttpResponse.json(stats);
    }));

    await expect(getVacancyStats()).resolves.toEqual(stats);
  });

  it('preserves the API status and error details', async () => {
    server.use(http.get('/api/v1/vacancies/stats', () => HttpResponse.json({
      message: 'Unauthorized',
      errorCode: 'UNAUTHORIZED',
    }, { status: 401 })));

    await expect(getVacancyStats()).rejects.toMatchObject({
      status: 401,
      message: 'Unauthorized',
      details: { errorCode: 'UNAUTHORIZED' },
    });
  });
});

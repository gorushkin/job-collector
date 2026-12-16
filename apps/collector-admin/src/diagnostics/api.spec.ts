import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server, TEST_API_KEY } from '../test/setup';
import { getHhConnectorDiagnostics, type DiagnosticSnapshot } from './api';

const snapshot: DiagnosticSnapshot = {
  startedAt: '2026-12-16T07:00:00.000Z',
  summary: [
    {
      severity: 'error',
      code: 'HH_FIELD_MISSING',
      field: 'title',
      sourcePath: 'vacancySearchResult.vacancies[0].name',
      occurrences: 3,
      firstSeenAt: '2026-12-16T07:00:01.000Z',
      lastSeenAt: '2026-12-16T07:05:01.000Z',
      lastExampleUrl: 'https://hh.ru/search/vacancy?page=0',
    },
  ],
  history: [
    {
      issue: {
        severity: 'error',
        code: 'HH_FIELD_MISSING',
        field: 'title',
        sourcePath: 'vacancySearchResult.vacancies[0].name',
        pageUrl: 'https://hh.ru/search/vacancy?page=0',
        page: 0,
        vacancyId: '140461136',
      },
      requestedUrl: 'https://hh.ru/search/vacancy?text=TypeScript',
      search: { text: 'TypeScript', page: 0, filters: { area: '1' } },
      observedAt: '2026-12-16T07:00:01.000Z',
      occurrences: 2,
    },
  ],
};

describe('HH Connector diagnostics HTTP client', () => {
  it('requests diagnostics with the admin API key and returns the snapshot', async () => {
    server.use(http.get('/api/v1/hh-connector/diagnostics', ({ request }) => {
      expect(new URL(request.url).pathname).toBe('/api/v1/hh-connector/diagnostics');
      expect(request.headers.get('authorization')).toBe(`Bearer ${TEST_API_KEY}`);
      return HttpResponse.json(snapshot);
    }));

    await expect(getHhConnectorDiagnostics()).resolves.toEqual(snapshot);
  });

  it('preserves the API status and error details', async () => {
    server.use(http.get('/api/v1/hh-connector/diagnostics', () => HttpResponse.json({
      message: 'HH Connector diagnostics request failed',
      errorCode: 'HH_CONNECTOR_TIMEOUT',
      statusCode: 502,
    }, { status: 502 })));

    await expect(getHhConnectorDiagnostics()).rejects.toMatchObject({
      status: 502,
      message: 'HH Connector diagnostics request failed',
      details: { errorCode: 'HH_CONNECTOR_TIMEOUT' },
    });
  });
});

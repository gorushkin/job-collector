import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import type { SearchFilters } from '../searches/api';
import type { Vacancy } from '../vacancies/api';
import { searchVacancies, type SearchPageResult } from './api';

const vacancy: Vacancy = {
  id: '11111111-1111-4111-8111-111111111111',
  source: 'hh',
  externalId: 'external-1',
  title: 'Frontend developer',
  externalUrl: 'https://hh.ru/vacancy/1',
  employerName: 'Acme',
  salaryText: '100 000 ₽',
  location: 'Москва',
  workFormats: ['REMOTE', 'HYBRID'],
  publishedAt: '2026-12-14T10:00:00.000Z',
  sourceCreatedAt: '2026-12-01T10:00:00.000Z',
  lastChangedAt: '2026-12-15T10:00:00.000Z',
  responsesCount: 14,
  totalResponsesCount: 302,
  firstSeenAt: '2026-12-15T10:00:00.000Z',
  lastSeenAt: '2026-12-15T11:00:00.000Z',
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
  status: 'old',
  novelty: 'M',
};

const result: SearchPageResult = {
  items: [vacancy],
  page: 2,
  hasNextPage: true,
};

const filters: SearchFilters = {
  text: 'TypeScript',
  search_field: ['name'],
  experience: [],
  work_format: [],
};

describe('interactive search HTTP client', () => {
  it('posts filters and page and returns the result', async () => {
    let body: unknown;
    server.use(http.post('/api/v1/search', async ({ request }) => {
      expect(request.method).toBe('POST');
      body = await request.json();
      return HttpResponse.json(result);
    }));

    await expect(searchVacancies({ filters, page: 2 })).resolves.toEqual(result);
    expect(body).toEqual({ filters, page: 2 });
  });

  it('preserves the validation error details', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.json({
      message: 'Invalid search query',
      errorCode: 'INVALID_SEARCH_QUERY',
      issues: [{ path: 'filters.text', message: 'Too small' }],
    }, { status: 400 })));

    await expect(searchVacancies({ filters, page: 1 })).rejects.toMatchObject({
      status: 400,
      message: 'Invalid search query',
      details: { errorCode: 'INVALID_SEARCH_QUERY' },
    });
  });

  it('preserves connector gateway error details', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.json({
      message: 'HH Connector search request failed',
      errorCode: 'HH_CONNECTOR_TIMEOUT',
      statusCode: 502,
      error: 'Bad Gateway',
    }, { status: 502 })));

    await expect(searchVacancies({ filters, page: 1 })).rejects.toMatchObject({
      status: 502,
      details: { errorCode: 'HH_CONNECTOR_TIMEOUT' },
    });
  });
});

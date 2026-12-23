import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { getVacancy, listVacancies, VACANCIES_PAGE_SIZE, type VacancyPage } from './api';

const page: VacancyPage = {
  items: [
    {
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
    },
  ],
  total: 21,
  page: 2,
  limit: 10,
};

describe('vacancy catalog HTTP client', () => {
  it('requests the selected page with limit and returns the page', async () => {
    expect(VACANCIES_PAGE_SIZE).toBe(20);
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const url = new URL(request.url);
      expect(url.searchParams.get('page')).toBe('2');
      expect(url.searchParams.get('limit')).toBe('10');
      expect(url.searchParams.get('sort')).toBe('lastChangedAt');
      return HttpResponse.json(page);
    }));

    await expect(listVacancies({ page: 2, limit: 10, sort: 'lastChangedAt' }))
      .resolves.toEqual(page);
  });

  it('preserves the API status and validation details', async () => {
    server.use(http.get('/api/v1/vacancies', () => HttpResponse.json({
      message: 'Invalid catalog query',
      errorCode: 'INVALID_CATALOG_QUERY',
      issues: [{ path: 'page', message: 'Too small' }],
    }, { status: 400 })));

    await expect(listVacancies({ page: 0, limit: 20, sort: 'publishedAt' })).rejects.toMatchObject({
      status: 400,
      message: 'Invalid catalog query',
      details: { errorCode: 'INVALID_CATALOG_QUERY' },
    });
  });

  it('requests one vacancy by id and returns it', async () => {
    const vacancy = page.items[0];
    server.use(http.get('/api/v1/vacancies/:id', ({ params }) => {
      expect(params.id).toBe(vacancy.id);
      return HttpResponse.json(vacancy);
    }));

    await expect(getVacancy(vacancy.id)).resolves.toEqual(vacancy);
  });

  it('preserves detail errors', async () => {
    server.use(http.get('/api/v1/vacancies/:id', () => HttpResponse.json({
      errorCode: 'VACANCY_NOT_FOUND',
      message: 'Vacancy not found',
    }, { status: 404 })));

    await expect(getVacancy('00000000-0000-4000-8000-000000000001')).rejects
      .toMatchObject({
        status: 404,
        message: 'Vacancy not found',
        details: { errorCode: 'VACANCY_NOT_FOUND' },
      });
  });
});

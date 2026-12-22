import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import type { Vacancy } from './api';

const title = 'Frontend developer';

function localIso(
  year: number,
  monthIndex: number,
  day: number,
  hours = 0,
  minutes = 0,
): string {
  return new Date(year, monthIndex, day, hours, minutes).toISOString();
}

const vacancy: Vacancy = {
  id: '11111111-1111-4111-8111-111111111111',
  source: 'hh',
  externalId: 'external-detail-1',
  title,
  externalUrl: 'https://hh.ru/vacancy/1',
  employerName: 'Acme',
  salaryText: '100 000 ₽',
  location: 'Москва',
  workFormats: ['HYBRID', 'ON_SITE', 'REMOTE', 'NEW_FORMAT'],
  publishedAt: localIso(2026, 11, 14, 10, 0),
  sourceCreatedAt: localIso(2026, 11, 1, 10, 0),
  lastChangedAt: localIso(2026, 11, 13, 9, 30),
  responsesCount: 14,
  totalResponsesCount: 302,
  firstSeenAt: localIso(2024, 0, 2, 3, 4),
  lastSeenAt: localIso(2024, 0, 3, 4, 5),
  createdAt: localIso(2024, 0, 4, 5, 6),
  updatedAt: localIso(2024, 0, 5, 6, 7),
  status: 'u1h',
  novelty: 'H',
};

function detailResponse(overrides: Partial<Vacancy> = {}) {
  return { ...vacancy, ...overrides };
}

describe('vacancy detail page', () => {
  it('opens by direct link, shows user fields and a separate original link', async () => {
    server.use(http.get('/api/v1/vacancies/:id', async () => {
      await delay(50);
      return HttpResponse.json(vacancy);
    }));

    renderApp([`/vacancies/${vacancy.id}`]);

    expect(await screen.findByRole('status')).toHaveTextContent('Загрузка вакансии');
    const heading = await screen.findByRole('heading', { name: title });
    expect(heading.tagName).toBe('H1');
    expect(heading.closest('a')).toBeNull();

    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('100 000 ₽')).toBeInTheDocument();
    expect(screen.getByText('Москва')).toBeInTheDocument();
    expect(screen.getByText('REMOTE')).toBeInTheDocument();
    expect(screen.getByText('14/12/26 10:00')).toBeInTheDocument();
    expect(screen.getByText('01/12/26 10:00')).toBeInTheDocument();
    expect(screen.getByText('13/12/26 09:30')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('302')).toBeInTheDocument();

    const original = screen.getByRole('link', { name: 'Открыть на hh.ru' });
    expect(original).toHaveAttribute('href', vacancy.externalUrl);
    expect(original).toHaveAttribute('target', '_blank');
    expect(original).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'К каталогу' }))
      .toHaveAttribute('href', '/vacancies?page=1');
  });

  it('does not show service fields, sourceData, status or novelty', async () => {
    server.use(http.get('/api/v1/vacancies/:id', () => HttpResponse.json({
      ...vacancy,
      sourceData: { secret: 'source-data-secret' },
      changeKind: 'discovered',
    })));

    renderApp([`/vacancies/${vacancy.id}`]);
    await screen.findByRole('heading', { name: title });

    expect(screen.queryByText('hh')).not.toBeInTheDocument();
    expect(screen.queryByText('external-detail-1')).not.toBeInTheDocument();
    expect(screen.queryByText('source-data-secret')).not.toBeInTheDocument();
    expect(screen.queryByText('discovered')).not.toBeInTheDocument();
    expect(screen.queryByText('u1h')).not.toBeInTheDocument();
    expect(screen.queryByText('H')).not.toBeInTheDocument();
    expect(screen.queryByText('02/01/24 03:04')).not.toBeInTheDocument();
    expect(screen.queryByText('03/01/24 04:05')).not.toBeInTheDocument();
    expect(screen.queryByText('04/01/24 05:06')).not.toBeInTheDocument();
    expect(screen.queryByText('05/01/24 06:07')).not.toBeInTheDocument();
  });

  it('uses the fallback title and placeholders for missing values', async () => {
    server.use(http.get('/api/v1/vacancies/:id', () => HttpResponse.json(detailResponse({
      title: null,
      employerName: null,
      salaryText: null,
      location: null,
      workFormats: null,
      publishedAt: null,
      sourceCreatedAt: null,
      lastChangedAt: null,
      responsesCount: null,
      totalResponsesCount: null,
    }))));

    renderApp([`/vacancies/${vacancy.id}`]);
    const heading = await screen.findByRole('heading', { name: 'Без названия' });

    expect(heading.closest('a')).toBeNull();
    expect(screen.getAllByText('—')).toHaveLength(9);
    expect(screen.getByRole('link', { name: 'Открыть на hh.ru' }))
      .toHaveAttribute('href', vacancy.externalUrl);
  });

  it.each([
    { status: 404, errorCode: 'VACANCY_NOT_FOUND' },
    { status: 400, errorCode: 'INVALID_VACANCY_ID' },
  ])('shows not found for API $status without retry', async ({ status, errorCode }) => {
    server.use(http.get('/api/v1/vacancies/:id', () => HttpResponse.json({
      errorCode,
      message: 'Not found',
    }, { status })));

    renderApp([`/vacancies/${vacancy.id}`]);

    expect(await screen.findByText('Вакансия не найдена')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: title })).not.toBeInTheDocument();
  });

  it('distinguishes a load error from not found and retries', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/vacancies/:id', () => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json({ message: 'Internal server error' }, { status: 503 })
        : HttpResponse.json(vacancy);
    }));

    renderApp([`/vacancies/${vacancy.id}`]);

    expect(await screen.findByText('Не удалось загрузить вакансию')).toBeInTheDocument();
    expect(screen.getByText('Ошибка API (503). Попробуйте ещё раз.')).toBeInTheDocument();
    expect(screen.queryByText('Вакансия не найдена')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: title })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('returns to the catalog through the back link', async () => {
    server.use(
      http.get('/api/v1/vacancies/:id', () => HttpResponse.json(vacancy)),
      http.get('/api/v1/vacancies', () => HttpResponse.json({
        items: [],
        total: 0,
        page: 1,
        limit: 20,
      })),
    );
    const { router } = renderApp([`/vacancies/${vacancy.id}`]);

    await screen.findByRole('heading', { name: title });
    await userEvent.click(screen.getByRole('link', { name: 'К каталогу' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/vacancies'));
    expect(await screen.findByText('Каталог вакансий пуст')).toBeInTheDocument();
  });
});

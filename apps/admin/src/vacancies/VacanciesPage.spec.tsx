import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { formatDateTime } from '@/lib/date';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import {
  VACANCIES_PAGE_SIZE,
  type Vacancy,
  type VacancyPage,
  type VacancyStatus,
} from './api';

const exampleTitle = 'Frontend developer';

const exampleVacancy: Vacancy = {
  id: '11111111-1111-4111-8111-111111111111',
  source: 'hh',
  externalId: 'external-1',
  title: exampleTitle,
  externalUrl: 'https://hh.ru/vacancy/1',
  employerName: 'Acme',
  salaryText: '100 000 ₽',
  location: 'Москва',
  publishedAt: '2026-12-14T10:00:00.000Z',
  sourceCreatedAt: '2026-12-01T10:00:00.000Z',
  lastChangedAt: '2026-12-13T09:30:00.000Z',
  responsesCount: 14,
  totalResponsesCount: 302,
  firstSeenAt: '2026-12-15T10:00:00.000Z',
  lastSeenAt: '2026-12-15T11:00:00.000Z',
  createdAt: '2026-12-15T10:30:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
  status: 'old',
};

function vacancy(overrides: Partial<Vacancy> = {}): Vacancy {
  return { ...exampleVacancy, ...overrides };
}

function pageResponse(overrides: Partial<VacancyPage> = {}): VacancyPage {
  return {
    items: [exampleVacancy],
    total: 1,
    page: 1,
    limit: VACANCIES_PAGE_SIZE,
    ...overrides,
  };
}

const statusCases: Array<{ status: VacancyStatus; label: string }> = [
  { status: 'c5min', label: 'Создана < 5 мин' },
  { status: 'c1h', label: 'Создана < 1 ч' },
  { status: 'c24h', label: 'Создана < 24 ч' },
  { status: 'u5min', label: 'Изменена < 5 мин' },
  { status: 'u1h', label: 'Изменена < 1 ч' },
  { status: 'u24h', label: 'Изменена < 24 ч' },
  { status: 'old', label: '—' },
  { status: 'unknown', label: '—' },
];

describe('vacancy catalog page', () => {
  it('shows loading and then the vacancy table with links and columns', async () => {
    server.use(http.get('/api/v1/vacancies', async () => {
      await delay(50);
      return HttpResponse.json(pageResponse());
    }));

    renderApp(['/vacancies']);
    expect(await screen.findByRole('status')).toHaveTextContent('Загрузка вакансий');

    const link = await screen.findByRole('link', { name: exampleTitle });
    expect(link).toHaveAttribute('href', exampleVacancy.externalUrl);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('columnheader', { name: 'Название' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Работодатель' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Зарплата' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Локация' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Отклики' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Всего откликов' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Опубликовано' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Создано' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Изменено' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Статус' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Название',
      'Работодатель',
      'Зарплата',
      'Локация',
      'Отклики',
      'Всего откликов',
      'Опубликовано',
      'Создано',
      'Изменено',
      'Статус',
    ]);
    expect(screen.queryByRole('columnheader', { name: 'Создана в Job Collector' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Впервые найдена' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Последний раз найдена' })).not.toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('100 000 ₽')).toBeInTheDocument();
    expect(screen.getByText('Москва')).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(exampleVacancy.publishedAt)!)).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(exampleVacancy.sourceCreatedAt)!)).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('302')).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(exampleVacancy.lastChangedAt)!)).toBeInTheDocument();
    expect(screen.queryByText(formatDateTime(exampleVacancy.createdAt)!)).not.toBeInTheDocument();
    expect(screen.queryByText(formatDateTime(exampleVacancy.firstSeenAt)!)).not.toBeInTheDocument();
    expect(screen.queryByText(formatDateTime(exampleVacancy.lastSeenAt)!)).not.toBeInTheDocument();
    expect(screen.getByText('Страница 1 из 1')).toBeInTheDocument();
  });

  it('shows absence markers for nullable vacancy fields', async () => {
    server.use(http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse({
      items: [vacancy({ employerName: null, salaryText: null, location: null })],
    }))));

    renderApp(['/vacancies']);
    await screen.findByRole('link', { name: exampleTitle });

    expect(screen.getAllByText('—')).toHaveLength(4);
  });

  it('shows absence markers for new nullable fields and a fallback for an empty title', async () => {
    server.use(http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse({
      items: [vacancy({
        title: null,
        employerName: null,
        salaryText: null,
        location: null,
        publishedAt: null,
        responsesCount: null,
        totalResponsesCount: null,
      })],
    }))));

    renderApp(['/vacancies']);
    const link = await screen.findByRole('link', { name: 'Без названия' });

    expect(link).toHaveAttribute('href', exampleVacancy.externalUrl);
    expect(screen.getAllByText('—')).toHaveLength(7);
  });

  it('shows absence markers for missing connector dates without falling back to Job Collector time', async () => {
    server.use(http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse({
      items: [vacancy({
        publishedAt: null,
        sourceCreatedAt: null,
        lastChangedAt: null,
        status: 'unknown',
      })],
    }))));

    renderApp(['/vacancies']);
    await screen.findByRole('link', { name: exampleTitle });

    expect(screen.getAllByText('—')).toHaveLength(4);
    expect(screen.queryByText(formatDateTime(exampleVacancy.createdAt)!)).not.toBeInTheDocument();
  });

  it('shows status labels from the API and does not recalculate them from dates', async () => {
    const items = statusCases.map(({ status }, index) => vacancy({
      id: `00000000-0000-4000-8000-00000000000${index}`,
      externalId: `external-${index}`,
      title: `Vacancy ${index}`,
      status,
    }));
    server.use(http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse({
      items,
      total: items.length,
    }))));

    renderApp(['/vacancies']);
    expect(await screen.findByRole('link', { name: 'Vacancy 0' })).toBeInTheDocument();

    for (const { label } of statusCases) {
      if (label !== '—') {
        expect(screen.getByText(label)).toBeInTheDocument();
      }
    }
    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('shows an empty catalog without pagination', async () => {
    server.use(http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse({
      items: [],
      total: 0,
    }))));

    renderApp(['/vacancies']);

    expect(await screen.findByText('Каталог вакансий пуст')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Назад' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Вперёд' })).not.toBeInTheDocument();
  });

  it('distinguishes an API failure from an empty catalog and can retry', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/vacancies', () => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json({}, { status: 503 })
        : HttpResponse.json(pageResponse());
    }));

    renderApp(['/vacancies']);
    expect(await screen.findByText('Не удалось загрузить вакансии')).toBeInTheDocument();
    expect(screen.queryByText('Каталог вакансий пуст')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('navigates forward and back, updates the URL, and disables page boundaries', async () => {
    const requestedPages: number[] = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const url = new URL(request.url);
      const requestedPage = Number(url.searchParams.get('page'));
      requestedPages.push(requestedPage);
      return HttpResponse.json({
        items: [vacancy({
          id: `11111111-1111-4111-8111-11111111111${requestedPage}`,
          title: requestedPage === 1 ? 'First page vacancy' : 'Second page vacancy',
        })],
        total: 40,
        page: requestedPage,
        limit: VACANCIES_PAGE_SIZE,
      });
    }));

    const { router } = renderApp(['/vacancies']);
    await screen.findByText('First page vacancy');

    expect(screen.getByRole('button', { name: 'Назад' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Вперёд' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Страница 1 из 2')).toBeInTheDocument();
    expect(screen.getByText('Всего вакансий: 40')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Вперёд' }));
    expect(await screen.findByText('Second page vacancy')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Назад' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Вперёд' })).toBeDisabled();
    expect(screen.getByText('Страница 2 из 2')).toBeInTheDocument();
    expect(router.state.location.href).toContain('page=2');

    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(await screen.findByText('First page vacancy')).toBeInTheDocument();
    expect(router.state.location.href).toContain('page=1');

    await userEvent.click(screen.getByRole('button', { name: '2' }));
    expect(await screen.findByText('Second page vacancy')).toBeInTheDocument();
    expect(requestedPages).toEqual([1, 2, 1, 2]);
  });

  it('opens the page from the URL and treats an invalid page as the first page', async () => {
    const requestedPages: Array<string | null> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const url = new URL(request.url);
      const requestedPage = url.searchParams.get('page');
      requestedPages.push(requestedPage);
      return HttpResponse.json(pageResponse({
        items: [vacancy({ title: `Page ${requestedPage}` })],
        total: 40,
        page: Number(requestedPage),
      }));
    }));

    const first = renderApp(['/vacancies?page=2']);
    expect(await screen.findByText('Page 2')).toBeInTheDocument();
    expect(screen.getByText('Страница 2 из 2')).toBeInTheDocument();
    expect(requestedPages).toEqual(['2']);
    first.unmount();

    renderApp(['/vacancies?page=abc']);
    expect(await screen.findByText('Page 1')).toBeInTheDocument();
    expect(requestedPages).toEqual(['2', '1']);
  });

  it('shows an empty page beyond the catalog with an action to the first page', async () => {
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page'));
      return HttpResponse.json(page === 5
        ? pageResponse({ items: [], total: 40, page: 5 })
        : pageResponse({ page }));
    }));

    const { router } = renderApp(['/vacancies?page=5']);
    expect(await screen.findByText('На этой странице вакансий нет')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'На первую страницу' }));
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(router.state.location.href).toContain('page=1');
  });

  it('shows a window of page numbers for a long catalog', async () => {
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page'));
      return HttpResponse.json(pageResponse({
        items: [vacancy({ title: `Page ${page}` })],
        total: 400,
        page,
      }));
    }));

    renderApp(['/vacancies?page=10']);
    await screen.findByText('Page 10');

    for (const expected of ['1', '9', '10', '11', '20']) {
      expect(screen.getByRole('button', { name: expected })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: '10' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: '5' })).not.toBeInTheDocument();
    expect(screen.getAllByText('…')).toHaveLength(2);
  });

  it('does not open a vacancy card or request details when a row is clicked', async () => {
    let detailRequests = 0;
    server.use(
      http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse())),
      http.get('/api/v1/vacancies/:id', () => {
        detailRequests += 1;
        return HttpResponse.json({});
      }),
    );

    const { router } = renderApp(['/vacancies']);
    await screen.findByRole('link', { name: exampleTitle });
    await userEvent.click(screen.getByText('Acme'));

    expect(router.state.location.pathname).toBe('/vacancies');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(detailRequests).toBe(0);
  });
});

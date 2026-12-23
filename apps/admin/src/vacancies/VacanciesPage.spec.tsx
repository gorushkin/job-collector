import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import { VACANCIES_POLL_INTERVAL_MS } from './VacanciesPage';
import {
  VACANCIES_PAGE_SIZE,
  type Vacancy,
  type VacancyPage,
  type VacancyStatus,
} from './api';
import { formatVacancyDate } from './date';
import { VACANCY_SORT_STORAGE_KEY } from './sort';

const exampleTitle = 'Frontend developer';
const now = new Date(2026, 11, 20, 12, 0);

function iso(
  year: number,
  monthIndex: number,
  day: number,
  hours = 0,
  minutes = 0,
): string {
  return new Date(year, monthIndex, day, hours, minutes).toISOString();
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(now);
});

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.removeItem(VACANCY_SORT_STORAGE_KEY);
});

const exampleVacancy: Vacancy = {
  id: '11111111-1111-4111-8111-111111111111',
  source: 'hh',
  externalId: 'external-1',
  title: exampleTitle,
  externalUrl: 'https://hh.ru/vacancy/1',
  employerName: 'Acme',
  salaryText: '100 000 ₽',
  location: 'Москва',
  workFormats: ['ON_SITE', 'REMOTE'],
  publishedAt: iso(2026, 11, 14, 10, 0),
  sourceCreatedAt: iso(2026, 11, 1, 10, 0),
  lastChangedAt: iso(2026, 11, 13, 9, 30),
  responsesCount: 14,
  totalResponsesCount: 302,
  firstSeenAt: iso(2026, 11, 15, 10, 0),
  lastSeenAt: iso(2026, 11, 15, 11, 0),
  createdAt: iso(2026, 11, 15, 10, 30),
  updatedAt: iso(2026, 11, 15, 10, 0),
  status: 'old',
  novelty: null,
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

async function advancePoll(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(VACANCIES_POLL_INTERVAL_MS);
  });
}

const statusCases: Array<{
  status: VacancyStatus;
  tone: string | null;
}> = [
  { status: 'c5min', tone: 'new-strong' },
  { status: 'c1h', tone: 'new-medium' },
  { status: 'c24h', tone: 'new-light' },
  { status: 'u5min', tone: 'updated-strong' },
  { status: 'u1h', tone: 'updated-medium' },
  { status: 'u24h', tone: 'updated-light' },
  { status: 'old', tone: null },
  { status: 'unknown', tone: null },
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
    expect(link).toHaveAttribute('href', `/vacancies/${exampleVacancy.id}`);
    expect(link).not.toHaveAttribute('target');
    const original = screen.getByRole('link', { name: 'Открыть на hh.ru' });
    expect(original).toHaveAttribute('href', exampleVacancy.externalUrl);
    expect(original).toHaveAttribute('target', '_blank');
    expect(original).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('columnheader', { name: 'Дата' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Новизна' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Прошло' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Название' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Работодатель' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Локация' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Формат' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Отклики' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Всего откликов' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Создано' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Изменено' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Статус' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Дата',
      'Новизна',
      'Прошло',
      'Название',
      'Работодатель',
      'Локация',
      'Формат',
      'Отклики',
      'Всего откликов',
      'Создано',
      'Изменено',
    ]);
    expect(screen.queryByRole('columnheader', { name: 'Зарплата' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Создана в Job Collector' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Впервые найдена' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Последний раз найдена' })).not.toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.queryByText('100 000 ₽')).not.toBeInTheDocument();
    expect(screen.getByText('Москва')).toBeInTheDocument();
    expect(screen.getByText('REMOTE')).toBeInTheDocument();
    expect(screen.getByText('14/12/26')).toBeInTheDocument();
    expect(screen.getByText('01/12/26')).toBeInTheDocument();
    expect(screen.getByText('13/12/26')).toBeInTheDocument();
    expect(screen.getByText('7 д')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('302')).toBeInTheDocument();
    expect(screen.queryByText(formatVacancyDate(exampleVacancy.createdAt, now)!))
      .not.toBeInTheDocument();
    expect(screen.queryByText(formatVacancyDate(exampleVacancy.firstSeenAt, now)!))
      .not.toBeInTheDocument();
    expect(screen.queryByText(formatVacancyDate(exampleVacancy.lastSeenAt, now)!))
      .not.toBeInTheDocument();
    expect(screen.getByText('Страница 1 из 1')).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Все остальные' })).toBeInTheDocument();
  });

  it('shows catalog sections by publication date without changing the request', async () => {
    const items = [
      vacancy({
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Last hour',
        publishedAt: iso(2026, 11, 20, 11, 30),
      }),
      vacancy({
        id: '22222222-2222-4222-8222-222222222222',
        externalId: 'external-2',
        title: 'Today',
        publishedAt: iso(2026, 11, 20, 9, 0),
      }),
      vacancy({
        id: '33333333-3333-4333-8333-333333333333',
        externalId: 'external-3',
        title: 'Other',
        publishedAt: iso(2026, 11, 19, 23, 0),
      }),
    ];
    const requestedPages: Array<string | null> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      requestedPages.push(new URL(request.url).searchParams.get('page'));
      return HttpResponse.json(pageResponse({ items, total: items.length }));
    }));

    renderApp(['/vacancies']);
    expect(await screen.findByRole('link', { name: 'Last hour' })).toBeInTheDocument();

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За последний час',
      'За сегодня',
      'Все остальные',
    ]);
    expect(requestedPages).toEqual(['1']);
    expect(screen.getByText('Страница 1 из 1')).toBeInTheDocument();
  });

  it('sorts by Add by default and shows the other sorts in order', async () => {
    const requestedSorts: Array<string | null> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      requestedSorts.push(new URL(request.url).searchParams.get('sort'));
      return HttpResponse.json(pageResponse());
    }));

    renderApp(['/vacancies']);
    await screen.findByRole('link', { name: exampleTitle });

    expect(requestedSorts).toEqual(['publishedAt']);
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button').map((button) => button.textContent)
      .filter((text) => text === 'Add' || text === 'Update' || text === 'Create'))
      .toEqual(['Update', 'Create']);
  });

  it('switches sort, stores it, hides the active button and resets to the first page', async () => {
    const requests: Array<{ page: string | null; sort: string | null }> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const url = new URL(request.url);
      const page = url.searchParams.get('page');
      const sort = url.searchParams.get('sort');
      requests.push({ page, sort });
      return HttpResponse.json(pageResponse({
        items: [vacancy({ title: `Page ${page} ${sort}` })],
        total: 40,
        page: Number(page),
      }));
    }));

    const { router } = renderApp(['/vacancies?page=2']);
    expect(await screen.findByRole('link', { name: 'Page 2 publishedAt' }))
      .toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('link', { name: 'Page 1 sourceCreatedAt' }))
      .toBeInTheDocument();
    expect(router.state.location.href).toContain('page=1');
    expect(router.state.location.href).not.toContain('sort');
    expect(window.localStorage.getItem(VACANCY_SORT_STORAGE_KEY)).toBe('sourceCreatedAt');
    expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update' })).toBeInTheDocument();
    expect(requests).toEqual([
      { page: '2', sort: 'publishedAt' },
      { page: '1', sort: 'sourceCreatedAt' },
    ]);
  });

  it('restores the saved sort and falls back to Add for an unknown value', async () => {
    const requestedSorts: Array<string | null> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      requestedSorts.push(new URL(request.url).searchParams.get('sort'));
      return HttpResponse.json(pageResponse());
    }));

    window.localStorage.setItem(VACANCY_SORT_STORAGE_KEY, 'lastChangedAt');
    const saved = renderApp(['/vacancies']);
    await screen.findByRole('link', { name: exampleTitle });
    expect(screen.getAllByRole('button').map((button) => button.textContent)
      .filter((text) => text === 'Add' || text === 'Update' || text === 'Create'))
      .toEqual(['Add', 'Create']);
    saved.unmount();

    window.localStorage.setItem(VACANCY_SORT_STORAGE_KEY, 'createdAt');
    renderApp(['/vacancies']);
    await screen.findByRole('link', { name: exampleTitle });
    expect(screen.getAllByRole('button').map((button) => button.textContent)
      .filter((text) => text === 'Add' || text === 'Update' || text === 'Create'))
      .toEqual(['Update', 'Create']);
    expect(requestedSorts).toEqual(['lastChangedAt', 'publishedAt']);
  });

  it('shows absence markers for nullable vacancy fields', async () => {
    server.use(http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse({
      items: [vacancy({ employerName: null, salaryText: null, location: null })],
    }))));

    renderApp(['/vacancies']);
    await screen.findByRole('link', { name: exampleTitle });

    expect(screen.getAllByText('—')).toHaveLength(2);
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

    expect(link).toHaveAttribute('href', `/vacancies/${exampleVacancy.id}`);
    expect(screen.getByRole('link', { name: 'Открыть на hh.ru' }))
      .toHaveAttribute('href', exampleVacancy.externalUrl);
    expect(screen.getAllByText('—')).toHaveLength(5);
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
    expect(screen.queryByText(formatVacancyDate(exampleVacancy.createdAt, now)!))
      .not.toBeInTheDocument();
  });

  it('uses status only for row tone and does not show a status column', async () => {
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

    expect(screen.queryByRole('columnheader', { name: 'Статус' })).not.toBeInTheDocument();
    expect(screen.queryByText('Новая')).not.toBeInTheDocument();
    expect(screen.queryByText('Обновлённая')).not.toBeInTheDocument();

    for (const [index, { tone }] of statusCases.entries()) {
      const row = screen.getByRole('link', { name: `Vacancy ${index}` }).closest('tr');
      expect(row).not.toBeNull();
      if (tone === null) {
        expect(row).not.toHaveAttribute('data-vacancy-tone');
      } else {
        expect(row).toHaveAttribute('data-vacancy-tone', tone);
      }
    }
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

  it('keeps the catalog open when the original vacancy link is activated', async () => {
    let detailRequests = 0;
    server.use(
      http.get('/api/v1/vacancies', () => HttpResponse.json(pageResponse())),
      http.get('/api/v1/vacancies/:id', () => {
        detailRequests += 1;
        return HttpResponse.json({});
      }),
    );

    const { router } = renderApp(['/vacancies']);
    const external = await screen.findByRole('link', { name: 'Открыть на hh.ru' });
    await userEvent.click(external);

    expect(external).toHaveAttribute('target', '_blank');
    expect(router.state.location.pathname).toBe('/vacancies');
    expect(detailRequests).toBe(0);
  });

  it('opens the vacancy card from its title and returns to the same catalog page', async () => {
    let detailRequests = 0;
    server.use(
      http.get('/api/v1/vacancies', ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page'));
        return HttpResponse.json(pageResponse({
          items: [vacancy({ title: exampleTitle })],
          total: 40,
          page,
        }));
      }),
      http.get('/api/v1/vacancies/:id', () => {
        detailRequests += 1;
        return HttpResponse.json(exampleVacancy);
      }),
    );

    const { router } = renderApp(['/vacancies?page=2']);
    await userEvent.click(await screen.findByRole('link', { name: exampleTitle }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/vacancies/${exampleVacancy.id}`);
    });
    expect(await screen.findByRole('heading', { name: exampleTitle })).toBeInTheDocument();
    expect(detailRequests).toBe(1);

    await act(async () => {
      router.history.back();
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/vacancies'));
    expect(router.state.location.href).toContain('page=2');
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
  });

  it('refreshes the first page every minute through Collector API', async () => {
    let attempts = 0;
    let searchRequests = 0;
    server.use(
      http.get('/api/v1/vacancies', () => {
        attempts += 1;
        return HttpResponse.json(pageResponse({
          items: [vacancy({
            title: attempts === 1 ? 'First snapshot' : 'Second snapshot',
          })],
        }));
      }),
      http.post('/api/v1/search', () => {
        searchRequests += 1;
        return HttpResponse.json({ items: [], page: 1, hasNextPage: false });
      }),
    );

    renderApp(['/vacancies']);
    expect(await screen.findByRole('link', { name: 'First snapshot' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:00' })).toBeInTheDocument();
    expect(attempts).toBe(1);

    await advancePoll();

    expect(await screen.findByRole('link', { name: 'Second snapshot' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:01' })).toBeInTheDocument();
    expect(attempts).toBe(2);
    expect(searchRequests).toBe(0);
  });

  it('uses the active sort for polling and manual refresh', async () => {
    const requestedSorts: Array<string | null> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const sort = new URL(request.url).searchParams.get('sort');
      requestedSorts.push(sort);
      return HttpResponse.json(pageResponse({
        items: [vacancy({ title: `Sort ${sort} ${requestedSorts.length}` })],
      }));
    }));
    window.localStorage.setItem(VACANCY_SORT_STORAGE_KEY, 'sourceCreatedAt');

    renderApp(['/vacancies']);
    expect(await screen.findByRole('link', { name: 'Sort sourceCreatedAt 1' }))
      .toBeInTheDocument();

    await advancePoll();
    expect(await screen.findByRole('link', { name: 'Sort sourceCreatedAt 2' }))
      .toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Обновлено: / }));
    expect(await screen.findByRole('link', { name: 'Sort sourceCreatedAt 3' }))
      .toBeInTheDocument();
    expect(requestedSorts).toEqual([
      'sourceCreatedAt',
      'sourceCreatedAt',
      'sourceCreatedAt',
    ]);
  });

  it('does not poll pages after the first and resumes polling on return', async () => {
    const requestedPages: Array<string | null> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const requestedPage = new URL(request.url).searchParams.get('page');
      requestedPages.push(requestedPage);
      return HttpResponse.json(pageResponse({
        items: [vacancy({ title: `Page ${requestedPage}` })],
        total: 40,
        page: Number(requestedPage),
      }));
    }));

    renderApp(['/vacancies?page=2']);
    expect(await screen.findByRole('link', { name: 'Page 2' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^(Обновлено|Ошибка|Загрузка)/ }),
    ).not.toBeInTheDocument();
    expect(requestedPages).toEqual(['2']);

    await advancePoll();
    expect(requestedPages).toEqual(['2']);

    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(await screen.findByRole('link', { name: 'Page 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Обновлено: / })).toBeEnabled();
    expect(requestedPages).toEqual(['2', '1']);

    await advancePoll();
    await waitFor(() => expect(requestedPages).toEqual(['2', '1', '1']));
  });

  it('polls the first page when page is absent or invalid in the URL', async () => {
    const requestedPages: Array<string | null> = [];
    server.use(http.get('/api/v1/vacancies', ({ request }) => {
      const requestedPage = new URL(request.url).searchParams.get('page');
      requestedPages.push(requestedPage);
      return HttpResponse.json(pageResponse({
        items: [vacancy({ title: `Page ${requestedPage}` })],
        total: 40,
        page: Number(requestedPage),
      }));
    }));

    const missing = renderApp(['/vacancies']);
    expect(await screen.findByRole('link', { name: 'Page 1' })).toBeInTheDocument();
    expect(requestedPages).toEqual(['1']);
    await advancePoll();
    await waitFor(() => expect(requestedPages).toEqual(['1', '1']));
    missing.unmount();

    const invalid = renderApp(['/vacancies?page=abc']);
    expect(await screen.findByRole('link', { name: 'Page 1' })).toBeInTheDocument();
    expect(requestedPages).toEqual(['1', '1', '1']);
    await advancePoll();
    await waitFor(() => expect(requestedPages).toEqual(['1', '1', '1', '1']));
    invalid.unmount();
  });

  it('shows loading and success states in the status button', async () => {
    server.use(http.get('/api/v1/vacancies', async () => {
      await delay(50);
      return HttpResponse.json(pageResponse());
    }));

    renderApp(['/vacancies']);
    const loadingButton = await screen.findByRole('button', { name: 'Загрузка…' });
    expect(loadingButton).toBeDisabled();

    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    const successButton = screen.getByRole('button', { name: 'Обновлено: 12:00' });
    expect(successButton).toBeEnabled();
    expect(successButton).toHaveTextContent('Обновлено: 12:00');
  });

  it('shows the initial error in the status button and recovers on manual click', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/vacancies', () => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json({}, { status: 503 })
        : HttpResponse.json(pageResponse());
    }));

    renderApp(['/vacancies']);
    expect(await screen.findByText('Не удалось загрузить вакансии')).toBeInTheDocument();
    const errorButton = screen.getByRole('button', { name: 'Ошибка' });
    expect(errorButton).toBeEnabled();

    await userEvent.click(errorButton);
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:00' })).toBeInTheDocument();
    expect(screen.queryByText('Не удалось загрузить вакансии')).not.toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('refreshes manually by the status button and disables it while fetching', async () => {
    let attempts = 0;
    const pending = { resolve: null as (() => void) | null };
    server.use(http.get('/api/v1/vacancies', async () => {
      attempts += 1;
      if (attempts === 2) {
        await new Promise<void>((resolve) => {
          pending.resolve = resolve;
        });
      }
      return HttpResponse.json(pageResponse({
        items: [vacancy({
          title: attempts === 1 ? 'Before refresh' : 'After refresh',
        })],
      }));
    }));

    renderApp(['/vacancies']);
    expect(await screen.findByRole('link', { name: 'Before refresh' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:00' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Обновлено: 12:00' }));
    await waitFor(() => expect(pending.resolve).not.toBeNull());
    expect(screen.getByRole('button', { name: 'Обновлено: 12:00' })).toBeDisabled();
    expect(attempts).toBe(2);

    pending.resolve?.();
    expect(await screen.findByRole('link', { name: 'After refresh' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:00' })).toBeEnabled();
    expect(attempts).toBe(2);
  });

  it('keeps the table and reports polling errors until recovery', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/vacancies', () => {
      attempts += 1;
      if (attempts === 2 || attempts === 4) {
        return HttpResponse.json({}, { status: 503 });
      }
      return HttpResponse.json(pageResponse({
        items: [vacancy({
          title: attempts === 1
            ? 'Loaded vacancy'
            : attempts === 3
              ? 'Recovered vacancy'
              : 'Manually recovered vacancy',
        })],
      }));
    }));

    renderApp(['/vacancies']);
    expect(await screen.findByRole('link', { name: 'Loaded vacancy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:00' })).toBeInTheDocument();

    await advancePoll();
    expect(await screen.findByRole('button', { name: 'Ошибка · обновлено 12:00' }))
      .toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Loaded vacancy' })).toBeInTheDocument();
    expect(screen.queryByText('Не удалось загрузить вакансии')).not.toBeInTheDocument();

    await advancePoll();
    expect(await screen.findByRole('link', { name: 'Recovered vacancy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:02' })).toBeInTheDocument();

    await advancePoll();
    expect(await screen.findByRole('button', { name: 'Ошибка · обновлено 12:02' }))
      .toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Recovered vacancy' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Ошибка · обновлено 12:02' }));
    expect(await screen.findByRole('link', { name: 'Manually recovered vacancy' }))
      .toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обновлено: 12:03' })).toBeInTheDocument();
    expect(attempts).toBe(5);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import type { SearchFilters } from '../searches/api';
import type { Vacancy } from '../vacancies/api';
import { formatVacancyDate } from '../vacancies/date';
import { VACANCY_SORT_STORAGE_KEY } from '../vacancies/sort';
import type { SearchPageResult } from './api';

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
  workFormats: ['HYBRID', 'ON_SITE'],
  publishedAt: iso(2026, 11, 14, 10, 0),
  sourceCreatedAt: iso(2026, 11, 1, 10, 0),
  lastChangedAt: iso(2026, 11, 15, 10, 0),
  responsesCount: 14,
  totalResponsesCount: 302,
  firstSeenAt: iso(2026, 11, 16, 10, 0),
  lastSeenAt: iso(2026, 11, 16, 11, 0),
  createdAt: iso(2026, 11, 16, 10, 30),
  updatedAt: iso(2026, 11, 16, 10, 0),
  status: 'old',
  novelty: 'W',
};

function vacancy(overrides: Partial<Vacancy> = {}): Vacancy {
  return { ...exampleVacancy, ...overrides };
}

function searchResult(overrides: Partial<SearchPageResult> = {}): SearchPageResult {
  return {
    items: [exampleVacancy],
    page: 1,
    hasNextPage: false,
    ...overrides,
  };
}

function titleLinksIn(root: HTMLElement): Array<string | null> {
  return within(root).getAllByRole('link')
    .filter((link) => link.getAttribute('aria-label') !== 'Открыть на hh.ru')
    .map((link) => link.textContent);
}

describe('interactive search page', () => {
  it('shows loading and results for URL parameters in connector order', async () => {
    let body: unknown;
    server.use(http.post('/api/v1/search', async ({ request }) => {
      body = await request.json();
      await delay(50);
      return HttpResponse.json(searchResult({
        items: [
          vacancy({ title: 'First result' }),
          vacancy({ id: '22222222-2222-4222-8222-222222222222', externalId: 'external-2', title: 'Second result' }),
        ],
        page: 2,
        hasNextPage: true,
      }));
    }));

    renderApp(['/search?text=React&area=26&search_field=name&search_field=description'
      + '&experience=between1And3&work_format=REMOTE&search_period=7'
      + '&order_by=publication_time&page=2']);

    expect(await screen.findByRole('status')).toHaveTextContent('Загрузка результатов');
    expect(await screen.findByRole('link', { name: 'First result' })).toBeInTheDocument();

    expect(body).toEqual({
      filters: {
        text: 'React',
        area: '26',
        search_field: ['name', 'description'],
        experience: ['between1And3'],
        work_format: ['REMOTE'],
        search_period: '7',
        order_by: 'publication_time',
      },
      page: 2,
    });
    expect(screen.getByRole('heading', { name: 'Поиск вакансий' })).toBeInTheDocument();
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
    expect(screen.getAllByText('HYBRID')).toHaveLength(2);
    expect(screen.getAllByText('W')).toHaveLength(2);
    const table = screen.getByRole('table');
    expect(titleLinksIn(table)).toEqual([
      'First result',
      'Second result',
    ]);
    expect(screen.getAllByText('Acme')).toHaveLength(2);
    expect(screen.queryByText('100 000 ₽')).not.toBeInTheDocument();
    expect(screen.getAllByText('14/12/26')).toHaveLength(2);
    expect(screen.getAllByText('5 д')).toHaveLength(2);
    expect(screen.queryByText(formatVacancyDate(exampleVacancy.createdAt, now)!))
      .not.toBeInTheDocument();
    expect(screen.getByText('Страница 2')).toBeInTheDocument();
    expect(screen.queryByText(/Всего вакансий/)).not.toBeInTheDocument();
  });

  it('uses status only for row tone and does not show a status column', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.json(searchResult({
      items: [vacancy({ status: 'c5min' })],
    }))));

    renderApp(['/search?text=React']);
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();

    expect(screen.queryByRole('columnheader', { name: 'Статус' })).not.toBeInTheDocument();
    expect(screen.queryByText('Новая')).not.toBeInTheDocument();
    const row = screen.getByRole('link', { name: exampleTitle }).closest('tr');
    expect(row).toHaveAttribute('data-vacancy-tone', 'new-strong');
    expect(screen.queryByText('Создана < 5 мин')).not.toBeInTheDocument();
  });

  it('shows a hint and skips the request when text is missing', async () => {
    let calls = 0;
    server.use(http.post('/api/v1/search', () => {
      calls += 1;
      return HttpResponse.json(searchResult());
    }));

    renderApp(['/search']);

    expect(await screen.findByText('Параметры поиска не заданы')).toBeInTheDocument();
    expect(calls).toBe(0);
  });

  it('does not show catalog sort controls or reorder results by a stored sort', async () => {
    window.localStorage.setItem(VACANCY_SORT_STORAGE_KEY, 'sourceCreatedAt');
    server.use(http.post('/api/v1/search', () => HttpResponse.json(searchResult({
      items: [
        vacancy({ title: 'First result' }),
        vacancy({
          id: '22222222-2222-4222-8222-222222222222',
          externalId: 'external-2',
          title: 'Second result',
        }),
      ],
    }))));

    renderApp(['/search?text=React']);
    expect(await screen.findByRole('link', { name: 'First result' })).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument();
    expect(titleLinksIn(screen.getByRole('table'))).toEqual(['First result', 'Second result']);
    expect(screen.queryByRole('rowheader')).not.toBeInTheDocument();
  });

  it('normalizes an invalid page and a single array value from the URL', async () => {
    let body: unknown;
    server.use(http.post('/api/v1/search', async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(searchResult());
    }));

    renderApp(['/search?text=React&page=abc&search_field=name']);

    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(body).toEqual({
      filters: {
        text: 'React',
        search_field: ['name'],
        experience: [],
        work_format: [],
      },
      page: 1,
    });
  });

  it('pages forward and back while keeping filters in the URL', async () => {
    const bodies: Array<{ filters: SearchFilters; page: number }> = [];
    server.use(http.post('/api/v1/search', async ({ request }) => {
      const body = await request.json() as { filters: SearchFilters; page: number };
      bodies.push(body);
      return HttpResponse.json(searchResult({
        items: [vacancy({ title: `Page ${body.page}` })],
        page: body.page,
        hasNextPage: body.page === 1,
      }));
    }));

    const { router } = renderApp(['/search?text=React&page=1']);
    expect(await screen.findByRole('link', { name: 'Page 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Назад' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Вперёд' })).toBeEnabled();
    expect(screen.getByText('Страница 1')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Вперёд' }));
    expect(await screen.findByRole('link', { name: 'Page 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Вперёд' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Назад' })).toBeEnabled();
    expect(router.state.location.href).toContain('page=2');
    expect(router.state.location.href).toContain('text=React');

    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(await screen.findByRole('link', { name: 'Page 1' })).toBeInTheDocument();
    expect(router.state.location.href).toContain('page=1');
    expect(bodies.map((body) => body.page)).toEqual([1, 2, 1]);
    expect(bodies[1].filters).toEqual(bodies[0].filters);
  });

  it('shows a warning and disables forward pagination when the continuation is unknown', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.json(searchResult({
      hasNextPage: null,
    }))));

    renderApp(['/search?text=React']);

    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(screen.getByText(
      'Продолжение выдачи неизвестно: показаны результаты только этой страницы.',
    )).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Вперёд' })).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an empty result on the first page without an error', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.json(searchResult({
      items: [],
      page: 1,
      hasNextPage: false,
    }))));

    renderApp(['/search?text=React']);

    expect(await screen.findByText('По этому запросу ничего не найдено'))
      .toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Назад' })).not.toBeInTheDocument();
  });

  it('shows an empty page beyond the result with an action to the first page', async () => {
    const pages: number[] = [];
    server.use(http.post('/api/v1/search', async ({ request }) => {
      const body = await request.json() as { page: number };
      pages.push(body.page);
      return HttpResponse.json(searchResult({
        items: body.page === 5 ? [] : [exampleVacancy],
        page: body.page,
        hasNextPage: body.page !== 5,
      }));
    }));

    const { router } = renderApp(['/search?text=React&page=5']);
    expect(await screen.findByText('На этой странице вакансий нет')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'На первую' }));
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(router.state.location.href).toContain('page=1');
    expect(pages).toEqual([5, 1]);
  });

  it('shows a gateway error and retries the same URL', async () => {
    let attempts = 0;
    server.use(http.post('/api/v1/search', () => {
      attempts += 1;
      if (attempts === 1) {
        return HttpResponse.json({
          message: 'HH Connector search request failed',
          errorCode: 'HH_CONNECTOR_TIMEOUT',
        }, { status: 502 });
      }
      return HttpResponse.json(searchResult());
    }));

    renderApp(['/search?text=React']);

    expect(await screen.findByText('Не удалось получить результаты поиска'))
      .toBeInTheDocument();
    expect(screen.getByText(
      'Не удалось получить результаты из HH Connector. Попробуйте ещё раз.',
    )).toBeInTheDocument();
    expect(screen.queryByText('По этому запросу ничего не найдено')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('shows a validation error for an API rejection', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.json({
      message: 'Invalid search query',
      errorCode: 'INVALID_SEARCH_QUERY',
      issues: [{ path: 'filters.area', message: 'Invalid ID' }],
    }, { status: 400 })));

    renderApp(['/search?text=React']);

    expect(await screen.findByText('Не удалось получить результаты поиска'))
      .toBeInTheDocument();
    expect(screen.getByText('Проверьте параметры поиска.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument();
  });

  it('shows a connection error', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.error()));

    renderApp(['/search?text=React']);

    expect(await screen.findByText('Не удалось получить результаты поиска'))
      .toBeInTheDocument();
    expect(screen.getByText(
      'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.',
    )).toBeInTheDocument();
  });

  it('shows absence markers, a title fallback and does not open details on row click', async () => {
    let detailRequests = 0;
    server.use(
      http.post('/api/v1/search', () => HttpResponse.json(searchResult({
        items: [vacancy({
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
          novelty: null,
        })],
      }))),
      http.get('/api/v1/vacancies/:id', () => {
        detailRequests += 1;
        return HttpResponse.json({});
      }),
    );

    const { router } = renderApp(['/search?text=React']);
    const link = await screen.findByRole('link', { name: 'Без названия' });

    expect(link).toHaveAttribute('href', `/vacancies/${exampleVacancy.id}`);
    expect(link).not.toHaveAttribute('target');
    expect(screen.getByRole('link', { name: 'Открыть на hh.ru' }))
      .toHaveAttribute('href', exampleVacancy.externalUrl);
    expect(screen.getAllByText('—')).toHaveLength(9);
    expect(screen.queryByText(formatVacancyDate(exampleVacancy.createdAt, now)!))
      .not.toBeInTheDocument();
    expect(screen.queryByText(formatVacancyDate(exampleVacancy.firstSeenAt, now)!))
      .not.toBeInTheDocument();

    await userEvent.click(screen.getAllByText('—')[0]);
    expect(router.state.location.pathname).toBe('/search');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(detailRequests).toBe(0);
  });

  it('opens the vacancy card from search results and preserves the page on return', async () => {
    let detailRequests = 0;
    server.use(
      http.post('/api/v1/search', () => HttpResponse.json(searchResult({
        items: [vacancy({ title: exampleTitle })],
        page: 2,
        hasNextPage: true,
      }))),
      http.get('/api/v1/vacancies/:id', () => {
        detailRequests += 1;
        return HttpResponse.json(exampleVacancy);
      }),
    );

    const { router } = renderApp(['/search?text=React&page=2']);
    const titleLink = await screen.findByRole('link', { name: exampleTitle });
    expect(detailRequests).toBe(0);

    await userEvent.click(titleLink);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/vacancies/${exampleVacancy.id}`);
    });
    expect(await screen.findByRole('heading', { name: exampleTitle })).toBeInTheDocument();
    expect(detailRequests).toBe(1);

    await act(async () => {
      router.history.back();
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/search'));
    expect(router.state.location.href).toContain('text=React');
    expect(router.state.location.href).toContain('page=2');
    expect(await screen.findByRole('link', { name: exampleTitle })).toBeInTheDocument();
    expect(screen.getByText('Страница 2')).toBeInTheDocument();
  });

  it('renders connector order without date sections on any width', async () => {
    server.use(http.post('/api/v1/search', () => HttpResponse.json(searchResult({
      items: [
        vacancy({ title: 'Old first', publishedAt: iso(2026, 11, 19, 23, 0) }),
        vacancy({
          id: '22222222-2222-4222-8222-222222222222',
          externalId: 'external-2',
          title: 'Last hour second',
          publishedAt: iso(2026, 11, 20, 11, 45),
        }),
        vacancy({
          id: '33333333-3333-4333-8333-333333333333',
          externalId: 'external-3',
          title: 'Today third',
          publishedAt: iso(2026, 11, 20, 9, 0),
        }),
      ],
    }))));

    renderApp(['/search?text=React']);
    expect(await screen.findByRole('link', { name: 'Old first' })).toBeInTheDocument();

    expect(screen.queryByRole('rowheader')).not.toBeInTheDocument();
    for (const label of ['За последний час', 'За сегодня', 'Все остальные']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    const table = screen.getByRole('table');
    expect(titleLinksIn(table)).toEqual([
      'Old first',
      'Last hour second',
      'Today third',
    ]);
    expect(table).toHaveClass('max-lg:block');
    expect(screen.getByRole('link', { name: 'Old first' }).closest('tr'))
      .toHaveClass('max-lg:flex', 'max-lg:flex-wrap');
  });
});

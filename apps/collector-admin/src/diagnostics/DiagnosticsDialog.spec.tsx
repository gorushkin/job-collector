import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { formatDateTime } from '@/lib/date';
import { server, TEST_API_KEY } from '../test/setup';
import { renderApp } from '../test/renderApp';
import type {
  DiagnosticHistoryEntry,
  DiagnosticSnapshot,
  DiagnosticSummaryEntry,
} from './api';

const summaryEntry: DiagnosticSummaryEntry = {
  severity: 'error',
  code: 'HH_FIELD_MISSING',
  field: 'title',
  sourcePath: 'vacancySearchResult.vacancies[0].name',
  occurrences: 3,
  firstSeenAt: '2026-12-16T07:00:01.000Z',
  lastSeenAt: '2026-12-16T07:05:01.000Z',
  lastExampleUrl: 'https://hh.ru/search/vacancy?page=0',
};

const historyEntry: DiagnosticHistoryEntry = {
  issue: {
    severity: 'error',
    code: 'HH_FIELD_MISSING',
    field: 'title',
    sourcePath: 'vacancySearchResult.vacancies[0].name',
    pageUrl: 'https://hh.ru/search/vacancy?page=0',
    page: 0,
    vacancyId: '140461136',
    cardIndex: 2,
  },
  requestedUrl: 'https://hh.ru/search/vacancy?text=TypeScript',
  search: {
    text: 'TypeScript',
    page: 0,
    filters: { area: '1', work_format: ['REMOTE', 'HYBRID'] },
  },
  observedAt: '2026-12-16T07:00:01.000Z',
  occurrences: 2,
};

const snapshot: DiagnosticSnapshot = {
  startedAt: '2026-12-16T07:00:00.000Z',
  summary: [summaryEntry],
  history: [historyEntry],
};

function mockCatalogPage() {
  server.use(
    http.get('/api/v1/searches', () => HttpResponse.json([])),
    http.get('/api/v1/vacancies', () => HttpResponse.json({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    })),
  );
}

async function openDiagnostics() {
  await userEvent.click(await screen.findByRole('button', { name: 'Диагностика' }));
  return screen.findByRole('dialog');
}

describe('HH Connector diagnostics dialog', () => {
  it('is available on searches and vacancies', async () => {
    mockCatalogPage();
    const { router } = renderApp(['/searches']);

    expect(await screen.findByRole('button', { name: 'Диагностика' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Вакансии' }));
    expect(await screen.findByText('Каталог вакансий пуст')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Диагностика' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/vacancies');
  });

  it('opens without changing the route, shows loading, then shows summary and history', async () => {
    mockCatalogPage();
    let authorization: string | null = null;
    server.use(http.get('/api/v1/hh-connector/diagnostics', async ({ request }) => {
      expect(new URL(request.url).pathname).toBe('/api/v1/hh-connector/diagnostics');
      authorization = request.headers.get('authorization');
      await delay(30);
      return HttpResponse.json(snapshot);
    }));

    const { router } = renderApp(['/searches']);
    const dialog = await openDiagnostics();

    expect(router.state.location.pathname).toBe('/searches');
    expect(screen.getByText('Загрузка диагностики…')).toBeInTheDocument();
    expect(await screen.findByText(
      `Наблюдение с ${formatDateTime(snapshot.startedAt)}`,
    )).toBeInTheDocument();
    expect(within(dialog).getByText(/накоплены процессом HH Connector/)).toBeInTheDocument();
    expect(within(dialog).getByText(/сбрасываются при перезапуске коннектора/)).toBeInTheDocument();
    expect(within(dialog).getAllByText('HH_FIELD_MISSING')).toHaveLength(2);
    expect(within(dialog).getAllByText('title')).toHaveLength(2);
    expect(within(dialog).getAllByText('vacancySearchResult.vacancies[0].name')).toHaveLength(2);
    expect(within(dialog).getByText('140461136')).toBeInTheDocument();
    expect(within(dialog).getByText('TypeScript · стр. 0 · area: 1; work_format: REMOTE, HYBRID'))
      .toBeInTheDocument();
    expect(within(dialog).getAllByRole('link', {
      name: 'https://hh.ru/search/vacancy?page=0',
    })).toHaveLength(2);
    expect(within(dialog).getByRole('link', {
      name: 'https://hh.ru/search/vacancy?text=TypeScript',
    })).toBeInTheDocument();
    expect(authorization).toBe(`Bearer ${TEST_API_KEY}`);
  });

  it('shows an empty result without error', async () => {
    mockCatalogPage();
    const emptySnapshot: DiagnosticSnapshot = {
      startedAt: '2026-12-16T07:00:00.000Z',
      summary: [],
      history: [],
    };
    server.use(http.get('/api/v1/hh-connector/diagnostics', () => HttpResponse.json(emptySnapshot)));

    renderApp(['/searches']);
    const dialog = await openDiagnostics();

    expect(await within(dialog).findByText('Проблем не обнаружено.')).toBeInTheDocument();
    expect(within(dialog).getByText(
      `Наблюдение с ${formatDateTime(emptySnapshot.startedAt)}`,
    )).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('distinguishes a load error from an empty result and retries', async () => {
    mockCatalogPage();
    let attempts = 0;
    server.use(http.get('/api/v1/hh-connector/diagnostics', () => {
      attempts += 1;
      if (attempts === 1) {
        return HttpResponse.json({
          message: 'HH Connector diagnostics request failed',
          errorCode: 'HH_CONNECTOR_TIMEOUT',
          statusCode: 502,
        }, { status: 502 });
      }
      return HttpResponse.json(snapshot);
    }));

    renderApp(['/searches']);
    await openDiagnostics();

    expect(await screen.findByText('Не удалось получить диагностику')).toBeInTheDocument();
    expect(screen.queryByText('Проблем не обнаружено.')).not.toBeInTheDocument();
    expect(screen.getByText(/HH_CONNECTOR_TIMEOUT/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText(
      `Наблюдение с ${formatDateTime(snapshot.startedAt)}`,
    )).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('refreshes diagnostics and shows an error instead of stale data', async () => {
    mockCatalogPage();
    let attempts = 0;
    server.use(http.get('/api/v1/hh-connector/diagnostics', () => {
      attempts += 1;
      if (attempts === 1) {
        return HttpResponse.json(snapshot);
      }
      return HttpResponse.json({
        message: 'HH Connector diagnostics request failed',
        errorCode: 'HH_CONNECTOR_UNAVAILABLE',
        statusCode: 502,
      }, { status: 502 });
    }));

    renderApp(['/searches']);
    await openDiagnostics();
    await screen.findByText(`Наблюдение с ${formatDateTime(snapshot.startedAt)}`);

    await userEvent.click(screen.getByRole('button', { name: 'Обновить' }));

    expect(await screen.findByText('Не удалось получить диагностику')).toBeInTheDocument();
    expect(screen.queryByText('HH_FIELD_MISSING')).not.toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('renders only http and https values as links', async () => {
    mockCatalogPage();
    const unsafeSnapshot: DiagnosticSnapshot = {
      startedAt: '2026-12-16T07:00:00.000Z',
      summary: [{
        ...summaryEntry,
        lastExampleUrl: 'javascript:alert(1)',
      }],
      history: [{
        ...historyEntry,
        issue: { ...historyEntry.issue, pageUrl: 'data:text/html,<b>bad</b>' },
        requestedUrl: 'https://hh.ru/search/vacancy?text=React',
      }],
    };
    server.use(http.get('/api/v1/hh-connector/diagnostics', () => HttpResponse.json(unsafeSnapshot)));

    renderApp(['/searches']);
    const dialog = await openDiagnostics();
    await waitFor(() => {
      expect(within(dialog).getByText('javascript:alert(1)')).toBeInTheDocument();
    });

    expect(within(dialog).queryByRole('link', { name: 'javascript:alert(1)' })).not.toBeInTheDocument();
    expect(within(dialog).getByText('data:text/html,<b>bad</b>')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', {
      name: 'https://hh.ru/search/vacancy?text=React',
    })).toBeInTheDocument();
  });
});

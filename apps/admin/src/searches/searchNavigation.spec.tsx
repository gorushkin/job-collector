import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import type { SearchFilters } from './api';

const exampleSearch = {
  id: 'bd96d718-15f4-4ed1-9cfd-3923d379f149',
  name: 'Frontend',
  description: 'React roles',
  intervalSeconds: 900,
  enabled: false,
  filters: {
    text: 'React',
    search_field: ['name'],
    experience: [],
    work_format: ['REMOTE'],
  } satisfies SearchFilters,
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
  lastRun: null,
};

const emptyResult = { items: [], page: 1, hasNextPage: false };

function searchHandlers() {
  let runCalls = 0;
  let searchCalls = 0;
  let body: unknown;
  server.use(
    http.get('/api/v1/searches', () => HttpResponse.json([exampleSearch])),
    http.post('/api/v1/searches/:id/runs', () => {
      runCalls += 1;
      return HttpResponse.json({
        message: 'Search run already in progress',
        errorCode: 'SEARCH_RUN_IN_PROGRESS',
      }, { status: 409 });
    }),
    http.post('/api/v1/search', async ({ request }) => {
      searchCalls += 1;
      body = await request.json();
      return HttpResponse.json(emptyResult);
    }),
  );
  return {
    get runCalls() { return runCalls; },
    get searchCalls() { return searchCalls; },
    get body() { return body; },
  };
}

describe('navigation from saved searches to the search page', () => {
  it('opens the search page from the search name without starting a run', async () => {
    const calls = searchHandlers();
    const { router } = renderApp(['/searches']);

    await userEvent.click(await screen.findByRole('link', { name: 'Frontend' }));

    expect(await screen.findByRole('heading', { name: 'Поиск вакансий' })).toBeInTheDocument();
    expect(await screen.findByText('По этому запросу ничего не найдено')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/search');
    expect(router.state.location.href).toContain('text=React');
    expect(router.state.location.href).toContain('search_field=name');
    expect(router.state.location.href).toContain('work_format=REMOTE');
    expect(router.state.location.href).toContain('page=1');
    expect(router.state.location.href).not.toContain('experience=');
    expect(calls.runCalls).toBe(0);
    expect(calls.searchCalls).toBe(1);
    expect(calls.body).toEqual({
      filters: {
        text: 'React',
        search_field: ['name'],
        experience: [],
        work_format: ['REMOTE'],
      },
      page: 1,
    });
  });

  it('opens the search page from the Перейти button without starting a run', async () => {
    const calls = searchHandlers();
    const { router } = renderApp(['/searches']);

    await screen.findByRole('link', { name: 'Frontend' });
    await userEvent.click(screen.getByRole('button', { name: 'Перейти' }));

    expect(await screen.findByRole('heading', { name: 'Поиск вакансий' })).toBeInTheDocument();
    expect(await screen.findByText('По этому запросу ничего не найдено')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/search');
    expect(router.state.location.href).toContain('page=1');
    expect(calls.runCalls).toBe(0);
    expect(calls.searchCalls).toBe(1);
  });

  it('keeps the Искать button as a manual run without opening the search page', async () => {
    const calls = searchHandlers();
    const { router } = renderApp(['/searches']);

    await screen.findByRole('link', { name: 'Frontend' });
    await userEvent.click(screen.getByRole('button', { name: 'Искать' }));

    expect(await screen.findByText('Запуск этого поиска уже выполняется.'))
      .toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/searches');
    expect(calls.runCalls).toBe(1);
    expect(calls.searchCalls).toBe(0);
  });
});

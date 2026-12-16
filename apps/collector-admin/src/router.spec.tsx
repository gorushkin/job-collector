import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from './test/setup';
import { renderApp } from './test/renderApp';

const emptyPage = { items: [], total: 0, page: 1, limit: 20 };

describe('admin navigation', () => {
  it('redirects the root path to the searches page', async () => {
    server.use(http.get('/api/v1/searches', () => HttpResponse.json([])));

    const { router } = renderApp(['/']);

    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/searches'));
    expect(screen.getByRole('heading', { name: 'Поиски' })).toBeInTheDocument();
  });

  it('switches between the searches and vacancies pages', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([])),
      http.get('/api/v1/vacancies', () => HttpResponse.json(emptyPage)),
    );

    const { router } = renderApp(['/searches']);
    await screen.findByText('Поисков пока нет');

    await userEvent.click(screen.getByRole('link', { name: 'Вакансии' }));
    expect(await screen.findByRole('heading', { name: 'Вакансии' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/vacancies');
    expect(await screen.findByText('Каталог вакансий пуст')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Поиски' }));
    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/searches');
    expect(screen.getByRole('button', { name: 'Новый поиск' })).toBeInTheDocument();
  });
});

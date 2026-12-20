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

  it('opens the activity log from navigation and returns to searches', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([])),
      http.get('/api/v1/vacancies', () => HttpResponse.json(emptyPage)),
      http.get('/api/v1/logs', () => HttpResponse.json({
        mode: 'basic',
        maxEntries: 500,
        entries: [],
      })),
    );

    const { router } = renderApp(['/searches']);
    await screen.findByText('Поисков пока нет');

    await userEvent.click(screen.getByRole('link', { name: 'Журнал' }));
    expect(await screen.findByRole('heading', { name: 'Журнал' })).toBeInTheDocument();
    expect(await screen.findByText('Журнал пуст')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/logs');

    await userEvent.click(screen.getByRole('link', { name: 'Поиски' }));
    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/searches');
  });

  it('keeps root-relative links and redirects', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([])),
      http.get('/api/v1/vacancies', () => HttpResponse.json(emptyPage)),
    );

    const { router } = renderApp(['/'], '/');

    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    await waitFor(() => expect(router.history.location.pathname).toBe('/searches'));
    expect(screen.getByRole('link', { name: 'Вакансии' }))
      .toHaveAttribute('href', '/vacancies?page=1');

    await userEvent.click(screen.getByRole('link', { name: 'Вакансии' }));
    expect(await screen.findByRole('heading', { name: 'Вакансии' })).toBeInTheDocument();
    expect(router.history.location.pathname).toBe('/vacancies');
  });

  it('uses the shared 1920px container for the header and both pages', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([])),
      http.get('/api/v1/vacancies', () => HttpResponse.json(emptyPage)),
    );

    const { container } = renderApp(['/searches']);
    await screen.findByText('Поисков пока нет');

    const headerContainer = container.querySelector('header > div')!;
    expect(headerContainer).toHaveClass('mx-auto', 'w-full', 'max-w-[1920px]');
    expect(headerContainer).not.toHaveClass('max-w-6xl');
    expect(screen.getByRole('main')).toHaveClass('mx-auto', 'w-full', 'max-w-[1920px]');
    expect(screen.getByRole('main')).not.toHaveClass('max-w-6xl');

    await userEvent.click(screen.getByRole('link', { name: 'Вакансии' }));
    expect(await screen.findByText('Каталог вакансий пуст')).toBeInTheDocument();
    expect(container.querySelector('header > div')).toBe(headerContainer);
    expect(screen.getByRole('main')).toHaveClass('mx-auto', 'w-full', 'max-w-[1920px]');
  });
});

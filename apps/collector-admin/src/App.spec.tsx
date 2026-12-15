import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { delay, http, HttpResponse } from 'msw';
import { App } from './App';
import { server } from './test/setup';
import type { Search } from './searches/api';

const exampleSearch: Search = {
  id: 'bd96d718-15f4-4ed1-9cfd-3923d379f149',
  name: 'Frontend',
  description: 'React roles',
  intervalSeconds: 900,
  enabled: false,
  filters: { text: 'React', search_field: ['name'], experience: [], work_format: ['REMOTE'] },
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
};

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><App /></QueryClientProvider>);
}

describe('search list', () => {
  it('shows loading and then the saved searches', async () => {
    server.use(http.get('/api/v1/searches', async () => {
      await delay(50);
      return HttpResponse.json([exampleSearch]);
    }));

    renderApp();
    expect(screen.getByRole('status')).toHaveTextContent('Загрузка поисков');
    expect(await screen.findByText('Frontend')).toBeInTheDocument();
    expect(screen.getByText('15 мин')).toBeInTheDocument();
    expect(screen.getByText('Выключен')).toBeInTheDocument();
  });

  it('shows an empty state with a create action', async () => {
    server.use(http.get('/api/v1/searches', () => HttpResponse.json([])));

    renderApp();
    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Создать поиск' })).toBeInTheDocument();
  });

  it('distinguishes an API failure from an empty list and can retry', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/searches', () => {
      attempts += 1;
      return attempts === 1 ? HttpResponse.json({}, { status: 503 }) : HttpResponse.json([]);
    }));

    renderApp();
    expect(await screen.findByText('Не удалось загрузить поиски')).toBeInTheDocument();
    expect(screen.queryByText('Поисков пока нет')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    expect(attempts).toBe(2);
  });
});

describe('search mutations', () => {
  it('refreshes the list after a successful creation', async () => {
    let items: Search[] = [];
    let submitted: Record<string, unknown> | null = null;
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json(items)),
      http.post('/api/v1/searches', async ({ request }) => {
        const body = await request.json() as { name: string; filters: Search['filters'] };
        submitted = body;
        items = [{ ...exampleSearch, name: body.name, filters: body.filters }];
        return HttpResponse.json(items[0], { status: 201 });
      }),
    );

    renderApp();
    await screen.findByText('Поисков пока нет');
    await userEvent.click(screen.getByRole('button', { name: 'Создать поиск' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Название поиска' }), 'Backend');
    await userEvent.type(screen.getByRole('textbox', { name: 'Текст поиска' }), 'Node.js');
    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Backend')).toBeInTheDocument();
    expect(screen.getByText('Поиск сохранён.')).toBeInTheDocument();
    expect(screen.getByText('Выключен')).toBeInTheDocument();
    expect(submitted).not.toHaveProperty('enabled');
  });

  it('keeps the form open and does not report success when creation fails', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([])),
      http.post('/api/v1/searches', () => HttpResponse.json({}, { status: 503 })),
    );

    renderApp();
    await screen.findByText('Поисков пока нет');
    await userEvent.click(screen.getByRole('button', { name: 'Создать поиск' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Название поиска' }), 'Backend');
    await userEvent.type(screen.getByRole('textbox', { name: 'Текст поиска' }), 'Node.js');
    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Ошибка API (503). Попробуйте ещё раз.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Название поиска' })).toHaveValue('Backend');
    expect(screen.queryByText('Поиск сохранён.')).not.toBeInTheDocument();
  });

  it('updates a search without changing enabled and can clear its description', async () => {
    let item = exampleSearch;
    let submitted: Record<string, unknown> | null = null;
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([item])),
      http.patch('/api/v1/searches/:id', async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        submitted = body;
        item = { ...item, ...body } as Search;
        return HttpResponse.json(item);
      }),
    );

    renderApp();
    await screen.findByText('Frontend');
    await userEvent.click(screen.getByRole('button', { name: 'Изменить' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Описание' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Название поиска' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Название поиска' }), 'React roles');
    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('React roles')).toBeInTheDocument();
    expect(submitted).toMatchObject({ description: null, name: 'React roles' });
    expect(submitted).not.toHaveProperty('enabled');
    expect(submitted).toHaveProperty('filters');
  });

  it('keeps edits after a validation error from the API', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([exampleSearch])),
      http.patch('/api/v1/searches/:id', () => HttpResponse.json({
        message: 'Invalid search configuration',
        issues: [{ path: 'filters.area', message: 'Invalid ID' }],
      }, { status: 400 })),
    );

    renderApp();
    await screen.findByText('Frontend');
    await userEvent.click(screen.getByRole('button', { name: 'Изменить' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Название поиска' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Название поиска' }), 'Updated');
    await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Проверьте поля: filters.area.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Название поиска' })).toHaveValue('Updated');
    expect(screen.queryByText('Поиск сохранён.')).not.toBeInTheDocument();
  });
});

describe('search state', () => {
  it('shows the state returned by the API after enabling a search', async () => {
    let item = exampleSearch;
    let body: Record<string, unknown> | null = null;
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([item])),
      http.patch('/api/v1/searches/:id', async ({ request }) => {
        body = await request.json() as Record<string, unknown>;
        item = { ...item, enabled: true };
        return HttpResponse.json(item);
      }),
    );

    renderApp();
    await screen.findByText('Frontend');
    await userEvent.click(screen.getByRole('switch', { name: 'Включить поиск Frontend' }));

    expect(await screen.findByRole('switch', { name: 'Выключить поиск Frontend' })).toBeChecked();
    expect(body).toEqual({ enabled: true });
  });

  it('keeps the previous state when enabling fails', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([exampleSearch])),
      http.patch('/api/v1/searches/:id', () => HttpResponse.json({}, { status: 503 })),
    );

    renderApp();
    await screen.findByText('Frontend');
    await userEvent.click(screen.getByRole('switch', { name: 'Включить поиск Frontend' }));

    expect(await screen.findByText('Ошибка API (503). Попробуйте ещё раз.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Включить поиск Frontend' })).not.toBeChecked();
    expect(screen.getByText('Выключен')).toBeInTheDocument();
  });
});

describe('search deletion', () => {
  it('does not send DELETE when confirmation is cancelled', async () => {
    let deleteCalls = 0;
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([exampleSearch])),
      http.delete('/api/v1/searches/:id', () => { deleteCalls += 1; return new HttpResponse(null, { status: 204 }); }),
    );

    renderApp();
    await screen.findByText('Frontend');
    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('Удалить поиск?')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Отмена' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('Frontend')).toBeInTheDocument();
    expect(deleteCalls).toBe(0);
  });

  it('refreshes the list after confirmed deletion', async () => {
    let items = [exampleSearch];
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json(items)),
      http.delete('/api/v1/searches/:id', () => { items = []; return new HttpResponse(null, { status: 204 }); }),
    );

    renderApp();
    await screen.findByText('Frontend');
    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));

    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    expect(screen.getByText('Поиск удалён.')).toBeInTheDocument();
  });

  it('keeps the confirmation open after a failed deletion', async () => {
    server.use(
      http.get('/api/v1/searches', () => HttpResponse.json([exampleSearch])),
      http.delete('/api/v1/searches/:id', () => HttpResponse.json({}, { status: 503 })),
    );

    renderApp();
    await screen.findByText('Frontend');
    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));

    expect(await within(screen.getByRole('alertdialog')).findByText('Ошибка API (503). Попробуйте ещё раз.')).toBeInTheDocument();
    expect(screen.getByText('Frontend')).toBeInTheDocument();
  });
});

export { exampleSearch, renderApp };

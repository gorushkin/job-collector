import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { formatDateTime } from '@/lib/date';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import type { ActivityLogEntry, ActivityLogResponse } from './api';

const searchId = 'bd96d718-15f4-4ed1-9cfd-3923d379f149';

const entries: ActivityLogEntry[] = [
  {
    id: 5,
    occurredAt: '2026-12-20T10:05:00.000Z',
    type: 'run.finished',
    searchId,
    searchName: 'Frontend',
    trigger: 'manual',
    status: 'partial',
    fetchedCount: 10,
    insertedCount: 3,
    updatedCount: 2,
    unchangedCount: 5,
    error: 'PAGE_LIMIT_REACHED',
  },
  {
    id: 4,
    occurredAt: '2026-12-20T10:04:00.000Z',
    type: 'search.mutation_rejected',
    searchId,
    searchName: null,
    operation: 'start_run',
    httpStatus: 409,
    errorCode: 'SEARCH_RUN_IN_PROGRESS',
  },
  {
    id: 3,
    occurredAt: '2026-12-20T10:03:00.000Z',
    type: 'search.updated',
    searchId,
    searchName: 'Frontend',
    changedFields: ['name', 'filters'],
  },
  {
    id: 2,
    occurredAt: '2026-12-20T10:02:00.000Z',
    type: 'search.status_changed',
    searchId,
    searchName: 'Frontend',
    enabledBefore: false,
    enabledAfter: true,
  },
  {
    id: 1,
    occurredAt: '2026-12-20T10:01:00.000Z',
    type: 'search.created',
    searchId,
    searchName: 'Frontend',
  },
];

const snapshot: ActivityLogResponse = {
  mode: 'full',
  maxEntries: 1000,
  entries,
};

const emptySnapshot: ActivityLogResponse = {
  mode: 'basic',
  maxEntries: 500,
  entries: [],
};

describe('activity log page', () => {
  it('loads entries directly by route and shows their event details', async () => {
    server.use(http.get('/api/v1/logs', async () => {
      await delay(30);
      return HttpResponse.json(snapshot);
    }));

    renderApp(['/logs']);

    expect(await screen.findByRole('status')).toHaveTextContent('Загрузка журнала');
    expect(await screen.findByText('Запуск завершён')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Журнал' })).toBeInTheDocument();
    expect(screen.getByText(/Режим: Полный/)).toBeInTheDocument();
    expect(screen.getByText(/Лимит: 1000 записей/)).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(entries[0].occurredAt)!)).toBeInTheDocument();
    expect(screen.getByText(/Триггер: Ручной · Статус: Частично/)).toBeInTheDocument();
    expect(screen.getByText(/Обработано: 10 · Добавлено: 3 · Обновлено: 2 · Без изменений: 5/))
      .toBeInTheDocument();
    expect(screen.getByText('Ошибка: PAGE_LIMIT_REACHED')).toBeInTheDocument();
    expect(screen.getByText('Изменение поиска отклонено')).toBeInTheDocument();
    expect(screen.getByText(searchId)).toBeInTheDocument();
    expect(screen.getByText(/Операция: Запуск · HTTP 409 · Код ошибки: SEARCH_RUN_IN_PROGRESS/))
      .toBeInTheDocument();
    expect(screen.getByText('Поиск изменён')).toBeInTheDocument();
    expect(screen.getByText('Изменены поля: Название, Фильтры')).toBeInTheDocument();
    expect(screen.getByText('Статус поиска изменён')).toBeInTheDocument();
    expect(screen.getByText('Статус: Выключен → Включён')).toBeInTheDocument();
    expect(screen.getByText('Поиск создан')).toBeInTheDocument();
    expect(screen.getAllByText('Frontend')).toHaveLength(4);

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(6);
    expect(within(rows[1]).getByText('Запуск завершён')).toBeInTheDocument();
  });

  it('shows an empty state with the configured mode and limit', async () => {
    server.use(http.get('/api/v1/logs', () => HttpResponse.json(emptySnapshot)));

    renderApp(['/logs']);

    expect(await screen.findByText('Журнал пуст')).toBeInTheDocument();
    expect(screen.getByText(/Режим: Облегчённый/)).toBeInTheDocument();
    expect(screen.getByText(/Лимит: 500 записей/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('distinguishes a load error from an empty log and retries', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/logs', () => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json({ message: 'Internal server error' }, { status: 503 })
        : HttpResponse.json(emptySnapshot);
    }));

    renderApp(['/logs']);

    expect(await screen.findByText('Не удалось загрузить журнал')).toBeInTheDocument();
    expect(screen.getByText('Ошибка API (503). Попробуйте ещё раз.')).toBeInTheDocument();
    expect(screen.queryByText('Журнал пуст')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText('Журнал пуст')).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('keeps the last entries when a refresh fails', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/logs', () => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json(snapshot)
        : HttpResponse.json({ message: 'Internal server error' }, { status: 503 });
    }));

    renderApp(['/logs']);

    expect(await screen.findByText('Поиск создан')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Обновить' }));

    expect(await screen.findByText(
      'Не удалось обновить журнал. Показаны последние полученные записи.',
    )).toBeInTheDocument();
    expect(screen.getByText('Поиск создан')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument();
  });

  it('refreshes entries by the button and periodically', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/logs', () => {
      attempts += 1;
      return HttpResponse.json(attempts === 1
        ? emptySnapshot
        : {
          mode: 'basic',
          maxEntries: 500,
          entries: [{ ...entries[4], id: attempts }],
        });
    }));

    renderApp(['/logs']);

    expect(await screen.findByText('Журнал пуст')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Обновить' }));
    expect(await screen.findByText('Поиск создан')).toBeInTheDocument();
    expect(attempts).toBe(2);

    await waitFor(() => expect(attempts).toBeGreaterThanOrEqual(3), { timeout: 3500 });
  }, 6000);
});

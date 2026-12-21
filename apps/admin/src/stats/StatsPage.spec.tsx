import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import type { VacancyStats } from './api';

const stats: VacancyStats = {
  generatedAt: '2026-12-21T10:29:00.000Z',
  windows: [
    {
      window: '1h',
      added: { total: 12, remote: 5, nonRemote: 7 },
      updated: { total: 3, remote: 1, nonRemote: 2 },
    },
    {
      window: '6h',
      added: { total: 40, remote: 15, nonRemote: 25 },
      updated: { total: 15, remote: 6, nonRemote: 9 },
    },
    {
      window: '24h',
      added: { total: 120, remote: 50, nonRemote: 70 },
      updated: { total: 60, remote: 20, nonRemote: 40 },
    },
  ],
};

const zeroStats: VacancyStats = {
  generatedAt: '2026-12-21T10:29:00.000Z',
  windows: ['1h', '6h', '24h'].map((window) => ({
    window: window as VacancyStats['windows'][number]['window'],
    added: { total: 0, remote: 0, nonRemote: 0 },
    updated: { total: 0, remote: 0, nonRemote: 0 },
  })),
};

const headers = [
  'Окно',
  'Добавлено',
  'Из них remote',
  'Из них не remote',
  'Обновлено',
  'Из них remote',
  'Из них не remote',
];

describe('vacancy stats page', () => {
  it('shows loading and then the stats table with windows, columns and values from the API', async () => {
    server.use(http.get('/api/v1/vacancies/stats', async () => {
      await delay(50);
      return HttpResponse.json(stats);
    }));

    renderApp(['/statuses']);

    expect(await screen.findByRole('status')).toHaveTextContent('Загрузка статусов');
    expect(await screen.findByRole('heading', { name: 'Статусы' })).toBeInTheDocument();
    expect((await screen.findAllByRole('columnheader')).map((header) => header.textContent))
      .toEqual(headers);

    const rows = await screen.findAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(within(rows[1]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '1 ч', '12', '5', '7', '3', '1', '2',
    ]);
    expect(within(rows[2]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '6 ч', '40', '15', '25', '15', '6', '9',
    ]);
    expect(within(rows[3]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '24 ч', '120', '50', '70', '60', '20', '40',
    ]);
    expect(screen.queryByText('Неделя')).not.toBeInTheDocument();
  });

  it('shows zero counters as zeros without an empty state or an error', async () => {
    server.use(http.get('/api/v1/vacancies/stats', () => HttpResponse.json(zeroStats)));

    renderApp(['/statuses']);

    expect(await screen.findByRole('table')).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '1 ч', '0', '0', '0', '0', '0', '0',
    ]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('distinguishes a load error from zeros and retries', async () => {
    let attempts = 0;
    server.use(http.get('/api/v1/vacancies/stats', () => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json({ message: 'Internal server error' }, { status: 503 })
        : HttpResponse.json(stats);
    }));

    renderApp(['/statuses']);

    expect(await screen.findByText('Не удалось загрузить статусы')).toBeInTheDocument();
    expect(screen.getByText('Ошибка API (503). Попробуйте ещё раз.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Окно' })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('shows the counters returned by the API without recalculating them', async () => {
    const inconsistent: VacancyStats = {
      generatedAt: '2026-12-21T10:29:00.000Z',
      windows: [
        {
          window: '1h',
          added: { total: 999, remote: 1, nonRemote: 1 },
          updated: { total: 7, remote: 5, nonRemote: 5 },
        },
        {
          window: '6h',
          added: { total: 0, remote: 0, nonRemote: 0 },
          updated: { total: 0, remote: 0, nonRemote: 0 },
        },
        {
          window: '24h',
          added: { total: 0, remote: 0, nonRemote: 0 },
          updated: { total: 0, remote: 0, nonRemote: 0 },
        },
      ],
    };
    server.use(http.get('/api/v1/vacancies/stats', () => HttpResponse.json(inconsistent)));

    renderApp(['/statuses']);

    expect(await screen.findByRole('table')).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '1 ч', '999', '1', '1', '7', '5', '5',
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { server } from '../test/setup';
import { renderApp } from '../test/renderApp';
import {
  API_KEY_REJECTED_MESSAGE,
  API_KEY_STORAGE_NAME,
  clearApiKey,
  getStoredApiKey,
} from './apiKey';

const VALID_KEY = 'correct-admin-key';

function rejectSearches() {
  server.use(http.get('/api/v1/searches', () =>
    HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })));
}

function acceptOnly(key: string) {
  return http.get('/api/v1/searches', ({ request }) => {
    if (request.headers.get('authorization') !== `Bearer ${key}`) {
      return HttpResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    return HttpResponse.json([]);
  });
}

describe('Collector Admin API key gate', () => {
  it('shows the gate before loading the app and sends no API requests without a key', async () => {
    clearApiKey();
    let searchesCalls = 0;
    server.use(http.get('/api/v1/searches', () => {
      searchesCalls += 1;
      return HttpResponse.json([]);
    }));

    renderApp(['/searches']);

    expect(await screen.findByLabelText('Ключ доступа')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Job Collector' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Поиски' })).not.toBeInTheDocument();
    await delay(30);
    expect(searchesCalls).toBe(0);
  });

  it('verifies the key, saves it and opens the app after a reload', async () => {
    clearApiKey();
    server.use(acceptOnly(VALID_KEY));

    const { unmount } = renderApp(['/searches']);
    await userEvent.type(await screen.findByLabelText('Ключ доступа'), VALID_KEY);
    await userEvent.click(screen.getByRole('button', { name: 'Войти' }));

    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    expect(window.localStorage.getItem(API_KEY_STORAGE_NAME)).toBe(VALID_KEY);

    unmount();
    renderApp(['/searches']);

    expect(await screen.findByText('Поисков пока нет')).toBeInTheDocument();
    expect(screen.queryByLabelText('Ключ доступа')).not.toBeInTheDocument();
  });

  it('does not save an invalid key and shows an error', async () => {
    clearApiKey();
    rejectSearches();

    renderApp(['/searches']);
    await userEvent.type(await screen.findByLabelText('Ключ доступа'), 'wrong-key');
    await userEvent.click(screen.getByRole('button', { name: 'Войти' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Неверный ключ доступа. Проверьте ключ и попробуйте ещё раз.',
    );
    expect(getStoredApiKey()).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Поиски' })).not.toBeInTheDocument();
  });

  it('returns to the gate with a message when the API rejects the stored key', async () => {
    rejectSearches();

    renderApp(['/searches']);

    expect(await screen.findByRole('alert')).toHaveTextContent(API_KEY_REJECTED_MESSAGE);
    expect(getStoredApiKey()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Выйти' })).not.toBeInTheDocument();
  });

  it('logs out locally without an API request and clears the query cache', async () => {
    let searchesCalls = 0;
    server.use(http.get('/api/v1/searches', () => {
      searchesCalls += 1;
      return HttpResponse.json([]);
    }));

    const { client } = renderApp(['/searches']);
    await screen.findByText('Поисков пока нет');
    const callsBeforeLogout = searchesCalls;

    await userEvent.click(screen.getByRole('button', { name: 'Выйти' }));

    expect(await screen.findByLabelText('Ключ доступа')).toBeInTheDocument();
    expect(getStoredApiKey()).toBeNull();
    await waitFor(() => expect(client.getQueryCache().getAll()).toHaveLength(0));
    await delay(30);
    expect(searchesCalls).toBe(callsBeforeLogout);
  });
});

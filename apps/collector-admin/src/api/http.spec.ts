import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server, TEST_API_KEY } from '../test/setup';
import {
  clearApiKey,
  getStoredApiKey,
  subscribeToApiKey,
} from '../auth/apiKey';
import { ApiError, request } from './http';

describe('API request client', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('adds the stored key to every request', async () => {
    let authorization: string | null = null;
    server.use(http.get('/api/v1/searches', ({ request: apiRequest }) => {
      authorization = apiRequest.headers.get('authorization');
      return HttpResponse.json([]);
    }));

    await request('/api/v1/searches');

    expect(authorization).toBe(`Bearer ${TEST_API_KEY}`);
  });

  it('does not add an Authorization header when no key is stored', async () => {
    clearApiKey();
    let authorization: string | null = null;
    server.use(http.get('/api/v1/searches', ({ request: apiRequest }) => {
      authorization = apiRequest.headers.get('authorization');
      return HttpResponse.json([]);
    }));

    await request('/api/v1/searches');

    expect(authorization).toBeNull();
  });

  it('drops the stored key and notifies listeners when the API responds 401', async () => {
    let notifications = 0;
    const unsubscribe = subscribeToApiKey(() => { notifications += 1; });
    server.use(http.get('/api/v1/searches', () =>
      HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })));

    await expect(request('/api/v1/searches')).rejects.toBeInstanceOf(ApiError);
    unsubscribe();

    expect(getStoredApiKey()).toBeNull();
    expect(notifications).toBeGreaterThan(0);
  });

  it('keeps the stored key for other API errors', async () => {
    server.use(http.get('/api/v1/searches', () =>
      HttpResponse.json({ message: 'Unavailable' }, { status: 503 })));

    await expect(request('/api/v1/searches')).rejects.toMatchObject({ status: 503 });
    expect(getStoredApiKey()).toBe(TEST_API_KEY);
  });

  it('sends an explicitly provided key without changing the stored one', async () => {
    let authorization: string | null = null;
    server.use(http.get('/api/v1/searches', ({ request: apiRequest }) => {
      authorization = apiRequest.headers.get('authorization');
      return HttpResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }));

    await expect(request('/api/v1/searches', undefined, { apiKey: 'candidate-key' }))
      .rejects.toMatchObject({ status: 401 });
    expect(authorization).toBe('Bearer candidate-key');
    expect(getStoredApiKey()).toBe(TEST_API_KEY);
  });

  it('prepends the configured base path to the request URL', async () => {
    vi.stubEnv('BASE_URL', '/job-collector/');
    let pathname: string | null = null;
    server.use(http.get('/job-collector/api/v1/searches', ({ request: apiRequest }) => {
      pathname = new URL(apiRequest.url).pathname;
      return HttpResponse.json([]);
    }));

    await request('/api/v1/searches');

    expect(pathname).toBe('/job-collector/api/v1/searches');
  });
});

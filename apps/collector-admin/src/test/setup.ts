import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { setupServer } from 'msw/node';
import { cleanup } from '@testing-library/react';
import { clearApiKey, saveApiKey } from '../auth/apiKey';

export const server = setupServer();
export const TEST_API_KEY = 'test-admin-api-key';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => { saveApiKey(TEST_API_KEY); });
afterEach(() => { cleanup(); server.resetHandlers(); clearApiKey(); });
afterAll(() => server.close());

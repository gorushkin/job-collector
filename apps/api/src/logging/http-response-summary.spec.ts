import { describe, expect, it } from 'vitest';
import { summarizeHttpResponse } from './http-response-summary.js';

describe('HTTP response summary', () => {
  it('summarizes arrays by item count', () => {
    expect(summarizeHttpResponse([{ id: 1 }, { id: 2 }])).toEqual({ itemsCount: 2 });
  });

  it('summarizes paged responses without exposing their bodies', () => {
    expect(summarizeHttpResponse({
      items: [{ secret: 'vacancy' }, { secret: 'vacancy-2' }],
      total: 42,
      page: 2,
      limit: 20,
      hasNextPage: true,
    })).toEqual({
      itemsCount: 2,
      total: 42,
      page: 2,
      limit: 20,
      hasNextPage: true,
    });
  });

  it('summarizes searches and runs by identifiers', () => {
    expect(summarizeHttpResponse({
      id: 'search-1',
      name: 'Private search',
      enabled: true,
      intervalSeconds: 60,
      filters: { text: 'secret' },
    })).toEqual({ searchId: 'search-1' });

    expect(summarizeHttpResponse({
      id: 'run-1',
      searchId: 'search-1',
      trigger: 'manual',
      status: 'running',
      fetchedCount: 10,
    })).toEqual({
      runId: 'run-1',
      searchId: 'search-1',
      runStatus: 'running',
    });
  });

  it('summarizes journal, stats and diagnostics responses', () => {
    expect(summarizeHttpResponse({
      mode: 'basic',
      maxEntries: 500,
      entries: [{}, {}],
    })).toEqual({ mode: 'basic', entriesCount: 2 });

    expect(summarizeHttpResponse({
      generatedAt: '2026-01-01T00:00:00.000Z',
      windows: [{}, {}, {}],
    })).toEqual({ windowsCount: 3 });

    expect(summarizeHttpResponse({
      startedAt: '2026-01-01T00:00:00.000Z',
      summary: [{}],
      history: [{}, {}],
    })).toEqual({ summaryCount: 1, historyCount: 2 });
  });

  it('includes error codes and ignores unrelated fields', () => {
    expect(summarizeHttpResponse({
      statusCode: 401,
      message: 'Unauthorized',
      errorCode: 'UNAUTHORIZED',
      items: [{ secret: true }],
    })).toEqual({ itemsCount: 1, errorCode: 'UNAUTHORIZED' });
  });

  it('returns an empty summary for primitives', () => {
    expect(summarizeHttpResponse(null)).toEqual({});
    expect(summarizeHttpResponse('text')).toEqual({});
    expect(summarizeHttpResponse(42)).toEqual({});
  });
});

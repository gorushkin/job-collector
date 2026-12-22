import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CollectorConfigService } from '../config/collector-config.service.js';
import { runWithLogContext } from '../logging/log-context.js';
import { HhConnectorClient } from './hh-connector.client.js';

const config = {
  config: {
    hhConnectorBaseUrl: 'https://connector.example.test/hh-connector/',
    hhConnectorApiKey: 'secret-test-key',
  },
} as CollectorConfigService;

const filters = {
  text: 'confidential-search',
  search_field: [],
  experience: [],
  work_format: [],
};

const pageBody = {
  items: [
    {
      id: '140461136',
      title: 'Developer',
      url: 'https://hh.ru/vacancy/140461136',
      employerName: null,
      salaryText: null,
      location: null,
      workFormats: ['REMOTE'],
      publishedAt: null,
      createdAt: null,
      lastChangedAt: null,
      responsesCount: null,
      totalResponsesCount: null,
      sourceData: null,
    },
  ],
  page: 0,
  hasNextPage: true,
  issues: [
    {
      severity: 'error',
      code: 'HH_FIELD_MISSING',
      field: 'title',
      pageUrl: 'https://hh.ru/search/vacancy?text=confidential-search',
    },
  ],
};

function spyLogs() {
  return {
    log: vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined),
    warn: vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined),
    error: vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined),
  };
}

function fieldsOf(call: unknown[] | undefined): Record<string, unknown> {
  return (call?.[1] ?? {}) as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('HH Connector client logging', () => {
  it('logs a completed request with its result and requestId, but without URL or filters', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(pageBody), { status: 200 }),
    ));
    const logs = spyLogs();
    const client = new HhConnectorClient(config);

    await runWithLogContext({ requestId: 'request-1' }, () => client.fetchPage(filters, 1));

    expect(logs.log).toHaveBeenCalledTimes(1);
    expect(fieldsOf(logs.log.mock.calls[0])).toMatchObject({
      event: 'hh_connector.request.completed',
      endpoint: 'vacancies',
      page: 1,
      itemsCount: 1,
      hasNextPage: true,
      issuesCount: 1,
      requestId: 'request-1',
    });
    const serialized = JSON.stringify(logs.log.mock.calls);
    expect(serialized).not.toContain('confidential-search');
    expect(serialized).not.toContain('secret-test-key');
    expect(serialized).not.toContain('connector.example.test');
    expect(serialized).not.toContain('pageUrl');
  });

  it('logs a connector failure with its error code and no request URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const logs = spyLogs();
    const client = new HhConnectorClient(config);

    await expect(client.fetchPage(filters, 0))
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_UNAVAILABLE' });

    expect(logs.warn).toHaveBeenCalledTimes(1);
    expect(fieldsOf(logs.warn.mock.calls[0])).toMatchObject({
      event: 'hh_connector.request.failed',
      endpoint: 'vacancies',
      page: 0,
      errorCode: 'HH_CONNECTOR_UNAVAILABLE',
    });
    const serialized = JSON.stringify(logs.warn.mock.calls);
    expect(serialized).not.toContain('confidential-search');
    expect(serialized).not.toContain('secret-test-key');
    expect(serialized).not.toContain('connector.example.test');
    expect(logs.error).not.toHaveBeenCalled();
  });

  it('logs diagnostics request summary counts', async () => {
    const issue = {
      severity: 'error',
      code: 'HH_FIELD_MISSING',
      field: 'title',
      sourcePath: null,
      pageUrl: 'https://hh.ru/search/vacancy?text=confidential-search',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        startedAt: '2026-01-01T00:00:00.000Z',
        summary: [
          {
            ...issue,
            occurrences: 2,
            firstSeenAt: '2026-01-01T00:00:00.000Z',
            lastSeenAt: '2026-01-01T00:00:01.000Z',
            lastExampleUrl: 'https://hh.ru/search/vacancy?page=0',
          },
          {
            ...issue,
            code: 'HH_VALUE_INVALID',
            occurrences: 1,
            firstSeenAt: '2026-01-01T00:00:00.000Z',
            lastSeenAt: '2026-01-01T00:00:01.000Z',
            lastExampleUrl: 'https://hh.ru/search/vacancy?page=0',
          },
        ],
        history: [
          {
            issue,
            requestedUrl: 'https://hh.ru/search/vacancy?text=confidential-search',
            observedAt: '2026-01-01T00:00:01.000Z',
            occurrences: 1,
          },
        ],
      }), { status: 200 }),
    ));
    const logs = spyLogs();
    const client = new HhConnectorClient(config);

    await client.fetchDiagnostics();

    expect(fieldsOf(logs.log.mock.calls[0])).toMatchObject({
      event: 'hh_connector.request.completed',
      endpoint: 'upstream-diagnostics',
      summaryCount: 2,
      historyCount: 1,
    });
  });
});

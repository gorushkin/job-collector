import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CollectorConfigService } from '../config/collector-config.service.js';
import type { SearchFilters } from '../searches/search.validation.js';
import { HhConnectorClient, readConnectorIssues } from './hh-connector.client.js';

const config = {
  config: {
    hhConnectorBaseUrl: 'https://connector.example.test/hh-connector/',
    hhConnectorApiKey: 'secret-test-key',
    adminApiKey: 'admin-test-key',
    maxPagesPerRun: 50,
  },
} as CollectorConfigService;

const filters: SearchFilters = {
  text: 'TypeScript',
  excluded_text: 'intern',
  area: '1',
  professional_role: '96',
  search_field: ['name', 'description'],
  experience: ['between1And3'],
  work_format: ['REMOTE', 'HYBRID'],
  search_period: '7',
  order_by: 'publication_time',
};

const pageBody = {
  items: [
    {
      id: '140461136',
      title: 'Fullstack-разработчик',
      url: 'https://hh.ru/vacancy/140461136',
      employerName: 'getmatch',
      salaryText: 'от 220 000 ₽',
      location: 'Москва',
      workFormats: ['REMOTE', 'HYBRID'],
      publishedAt: '2026-12-14T10:00:00.000Z',
      createdAt: '2026-12-01T10:00:00.000Z',
      lastChangedAt: '2026-12-15T10:00:00.000Z',
      responsesCount: 14,
      totalResponsesCount: 302,
      sourceData: { vacancyId: 140461136 },
    },
  ],
  page: 0,
  hasNextPage: false,
};

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn();
  if (response instanceof Error) {
    fetchMock.mockRejectedValue(response);
  } else {
    fetchMock.mockResolvedValue(response);
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HH Connector client', () => {
  it('sends the saved filters, page and auth to the connector URL with its path prefix', async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify(pageBody), { status: 200 }));

    const result = await new HhConnectorClient(config).fetchPage(filters, 1);

    expect(result).toEqual(pageBody);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toContain('https://connector.example.test/hh-connector/api/v1/vacancies?');
    expect(url.searchParams.get('text')).toBe('TypeScript');
    expect(url.searchParams.get('excluded_text')).toBe('intern');
    expect(url.searchParams.get('area')).toBe('1');
    expect(url.searchParams.get('professional_role')).toBe('96');
    expect(url.searchParams.getAll('search_field')).toEqual(['name', 'description']);
    expect(url.searchParams.getAll('experience')).toEqual(['between1And3']);
    expect(url.searchParams.getAll('work_format')).toEqual(['REMOTE', 'HYBRID']);
    expect(url.searchParams.get('search_period')).toBe('7');
    expect(url.searchParams.get('order_by')).toBe('publication_time');
    expect(url.searchParams.get('page')).toBe('1');
    expect(url.searchParams.get('all')).toBe('false');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer secret-test-key' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('accepts nullable card fields, null pagination and supplementary diagnostics', async () => {
    stubFetch(new Response(JSON.stringify({
      items: [
        {
          ...pageBody.items[0],
          title: null,
          employerName: null,
          workFormats: null,
          publishedAt: null,
          createdAt: null,
          lastChangedAt: null,
          responsesCount: null,
          totalResponsesCount: null,
          sourceData: null,
        },
      ],
      page: 0,
      hasNextPage: null,
      issues: [
        {
          severity: 'error',
          code: 'HH_FIELD_MISSING',
          field: 'title',
          pageUrl: 'https://hh.ru/search/vacancy?page=0',
        },
        { severity: 'unknown', code: 42 },
        'not an issue',
      ],
      diagnostics: { summary: 'not-an-array' },
    }), { status: 200 }));

    const result = await new HhConnectorClient(config).fetchPage(filters, 0);

    expect(result.items[0]).toMatchObject({
      title: null,
      employerName: null,
      workFormats: null,
      publishedAt: null,
      createdAt: null,
      lastChangedAt: null,
      responsesCount: null,
      totalResponsesCount: null,
      sourceData: null,
    });
    expect(result.hasNextPage).toBeNull();
    expect(readConnectorIssues(result)).toEqual([{
      severity: 'error',
      code: 'HH_FIELD_MISSING',
      field: 'title',
      pageUrl: 'https://hh.ru/search/vacancy?page=0',
    }]);
  });

  it('ignores unknown additional page and card fields', async () => {
    stubFetch(new Response(JSON.stringify({
      ...pageBody,
      futurePageField: true,
      items: [{ ...pageBody.items[0], futureCardField: { nested: true } }],
    }), { status: 200 }));

    const result = await new HhConnectorClient(config).fetchPage(filters, 0);

    expect(result.items[0]).toEqual(pageBody.items[0]);
    expect(result).not.toHaveProperty('futurePageField');
  });

  it.each([
    ['publishedAt', 'not-a-date'],
    ['workFormats', 'not-an-array'],
    ['responsesCount', -1],
    ['totalResponsesCount', 1.5],
    ['sourceData', 'not-an-object'],
  ])('rejects an invalid card field %s', async (field, value) => {
    stubFetch(new Response(JSON.stringify({
      ...pageBody,
      items: [{ ...pageBody.items[0], [field]: value }],
    }), { status: 200 }));

    await expect(new HhConnectorClient(config).fetchPage(filters, 0))
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_INVALID_RESPONSE' });
  });

  it('omits empty repeated filters and starts from page zero', async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify(pageBody), { status: 200 }));

    await new HhConnectorClient(config).fetchPage({
      text: 'React',
      search_field: [],
      experience: [],
      work_format: [],
    }, 0);

    const [url] = fetchMock.mock.calls[0] as [URL];
    expect(url.searchParams.get('page')).toBe('0');
    expect(url.searchParams.has('search_field')).toBe(false);
    expect(url.searchParams.has('experience')).toBe(false);
    expect(url.searchParams.has('work_format')).toBe(false);
    expect(url.searchParams.has('excluded_text')).toBe(false);
  });

  it('uses connector error codes for unsuccessful responses', async () => {
    stubFetch(new Response(JSON.stringify({
      statusCode: 400,
      errorCode: 'INVALID_SEARCH_QUERY',
      message: 'Invalid vacancy search query',
    }), { status: 400 }));

    await expect(new HhConnectorClient(config).fetchPage(filters, 0))
      .rejects.toMatchObject({ code: 'INVALID_SEARCH_QUERY' });
  });

  it.each([
    [401, {}, 'HH_CONNECTOR_HTTP_401'],
    [502, { errorCode: 'HH_CHALLENGE_REQUIRED' }, 'HH_CHALLENGE_REQUIRED'],
  ] as const)('reports HTTP %s as %s', async (status, body, code) => {
    stubFetch(new Response(JSON.stringify(body), { status }));

    await expect(new HhConnectorClient(config).fetchPage(filters, 0))
      .rejects.toMatchObject({ code });
  });

  it('maps network failures and timeouts to connector errors', async () => {
    stubFetch(new TypeError('fetch failed'));
    await expect(new HhConnectorClient(config).fetchPage(filters, 0))
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_UNAVAILABLE' });

    const timeout = new Error('The operation timed out');
    timeout.name = 'TimeoutError';
    stubFetch(timeout);
    await expect(new HhConnectorClient(config).fetchPage(filters, 0))
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_TIMEOUT' });
  });

  it.each([
    'not json',
    JSON.stringify({ items: [] }),
  ])('rejects an invalid connector response: %s', async (body) => {
    stubFetch(new Response(body, { status: 200 }));

    await expect(new HhConnectorClient(config).fetchPage(filters, 0))
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_INVALID_RESPONSE' });
  });
});

const diagnosticsBody = {
  startedAt: '2026-12-16T07:00:00.000Z',
  summary: [
    {
      severity: 'error',
      code: 'HH_FIELD_MISSING',
      field: 'title',
      sourcePath: 'vacancySearchResult.vacancies[0].name',
      occurrences: 3,
      firstSeenAt: '2026-12-16T07:00:01.000Z',
      lastSeenAt: '2026-12-16T07:05:01.000Z',
      lastExampleUrl: 'https://hh.ru/search/vacancy?page=0',
    },
  ],
  history: [
    {
      issue: {
        severity: 'error',
        code: 'HH_FIELD_MISSING',
        field: 'title',
        sourcePath: 'vacancySearchResult.vacancies[0].name',
        pageUrl: 'https://hh.ru/search/vacancy?page=0',
        page: 0,
        vacancyId: '140461136',
        cardIndex: 2,
      },
      requestedUrl: 'https://hh.ru/search/vacancy?text=TypeScript',
      search: {
        text: 'TypeScript',
        page: 0,
        filters: { area: '1', work_format: ['REMOTE', 'HYBRID'] },
      },
      observedAt: '2026-12-16T07:00:01.000Z',
      occurrences: 2,
    },
  ],
};

describe('HH Connector diagnostics client', () => {
  it('requests upstream diagnostics with auth and returns the snapshot', async () => {
    const fetchMock = stubFetch(
      new Response(JSON.stringify(diagnosticsBody), { status: 200 }),
    );

    const result = await new HhConnectorClient(config).fetchDiagnostics();

    expect(result).toEqual(diagnosticsBody);
    expect(JSON.stringify(result)).not.toContain('secret-test-key');
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe(
      'https://connector.example.test/hh-connector/api/v1/upstream-diagnostics',
    );
    expect(init.headers).toMatchObject({ Authorization: 'Bearer secret-test-key' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('ignores unknown fields in the diagnostics snapshot', async () => {
    stubFetch(new Response(JSON.stringify({
      ...diagnosticsBody,
      futureField: true,
      summary: [{ ...diagnosticsBody.summary[0], futureSummaryField: true }],
      history: [{ ...diagnosticsBody.history[0], futureHistoryField: true }],
    }), { status: 200 }));

    const result = await new HhConnectorClient(config).fetchDiagnostics();

    expect(result).toEqual(diagnosticsBody);
  });

  it('reports non-2xx responses as HTTP connector errors', async () => {
    stubFetch(new Response(JSON.stringify({ errorCode: 'HH_OTHER' }), { status: 503 }));

    await expect(new HhConnectorClient(config).fetchDiagnostics())
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_HTTP_503' });
  });

  it('maps network failures and timeouts to connector errors', async () => {
    stubFetch(new TypeError('fetch failed'));
    await expect(new HhConnectorClient(config).fetchDiagnostics())
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_UNAVAILABLE' });

    const timeout = new Error('The operation timed out');
    timeout.name = 'TimeoutError';
    stubFetch(timeout);
    await expect(new HhConnectorClient(config).fetchDiagnostics())
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_TIMEOUT' });
  });

  it.each([
    'not json',
    JSON.stringify({ startedAt: '2026-12-16T07:00:00.000Z', summary: 'bad', history: [] }),
    JSON.stringify({
      ...diagnosticsBody,
      history: [{ ...diagnosticsBody.history[0], occurrences: 0 }],
    }),
  ])('rejects an invalid diagnostics response', async (body) => {
    stubFetch(new Response(body, { status: 200 }));

    await expect(new HhConnectorClient(config).fetchDiagnostics())
      .rejects.toMatchObject({ code: 'HH_CONNECTOR_INVALID_RESPONSE' });
  });
});

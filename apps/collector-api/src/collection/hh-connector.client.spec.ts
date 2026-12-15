import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CollectorConfigService } from '../config/collector-config.service.js';
import type { SearchFilters } from '../searches/search.validation.js';
import { HhConnectorClient } from './hh-connector.client.js';

const config = {
  config: {
    hhConnectorBaseUrl: 'https://connector.example.test/hh-connector/',
    hhConnectorApiKey: 'secret-test-key',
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

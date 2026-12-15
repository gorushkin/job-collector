import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CollectorConfigService } from '../config/collector-config.service.js';
import type { SearchFilters } from '../searches/search.validation.js';

const REQUEST_TIMEOUT_MS = 30_000;

const vacancyCardSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  url: z.string().min(1),
  employerName: z.string(),
  salaryText: z.string().nullable(),
  location: z.string().nullable(),
});

const connectorPageSchema = z.object({
  items: z.array(vacancyCardSchema),
  page: z.number().int().nonnegative(),
  hasNextPage: z.boolean(),
});

export type VacancyCard = z.infer<typeof vacancyCardSchema>;
export type ConnectorPage = z.infer<typeof connectorPageSchema>;

export class HhConnectorError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = 'HhConnectorError';
  }
}

function readErrorCode(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null || !('errorCode' in payload)) {
    return undefined;
  }
  const code = (payload as { errorCode?: unknown }).errorCode;
  return typeof code === 'string' && code.length > 0 ? code : undefined;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error
    && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

function buildSearchUrl(baseUrl: string, filters: SearchFilters, page: number): URL {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const url = new URL('api/v1/vacancies', base);

  url.searchParams.set('text', filters.text);
  if (filters.excluded_text !== undefined) {
    url.searchParams.set('excluded_text', filters.excluded_text);
  }
  if (filters.area !== undefined) {
    url.searchParams.set('area', filters.area);
  }
  if (filters.professional_role !== undefined) {
    url.searchParams.set('professional_role', filters.professional_role);
  }
  for (const value of filters.search_field) {
    url.searchParams.append('search_field', value);
  }
  for (const value of filters.experience) {
    url.searchParams.append('experience', value);
  }
  for (const value of filters.work_format) {
    url.searchParams.append('work_format', value);
  }
  if (filters.search_period !== undefined) {
    url.searchParams.set('search_period', filters.search_period);
  }
  if (filters.order_by !== undefined) {
    url.searchParams.set('order_by', filters.order_by);
  }
  url.searchParams.set('page', String(page));
  url.searchParams.set('all', 'false');

  return url;
}

@Injectable()
export class HhConnectorClient {
  constructor(private readonly configService: CollectorConfigService) {}

  async fetchPage(filters: SearchFilters, page: number): Promise<ConnectorPage> {
    const { hhConnectorBaseUrl, hhConnectorApiKey } = this.configService.config;
    const url = buildSearchUrl(hhConnectorBaseUrl, filters, page);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${hhConnectorApiKey}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new HhConnectorError(
        isTimeout(error) ? 'HH_CONNECTOR_TIMEOUT' : 'HH_CONNECTOR_UNAVAILABLE',
      );
    }

    if (!response.ok) {
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      throw new HhConnectorError(
        readErrorCode(payload) ?? `HH_CONNECTOR_HTTP_${response.status}`,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new HhConnectorError('HH_CONNECTOR_INVALID_RESPONSE');
    }

    const parsed = connectorPageSchema.safeParse(payload);
    if (!parsed.success) {
      throw new HhConnectorError('HH_CONNECTOR_INVALID_RESPONSE');
    }
    return parsed.data;
  }
}

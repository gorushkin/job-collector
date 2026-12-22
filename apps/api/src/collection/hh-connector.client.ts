import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { logEvent } from '../logging/log-event.js';
import type { SearchFilters } from '../searches/search.validation.js';

const REQUEST_TIMEOUT_MS = 30_000;

const nullableIsoDateTime = z.iso.datetime().nullable();

const vacancyCardSchema = z.object({
  id: z.string().min(1),
  title: z.string().nullable(),
  url: z.string().min(1),
  employerName: z.string().nullable(),
  salaryText: z.string().nullable(),
  location: z.string().nullable(),
  workFormats: z.array(z.string()).nullable(),
  publishedAt: nullableIsoDateTime,
  createdAt: nullableIsoDateTime,
  lastChangedAt: nullableIsoDateTime,
  responsesCount: z.number().int().nonnegative().nullable(),
  totalResponsesCount: z.number().int().nonnegative().nullable(),
  sourceData: z.record(z.string(), z.unknown()).nullable(),
});

const connectorPageSchema = z.object({
  items: z.array(vacancyCardSchema),
  page: z.number().int().nonnegative(),
  hasNextPage: z.boolean().nullable(),
  issues: z.unknown().optional(),
  diagnostics: z.unknown().optional(),
});

const connectorIssueSchema = z.object({
  severity: z.enum(['warning', 'error']),
  code: z.string(),
  field: z.string(),
  pageUrl: z.string(),
});

const diagnosticSeveritySchema = z.enum(['warning', 'error']);

const diagnosticIssueSchema = z.object({
  severity: diagnosticSeveritySchema,
  code: z.string(),
  field: z.string(),
  sourcePath: z.string().nullable(),
  pageUrl: z.string(),
  page: z.number().int().nonnegative().optional(),
  vacancyId: z.string().optional(),
  cardIndex: z.number().int().nonnegative().optional(),
});

const diagnosticSearchContextSchema = z.object({
  text: z.string(),
  page: z.number().int().nonnegative(),
  filters: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
});

const diagnosticSummaryEntrySchema = z.object({
  severity: diagnosticSeveritySchema,
  code: z.string(),
  field: z.string(),
  sourcePath: z.string().nullable(),
  occurrences: z.number().int().positive(),
  firstSeenAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  lastExampleUrl: z.string(),
});

const diagnosticHistoryEntrySchema = z.object({
  issue: diagnosticIssueSchema,
  requestedUrl: z.string(),
  search: diagnosticSearchContextSchema.optional(),
  observedAt: z.iso.datetime(),
  occurrences: z.number().int().positive(),
});

export const connectorDiagnosticsSchema = z.object({
  startedAt: z.iso.datetime(),
  summary: z.array(diagnosticSummaryEntrySchema),
  history: z.array(diagnosticHistoryEntrySchema),
});

export type VacancyCard = z.infer<typeof vacancyCardSchema>;
export type ConnectorPage = z.infer<typeof connectorPageSchema>;
export type ConnectorIssue = z.infer<typeof connectorIssueSchema>;
export type ConnectorDiagnostics = z.infer<typeof connectorDiagnosticsSchema>;

export function readConnectorIssues(page: ConnectorPage): ConnectorIssue[] {
  if (!Array.isArray(page.issues)) {
    return [];
  }
  return page.issues.flatMap((issue) => {
    const parsed = connectorIssueSchema.safeParse(issue);
    return parsed.success ? [parsed.data] : [];
  });
}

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

function buildConnectorUrl(baseUrl: string, path: string): URL {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(path, base);
}

function buildSearchUrl(baseUrl: string, filters: SearchFilters, page: number): URL {
  const url = buildConnectorUrl(baseUrl, 'api/v1/vacancies');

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
  private readonly logger = new Logger(HhConnectorClient.name);

  constructor(private readonly configService: CollectorConfigService) {}

  async fetchPage(filters: SearchFilters, page: number): Promise<ConnectorPage> {
    return this.withRequestLog(
      'vacancies',
      page,
      async () => {
        const { hhConnectorBaseUrl } = this.configService.config;
        const url = buildSearchUrl(hhConnectorBaseUrl, filters, page);
        const payload = await this.requestJson(url, true);
        const parsed = connectorPageSchema.safeParse(payload);
        if (!parsed.success) {
          throw new HhConnectorError('HH_CONNECTOR_INVALID_RESPONSE');
        }
        return parsed.data;
      },
      (result) => ({
        itemsCount: result.items.length,
        hasNextPage: result.hasNextPage,
        issuesCount: readConnectorIssues(result).length,
      }),
    );
  }

  async fetchDiagnostics(): Promise<ConnectorDiagnostics> {
    return this.withRequestLog(
      'upstream-diagnostics',
      undefined,
      async () => {
        const { hhConnectorBaseUrl } = this.configService.config;
        const url = buildConnectorUrl(hhConnectorBaseUrl, 'api/v1/upstream-diagnostics');
        const payload = await this.requestJson(url, false);
        const parsed = connectorDiagnosticsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new HhConnectorError('HH_CONNECTOR_INVALID_RESPONSE');
        }
        return parsed.data;
      },
      (result) => ({
        summaryCount: result.summary.length,
        historyCount: result.history.length,
      }),
    );
  }

  private async withRequestLog<T>(
    endpoint: 'vacancies' | 'upstream-diagnostics',
    page: number | undefined,
    operation: () => Promise<T>,
    summarize: (result: T) => Record<string, unknown>,
  ): Promise<T> {
    const startedAt = performance.now();
    try {
      const result = await operation();
      logEvent(this.logger, 'log', 'HH Connector request completed', 'hh_connector.request.completed', {
        endpoint,
        ...(page === undefined ? {} : { page }),
        durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
        ...summarize(result),
      });
      return result;
    } catch (error) {
      const fields: Record<string, unknown> = {
        endpoint,
        ...(page === undefined ? {} : { page }),
        durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
      };
      if (error instanceof HhConnectorError) {
        fields.errorCode = error.code;
        logEvent(this.logger, 'warn', 'HH Connector request failed', 'hh_connector.request.failed', fields);
      } else {
        logEvent(this.logger, 'error', 'HH Connector request failed', 'hh_connector.request.failed', fields, error);
      }
      throw error;
    }
  }

  private async requestJson(url: URL, useUpstreamErrorCode: boolean): Promise<unknown> {
    const { hhConnectorApiKey } = this.configService.config;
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
      if (!useUpstreamErrorCode) {
        throw new HhConnectorError(`HH_CONNECTOR_HTTP_${response.status}`);
      }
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

    return payload;
  }
}

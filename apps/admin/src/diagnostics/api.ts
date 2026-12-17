import { request } from '../api/http';

export type DiagnosticSeverity = 'warning' | 'error';

export interface DiagnosticIssue {
  severity: DiagnosticSeverity;
  code: string;
  field: string;
  sourcePath: string | null;
  pageUrl: string;
  page?: number;
  vacancyId?: string;
  cardIndex?: number;
}

export interface DiagnosticSearchContext {
  text: string;
  page: number;
  filters: Record<string, string | string[]>;
}

export interface DiagnosticSummaryEntry {
  severity: DiagnosticSeverity;
  code: string;
  field: string;
  sourcePath: string | null;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastExampleUrl: string;
}

export interface DiagnosticHistoryEntry {
  issue: DiagnosticIssue;
  requestedUrl: string;
  search?: DiagnosticSearchContext;
  observedAt: string;
  occurrences: number;
}

export interface DiagnosticSnapshot {
  startedAt: string;
  summary: DiagnosticSummaryEntry[];
  history: DiagnosticHistoryEntry[];
}

export const getHhConnectorDiagnostics = () =>
  request<DiagnosticSnapshot>('/api/v1/hh-connector/diagnostics');

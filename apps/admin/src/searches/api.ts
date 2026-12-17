import { request } from '../api/http';

export interface SearchFilters {
  text: string;
  excluded_text?: string;
  area?: string;
  professional_role?: string;
  search_field: Array<'name' | 'company_name' | 'description'>;
  experience: Array<'noExperience' | 'between1And3' | 'between3And6' | 'moreThan6'>;
  work_format: Array<'ON_SITE' | 'REMOTE' | 'HYBRID' | 'FIELD_WORK'>;
  search_period?: '0' | '1' | '3' | '7';
  order_by?: 'publication_time';
}

export type RunStatus = 'running' | 'success' | 'partial' | 'failed';
export type RunTrigger = 'manual' | 'scheduled';

export interface Run {
  id: string;
  searchId: string;
  trigger: RunTrigger;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  pagesFetched: number;
  fetchedCount: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  error: string | null;
}

export interface Search {
  id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  intervalSeconds: number;
  filters: SearchFilters;
  createdAt: string;
  updatedAt: string;
  lastRun: Run | null;
}

export interface SearchInput {
  name: string;
  description: string | null;
  intervalSeconds: number;
  filters: SearchFilters;
}

const basePath = '/api/v1/searches';

export const listSearches = () => request<Search[]>(basePath);
export const createSearch = (input: SearchInput) =>
  request<Search>(basePath, { method: 'POST', body: JSON.stringify(input) });
export const updateSearch = (id: string, input: Partial<SearchInput> | { enabled: boolean }) =>
  request<Search>(`${basePath}/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
export const removeSearch = (id: string) =>
  request<void>(`${basePath}/${id}`, { method: 'DELETE' });

export const startRun = (searchId: string) =>
  request<Run>(`${basePath}/${searchId}/runs`, { method: 'POST' });

export const getRun = (searchId: string, runId: string) =>
  request<Run>(`${basePath}/${searchId}/runs/${runId}`);

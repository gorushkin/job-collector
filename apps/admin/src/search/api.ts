import { request } from '../api/http';
import type { SearchFilters } from '../searches/api';
import type { Vacancy } from '../vacancies/api';

export interface SearchPageResult {
  items: Vacancy[];
  page: number;
  hasNextPage: boolean | null;
}

export interface SearchPageRequest {
  filters: SearchFilters;
  page: number;
}

export const searchVacancies = ({ filters, page }: SearchPageRequest) =>
  request<SearchPageResult>('/api/v1/search', {
    method: 'POST',
    body: JSON.stringify({ filters, page }),
  });

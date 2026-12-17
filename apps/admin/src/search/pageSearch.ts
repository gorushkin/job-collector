import { parsePageNumber } from '@/lib/searchParams';
import type { SearchFilters } from '../searches/api';

export interface SearchPageSearch extends SearchFilters {
  page: number;
}

function readScalar(value: unknown): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate === 'string') {
    return candidate;
  }
  if (typeof candidate === 'number') {
    return String(candidate);
  }
  return undefined;
}

function readOptionalScalar(value: unknown): string | undefined {
  const scalar = readScalar(value)?.trim();
  return scalar ? scalar : undefined;
}

function readArray(value: unknown): string[] {
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return values.flatMap((item) => {
    if (typeof item === 'string') {
      return item.trim() ? [item] : [];
    }
    if (typeof item === 'number') {
      return [String(item)];
    }
    return [];
  });
}

export function validateSearchPage(search: Record<string, unknown>): SearchPageSearch {
  const text = readScalar(search.text)?.trim() ?? '';
  const excluded_text = readOptionalScalar(search.excluded_text);
  const area = readOptionalScalar(search.area);
  const professional_role = readOptionalScalar(search.professional_role);
  const search_period = readOptionalScalar(search.search_period);
  const order_by = readOptionalScalar(search.order_by);

  return {
    text,
    ...(excluded_text ? { excluded_text } : {}),
    ...(area ? { area } : {}),
    ...(professional_role ? { professional_role } : {}),
    search_field: readArray(search.search_field) as SearchFilters['search_field'],
    experience: readArray(search.experience) as SearchFilters['experience'],
    work_format: readArray(search.work_format) as SearchFilters['work_format'],
    ...(search_period ? { search_period: search_period as SearchFilters['search_period'] } : {}),
    ...(order_by ? { order_by: order_by as SearchFilters['order_by'] } : {}),
    page: parsePageNumber(search.page),
  };
}

export function filtersFromSearch(search: SearchPageSearch): SearchFilters {
  const { page: _page, ...filters } = search;
  return filters;
}

export function searchParamsFromFilters(
  filters: SearchFilters,
  page = 1,
): SearchPageSearch {
  return {
    text: filters.text,
    ...(filters.excluded_text ? { excluded_text: filters.excluded_text } : {}),
    ...(filters.area ? { area: filters.area } : {}),
    ...(filters.professional_role ? { professional_role: filters.professional_role } : {}),
    search_field: [...filters.search_field],
    experience: [...filters.experience],
    work_format: [...filters.work_format],
    ...(filters.search_period ? { search_period: filters.search_period } : {}),
    ...(filters.order_by ? { order_by: filters.order_by } : {}),
    page,
  };
}

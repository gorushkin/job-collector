import { parsePageNumber } from '@/lib/searchParams';

export interface VacanciesSearch {
  page: number;
}

export function validateVacanciesSearch(search: Record<string, unknown>): VacanciesSearch {
  return { page: parsePageNumber(search.page) };
}

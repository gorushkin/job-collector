export interface VacanciesSearch {
  page: number;
}

export function parseVacanciesPage(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1) {
    return value;
  }
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) {
      return parsed;
    }
  }
  return 1;
}

export function validateVacanciesSearch(search: Record<string, unknown>): VacanciesSearch {
  return { page: parseVacanciesPage(search.page) };
}

import { VACANCY_SORTS, type VacancySort } from './api';

export interface VacancySortOption {
  value: VacancySort;
  label: 'Add' | 'Update' | 'Create';
}

export const VACANCY_SORT_OPTIONS: readonly VacancySortOption[] = [
  { value: 'publishedAt', label: 'Add' },
  { value: 'lastChangedAt', label: 'Update' },
  { value: 'sourceCreatedAt', label: 'Create' },
];

export const DEFAULT_VACANCY_SORT: VacancySort = 'publishedAt';
export const VACANCY_SORT_STORAGE_KEY = 'collector.vacancies.sort';

export function isVacancySort(value: unknown): value is VacancySort {
  return typeof value === 'string' && (VACANCY_SORTS as readonly string[]).includes(value);
}

function defaultStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readVacancySort(storage: Storage | null = defaultStorage()): VacancySort {
  if (storage === null) {
    return DEFAULT_VACANCY_SORT;
  }
  try {
    const value = storage.getItem(VACANCY_SORT_STORAGE_KEY);
    return isVacancySort(value) ? value : DEFAULT_VACANCY_SORT;
  } catch {
    return DEFAULT_VACANCY_SORT;
  }
}

export function writeVacancySort(
  sort: VacancySort,
  storage: Storage | null = defaultStorage(),
): void {
  if (storage === null) {
    return;
  }
  try {
    storage.setItem(VACANCY_SORT_STORAGE_KEY, sort);
  } catch {
    // Недоступное хранилище не должно ломать страницу каталога.
  }
}

import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_VACANCY_SORT,
  isVacancySort,
  readVacancySort,
  VACANCY_SORT_OPTIONS,
  VACANCY_SORT_STORAGE_KEY,
  writeVacancySort,
} from './sort';

const brokenStorage: Storage = {
  length: 0,
  clear() {},
  getItem() {
    throw new Error('storage blocked');
  },
  key() {
    return null;
  },
  removeItem() {},
  setItem() {
    throw new Error('storage blocked');
  },
};

beforeEach(() => {
  window.localStorage.clear();
});

describe('vacancy sort options', () => {
  it('maps the labels in the required order', () => {
    expect(VACANCY_SORT_OPTIONS).toEqual([
      { value: 'publishedAt', label: 'Add' },
      { value: 'lastChangedAt', label: 'Update' },
      { value: 'sourceCreatedAt', label: 'Create' },
    ]);
    expect(DEFAULT_VACANCY_SORT).toBe('publishedAt');
  });

  it('recognizes only the supported sort values', () => {
    expect(isVacancySort('publishedAt')).toBe(true);
    expect(isVacancySort('lastChangedAt')).toBe(true);
    expect(isVacancySort('sourceCreatedAt')).toBe(true);
    expect(isVacancySort('createdAt')).toBe(false);
    expect(isVacancySort(null)).toBe(false);
  });
});

describe('vacancy sort storage', () => {
  it('falls back to Add when nothing is stored', () => {
    expect(readVacancySort()).toBe('publishedAt');
  });

  it('reads and writes a supported sort', () => {
    writeVacancySort('sourceCreatedAt');

    expect(window.localStorage.getItem(VACANCY_SORT_STORAGE_KEY)).toBe('sourceCreatedAt');
    expect(readVacancySort()).toBe('sourceCreatedAt');
  });

  it('falls back to Add for an unknown or corrupted value', () => {
    window.localStorage.setItem(VACANCY_SORT_STORAGE_KEY, 'createdAt');

    expect(readVacancySort()).toBe('publishedAt');
  });

  it('survives unavailable storage', () => {
    expect(readVacancySort(brokenStorage)).toBe('publishedAt');
    expect(() => writeVacancySort('lastChangedAt', brokenStorage)).not.toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import type { SearchFilters } from '../searches/api';
import {
  filtersFromSearch,
  searchParamsFromFilters,
  validateSearchPage,
} from './pageSearch';

describe('search page URL validation', () => {
  it('normalizes an empty URL to defaults', () => {
    expect(validateSearchPage({})).toEqual({
      text: '',
      search_field: [],
      experience: [],
      work_format: [],
      page: 1,
    });
  });

  it('reads filters, arrays and the page from URL values', () => {
    expect(validateSearchPage({
      text: ' React ',
      excluded_text: ' Angular ',
      area: '26',
      professional_role: '96',
      search_field: ['name', 'description'],
      experience: 'between1And3',
      work_format: ['REMOTE'],
      search_period: '7',
      order_by: 'publication_time',
      page: '3',
      unknown: 'ignored',
    })).toEqual({
      text: 'React',
      excluded_text: 'Angular',
      area: '26',
      professional_role: '96',
      search_field: ['name', 'description'],
      experience: ['between1And3'],
      work_format: ['REMOTE'],
      search_period: '7',
      order_by: 'publication_time',
      page: 3,
    });
  });

  it('normalizes an invalid page and drops empty optional values', () => {
    expect(validateSearchPage({
      text: 'React',
      excluded_text: '',
      area: ' ',
      page: 'abc',
    })).toEqual({
      text: 'React',
      search_field: [],
      experience: [],
      work_format: [],
      page: 1,
    });
    expect(validateSearchPage({ text: 'React', page: 0 }).page).toBe(1);
  });

  it('passes unexpected filter values through for the API to validate', () => {
    expect(validateSearchPage({
      text: 'React',
      search_field: ['location'],
    })).toMatchObject({
      search_field: ['location'],
    });
  });
});

describe('search page filter conversion', () => {
  const filters: SearchFilters = {
    text: 'React',
    excluded_text: 'Angular',
    area: '26',
    professional_role: '96',
    search_field: ['name'],
    experience: ['between1And3'],
    work_format: ['REMOTE'],
    search_period: '7',
    order_by: 'publication_time',
  };

  it('removes the page and returns filters for the API', () => {
    expect(filtersFromSearch({ ...filters, page: 2 })).toEqual(filters);
  });

  it('builds route parameters for the first page', () => {
    const search = searchParamsFromFilters(filters);
    expect(search).toEqual({ ...filters, page: 1 });
    expect(search.search_field).not.toBe(filters.search_field);
    expect(search.experience).not.toBe(filters.experience);
    expect(search.work_format).not.toBe(filters.work_format);
  });

  it('omits optional filters that are absent', () => {
    expect(searchParamsFromFilters({
      text: 'React',
      search_field: [],
      experience: [],
      work_format: [],
    })).toEqual({
      text: 'React',
      search_field: [],
      experience: [],
      work_format: [],
      page: 1,
    });
  });
});

import { describe, expect, it } from 'vitest';
import {
  parsePageNumber,
  parseSearchParams,
  stringifySearchParams,
} from './searchParams';

describe('router search params', () => {
  it('parses strings and repeated keys as arrays', () => {
    expect(parseSearchParams(
      '?text=TypeScript&search_field=name&search_field=description&page=2',
    )).toEqual({
      text: 'TypeScript',
      search_field: ['name', 'description'],
      page: '2',
    });
  });

  it('serializes arrays as repeated keys and skips empty values', () => {
    expect(stringifySearchParams({
      text: 'TypeScript',
      search_field: ['name', 'description'],
      experience: [],
      area: undefined,
      page: 2,
    })).toBe('?text=TypeScript&search_field=name&search_field=description&page=2');
  });

  it('round-trips arrays and values without JSON coercion', () => {
    const search = {
      text: '123',
      search_field: ['name', 'description'],
      page: '2',
    };
    expect(parseSearchParams(stringifySearchParams(search))).toEqual(search);
  });
});

describe('page number parsing', () => {
  it.each([
    [undefined, 1],
    [0, 1],
    [-1, 1],
    ['', 1],
    ['abc', 1],
    ['0', 1],
    ['01', 1],
    ['2', 2],
    [2, 2],
    [1.5, 1],
    [Number.MAX_SAFE_INTEGER + 1, 1],
  ])('parses %j as page %i', (value, expected) => {
    expect(parsePageNumber(value)).toBe(expected);
  });
});

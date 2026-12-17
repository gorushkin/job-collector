import { describe, expect, it } from 'vitest';
import { parseCreateSearch, parsePatchSearch } from './search.validation.js';

const valid = {
  name: 'Frontend',
  intervalSeconds: 900,
  filters: { text: ' TypeScript ' },
};

describe('search configuration validation', () => {
  it('normalizes supported filters and preserves the connector values', () => {
    expect(parseCreateSearch({
      ...valid,
      filters: {
        text: ' TypeScript ',
        area: '26',
        professional_role: '96',
        search_field: ['name', 'description', 'name'],
        experience: ['between1And3'],
        work_format: ['REMOTE', 'HYBRID'],
        search_period: '7',
        order_by: 'publication_time',
      },
    }).filters).toEqual({
      text: 'TypeScript',
      area: '26',
      professional_role: '96',
      search_field: ['name', 'description'],
      experience: ['between1And3'],
      work_format: ['REMOTE', 'HYBRID'],
      search_period: '7',
      order_by: 'publication_time',
    });
  });

  it.each([
    { ...valid, name: '  ' },
    { ...valid, intervalSeconds: 0 },
    { ...valid, intervalSeconds: 1.5 },
    { ...valid, intervalSeconds: 2147483648 },
    { ...valid, filters: { text: ' ' } },
    { ...valid, filters: { text: 'x', area: '0' } },
    { ...valid, filters: { text: 'x', professional_role: 'abc' } },
    { ...valid, filters: { text: 'x', excluded_text: ' ' } },
    { ...valid, filters: { text: 'x', search_field: ['location'] } },
    { ...valid, filters: { text: 'x', experience: ['invalid'] } },
    { ...valid, filters: { text: 'x', work_format: ['OFFICE'] } },
    { ...valid, filters: { text: 'x', search_period: '14' } },
    { ...valid, filters: { text: 'x', order_by: 'salary' } },
    { ...valid, filters: { text: 'x', page: 0 } },
    { ...valid, filters: { text: 'x', all: true } },
    { ...valid, filters: { text: 'x', unexpected: true } },
    { ...valid, unexpected: true },
  ])('rejects invalid create data: %j', (input) => {
    expect(() => parseCreateSearch(input)).toThrow();
  });

  it('allows a partial update but validates provided values', () => {
    expect(parsePatchSearch({ enabled: true })).toEqual({ enabled: true });
    expect(() => parsePatchSearch({ filters: { text: 'x', page: 2 } })).toThrow();
    expect(() => parsePatchSearch({ intervalSeconds: -1 })).toThrow();
  });
});

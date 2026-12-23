import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseCatalogQuery, parseVacancyId } from './vacancy.validation.js';

describe('vacancy catalog query validation', () => {
  it('uses page 1, limit 20 and publishedAt by default', () => {
    expect(parseCatalogQuery({})).toEqual({ page: 1, limit: 20, sort: 'publishedAt' });
  });

  it('parses query string values as numbers', () => {
    expect(parseCatalogQuery({ page: '2', limit: '10' })).toEqual({
      page: 2,
      limit: 10,
      sort: 'publishedAt',
    });
    expect(parseCatalogQuery({ page: '1', limit: '100' })).toEqual({
      page: 1,
      limit: 100,
      sort: 'publishedAt',
    });
  });

  it.each(['publishedAt', 'lastChangedAt', 'sourceCreatedAt'])(
    'accepts the %s sort',
    (sort) => {
      expect(parseCatalogQuery({ sort })).toEqual({ page: 1, limit: 20, sort });
    },
  );

  it('explicitly accepts the default sort', () => {
    expect(parseCatalogQuery({ sort: 'publishedAt' })).toEqual({
      page: 1,
      limit: 20,
      sort: 'publishedAt',
    });
  });

  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: 'abc' },
    { page: '' },
    { page: ['1', '2'] },
    { limit: '0' },
    { limit: '101' },
    { limit: '2.5' },
    { limit: 'abc' },
    { sort: 'createdAt' },
    { sort: 'updatedAt' },
    { sort: 'firstSeenAt' },
    { sort: 'lastSeenAt' },
    { sort: '' },
    { sort: ['publishedAt', 'lastChangedAt'] },
    { unexpected: '1' },
    { page: '1', searchId: '00000000-0000-4000-8000-000000000000' },
  ])('rejects invalid query: %j', (input) => {
    expect(() => parseCatalogQuery(input)).toThrow(BadRequestException);
  });

  it('reports the invalid catalog query error shape', () => {
    let thrown: unknown;
    try {
      parseCatalogQuery({ page: '0' });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(BadRequestException);
    expect((thrown as BadRequestException).getResponse()).toMatchObject({
      errorCode: 'INVALID_CATALOG_QUERY',
      message: 'Invalid catalog query',
      issues: [expect.objectContaining({ path: 'page', message: expect.any(String) })],
    });
  });

  it('reports an invalid sort at the sort path', () => {
    let thrown: unknown;
    try {
      parseCatalogQuery({ sort: 'createdAt' });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(BadRequestException);
    expect((thrown as BadRequestException).getResponse()).toMatchObject({
      errorCode: 'INVALID_CATALOG_QUERY',
      message: 'Invalid catalog query',
      issues: [expect.objectContaining({ path: 'sort', message: expect.any(String) })],
    });
  });
});

describe('vacancy id validation', () => {
  it('accepts a UUID', () => {
    expect(parseVacancyId('00000000-0000-4000-8000-000000000001'))
      .toBe('00000000-0000-4000-8000-000000000001');
  });

  it.each(['', 'not-a-uuid', '00000000-0000-0000-0000-00000000000'])(
    'rejects invalid id %j',
    (input) => {
      let thrown: unknown;
      try {
        parseVacancyId(input);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(BadRequestException);
      expect((thrown as BadRequestException).getResponse()).toMatchObject({
        errorCode: 'INVALID_VACANCY_ID',
        message: 'Invalid vacancy id',
        issues: [expect.objectContaining({ path: 'id', message: expect.any(String) })],
      });
    },
  );
});

import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseInteractiveSearchRequest } from './interactive-search.validation.js';

const valid = {
  filters: { text: ' TypeScript ' },
};

function errorBody(input: unknown): Record<string, unknown> {
  try {
    parseInteractiveSearchRequest(input);
  } catch (error) {
    if (error instanceof BadRequestException) {
      return error.getResponse() as Record<string, unknown>;
    }
    throw error;
  }
  throw new Error('Expected validation to fail');
}

describe('interactive search request validation', () => {
  it('normalizes filters and defaults the page to 1', () => {
    expect(parseInteractiveSearchRequest(valid)).toEqual({
      filters: {
        text: 'TypeScript',
        search_field: [],
        experience: [],
        work_format: [],
      },
      page: 1,
    });
  });

  it('preserves supported filters and the requested page', () => {
    expect(parseInteractiveSearchRequest({
      page: 3,
      filters: {
        text: 'React',
        excluded_text: 'Angular',
        area: '26',
        professional_role: '96',
        search_field: ['name', 'description', 'name'],
        experience: ['between1And3'],
        work_format: ['REMOTE', 'HYBRID'],
        search_period: '7',
        order_by: 'publication_time',
      },
    })).toEqual({
      filters: {
        text: 'React',
        excluded_text: 'Angular',
        area: '26',
        professional_role: '96',
        search_field: ['name', 'description'],
        experience: ['between1And3'],
        work_format: ['REMOTE', 'HYBRID'],
        search_period: '7',
        order_by: 'publication_time',
      },
      page: 3,
    });
  });

  it.each([
    {},
    { filters: {} },
    { filters: { text: ' ' } },
    { filters: { text: 'x', area: '0' } },
    { filters: { text: 'x', professional_role: 'abc' } },
    { filters: { text: 'x', excluded_text: ' ' } },
    { filters: { text: 'x', search_field: ['location'] } },
    { filters: { text: 'x', experience: ['invalid'] } },
    { filters: { text: 'x', work_format: ['OFFICE'] } },
    { filters: { text: 'x', search_period: '14' } },
    { filters: { text: 'x', order_by: 'salary' } },
    { filters: { text: 'x', page: 2 } },
    { filters: { text: 'x', all: true } },
    { filters: { text: 'x', unexpected: true } },
    { filters: { text: 'x' }, page: 0 },
    { filters: { text: 'x' }, page: 1.5 },
    { filters: { text: 'x' }, page: '2' },
    { filters: { text: 'x' }, unexpected: true },
  ])('rejects invalid request: %j', (input) => {
    expect(() => parseInteractiveSearchRequest(input)).toThrow(BadRequestException);
  });

  it('reports the invalid search query error with issue paths', () => {
    expect(errorBody({ filters: { text: ' ' }, page: 0 })).toMatchObject({
      errorCode: 'INVALID_SEARCH_QUERY',
      issues: expect.arrayContaining([
        expect.objectContaining({ path: 'filters.text' }),
        expect.objectContaining({ path: 'page' }),
      ]),
    });
  });
});

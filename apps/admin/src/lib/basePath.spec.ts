import { describe, expect, it } from 'vitest';
import { normalizeBasePath, withBasePath } from './basePath';

describe('base path helpers', () => {
  it('normalizes the base URL for the router', () => {
    expect(normalizeBasePath('/nested/')).toBe('/nested');
    expect(normalizeBasePath('/')).toBe('/');
  });

  it('prefixes API paths with the configured base path', () => {
    expect(withBasePath('/api/v1/searches?page=2', '/nested/'))
      .toBe('/nested/api/v1/searches?page=2');
    expect(withBasePath('/api/v1/search', '/nested/'))
      .toBe('/nested/api/v1/search');
  });

  it('keeps API paths unchanged for the root base', () => {
    expect(withBasePath('/api/v1/searches', '/')).toBe('/api/v1/searches');
  });
});

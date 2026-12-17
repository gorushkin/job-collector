import { describe, expect, it } from 'vitest';
import { DEFAULT_MAX_PAGES_PER_RUN, readCollectorConfig } from './collector-config.service.js';

const validEnv = {
  HH_CONNECTOR_BASE_URL: 'https://connector.example.test/hh-connector/',
  HH_CONNECTOR_API_KEY: 'test-key',
  ADMIN_API_KEY: 'admin-test-key',
};

describe('collector configuration', () => {
  it('uses the default page limit and keeps the connector URL prefix', () => {
    expect(readCollectorConfig(validEnv)).toEqual({
      hhConnectorBaseUrl: validEnv.HH_CONNECTOR_BASE_URL,
      hhConnectorApiKey: validEnv.HH_CONNECTOR_API_KEY,
      adminApiKey: validEnv.ADMIN_API_KEY,
      maxPagesPerRun: DEFAULT_MAX_PAGES_PER_RUN,
    });
    expect(DEFAULT_MAX_PAGES_PER_RUN).toBe(50);
  });

  it('accepts a positive page limit override', () => {
    expect(readCollectorConfig({
      ...validEnv,
      COLLECTOR_MAX_PAGES_PER_RUN: '7',
    }).maxPagesPerRun).toBe(7);
  });

  it.each([
    {},
    { HH_CONNECTOR_API_KEY: 'test-key', ADMIN_API_KEY: 'admin-test-key' },
    { HH_CONNECTOR_BASE_URL: 'https://connector.example.test', ADMIN_API_KEY: 'admin-test-key' },
    { HH_CONNECTOR_BASE_URL: '  ', HH_CONNECTOR_API_KEY: 'test-key', ADMIN_API_KEY: 'admin-test-key' },
    { HH_CONNECTOR_BASE_URL: 'https://connector.example.test', HH_CONNECTOR_API_KEY: '  ', ADMIN_API_KEY: 'admin-test-key' },
    { HH_CONNECTOR_BASE_URL: 'https://connector.example.test', HH_CONNECTOR_API_KEY: 'test-key' },
    { HH_CONNECTOR_BASE_URL: 'https://connector.example.test', HH_CONNECTOR_API_KEY: 'test-key', ADMIN_API_KEY: '  ' },
  ])('rejects missing connection settings: %j', (env) => {
    expect(() => readCollectorConfig(env)).toThrow();
  });

  it.each([
    'not-a-url',
    'ftp://connector.example.test',
  ])('rejects invalid connector URL: %s', (url) => {
    expect(() => readCollectorConfig({ ...validEnv, HH_CONNECTOR_BASE_URL: url })).toThrow();
  });

  it.each(['0', '-1', '1.5', 'abc', '9007199254740992'])(
    'rejects invalid page limit: %s',
    (value) => {
      expect(() => readCollectorConfig({
        ...validEnv,
        COLLECTOR_MAX_PAGES_PER_RUN: value,
      })).toThrow();
    },
  );
});

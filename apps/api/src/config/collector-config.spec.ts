import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOG_MAX_ENTRIES,
  DEFAULT_LOG_MODE,
  DEFAULT_MAX_PAGES_PER_RUN,
  DEFAULT_SCHEDULER_TICK_SECONDS,
  readCollectorConfig,
} from './collector-config.service.js';

const validEnv = {
  HH_CONNECTOR_BASE_URL: 'https://connector.example.test/hh-connector/',
  HH_CONNECTOR_API_KEY: 'test-key',
  ADMIN_API_KEY: 'admin-test-key',
  NATS_URL: 'nats://localhost:4222',
};

describe('collector configuration', () => {
  it('uses the default page limit and keeps the connector URL prefix', () => {
    expect(readCollectorConfig(validEnv)).toEqual({
      hhConnectorBaseUrl: validEnv.HH_CONNECTOR_BASE_URL,
      hhConnectorApiKey: validEnv.HH_CONNECTOR_API_KEY,
      adminApiKey: validEnv.ADMIN_API_KEY,
      natsUrl: validEnv.NATS_URL,
      maxPagesPerRun: DEFAULT_MAX_PAGES_PER_RUN,
      schedulerTickSeconds: DEFAULT_SCHEDULER_TICK_SECONDS,
      logMode: DEFAULT_LOG_MODE,
      logMaxEntries: DEFAULT_LOG_MAX_ENTRIES,
    });
    expect(DEFAULT_MAX_PAGES_PER_RUN).toBe(50);
    expect(DEFAULT_SCHEDULER_TICK_SECONDS).toBe(60);
    expect(DEFAULT_LOG_MODE).toBe('basic');
    expect(DEFAULT_LOG_MAX_ENTRIES).toBe(500);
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
    {
      HH_CONNECTOR_BASE_URL: 'https://connector.example.test',
      HH_CONNECTOR_API_KEY: 'test-key',
      ADMIN_API_KEY: 'admin-test-key',
    },
  ])('rejects missing connection settings: %j', (env) => {
    expect(() => readCollectorConfig(env)).toThrow();
  });

  it.each([
    'not-a-url',
    'ftp://connector.example.test',
  ])('rejects invalid connector URL: %s', (url) => {
    expect(() => readCollectorConfig({ ...validEnv, HH_CONNECTOR_BASE_URL: url })).toThrow();
  });

  it('rejects a malformed NATS URL', () => {
    expect(() => readCollectorConfig({ ...validEnv, NATS_URL: 'not-a-url' }))
      .toThrow('NATS_URL must be a valid URL');
  });

  it.each([
    'http://nats.example.test:4222',
    'ws://nats.example.test:4222',
  ])('rejects unsupported NATS URL scheme: %s', (url) => {
    expect(() => readCollectorConfig({ ...validEnv, NATS_URL: url }))
      .toThrow('NATS_URL must use nats or tls scheme');
  });

  it.each(['nats://localhost:4222', 'tls://nats.example.test:4222'])(
    'accepts a NATS URL: %s',
    (url) => {
      expect(readCollectorConfig({ ...validEnv, NATS_URL: url }).natsUrl).toBe(url);
    },
  );

  it.each(['0', '-1', '1.5', 'abc', '9007199254740992'])(
    'rejects invalid page limit: %s',
    (value) => {
      expect(() => readCollectorConfig({
        ...validEnv,
        COLLECTOR_MAX_PAGES_PER_RUN: value,
      })).toThrow();
    },
  );

  it.each([undefined, ''])('uses the default scheduler tick for %j', (value) => {
    expect(readCollectorConfig({
      ...validEnv,
      COLLECTOR_SCHEDULER_TICK_SECONDS: value,
    }).schedulerTickSeconds).toBe(DEFAULT_SCHEDULER_TICK_SECONDS);
  });

  it('accepts a positive scheduler tick override', () => {
    expect(readCollectorConfig({
      ...validEnv,
      COLLECTOR_SCHEDULER_TICK_SECONDS: '30',
    }).schedulerTickSeconds).toBe(30);
  });

  it.each(['0', '-1', '1.5', 'abc', '9007199254740992'])(
    'rejects invalid scheduler tick: %s',
    (value) => {
      expect(() => readCollectorConfig({
        ...validEnv,
        COLLECTOR_SCHEDULER_TICK_SECONDS: value,
      })).toThrow();
    },
  );

  it.each([undefined, ''])('uses the default log mode for %j', (value) => {
    expect(readCollectorConfig({
      ...validEnv,
      COLLECTOR_LOG_MODE: value,
    }).logMode).toBe(DEFAULT_LOG_MODE);
  });

  it('accepts a full log mode override', () => {
    expect(readCollectorConfig({
      ...validEnv,
      COLLECTOR_LOG_MODE: 'full',
    }).logMode).toBe('full');
  });

  it.each(['none', 'BASIC', 'FULL'])('rejects invalid log mode: %s', (value) => {
    expect(() => readCollectorConfig({
      ...validEnv,
      COLLECTOR_LOG_MODE: value,
    })).toThrow('COLLECTOR_LOG_MODE must be basic or full');
  });

  it.each([undefined, ''])('uses the default log limit for %j', (value) => {
    expect(readCollectorConfig({
      ...validEnv,
      COLLECTOR_LOG_MAX_ENTRIES: value,
    }).logMaxEntries).toBe(DEFAULT_LOG_MAX_ENTRIES);
  });

  it('accepts a log limit override, including values above 500', () => {
    expect(readCollectorConfig({
      ...validEnv,
      COLLECTOR_LOG_MAX_ENTRIES: '1000',
    }).logMaxEntries).toBe(1000);
  });

  it.each(['0', '-1', '1.5', 'abc', '9007199254740992'])(
    'rejects invalid log limit: %s',
    (value) => {
      expect(() => readCollectorConfig({
        ...validEnv,
        COLLECTOR_LOG_MAX_ENTRIES: value,
      })).toThrow('COLLECTOR_LOG_MAX_ENTRIES must be a positive integer');
    },
  );
});

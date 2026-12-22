import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COLLECTOR_LOG_LEVEL,
  parseCollectorLogLevel,
  toNestLogLevels,
} from './log-level.js';

describe('collector log level', () => {
  it('defaults to info', () => {
    expect(parseCollectorLogLevel(undefined)).toBe('info');
    expect(parseCollectorLogLevel('')).toBe('info');
    expect(parseCollectorLogLevel('  ')).toBe('info');
    expect(DEFAULT_COLLECTOR_LOG_LEVEL).toBe('info');
  });

  it.each(['error', 'warn', 'info', 'debug', 'verbose'] as const)(
    'accepts %s',
    (level) => {
      expect(parseCollectorLogLevel(level)).toBe(level);
      expect(parseCollectorLogLevel(` ${level} `)).toBe(level);
    },
  );

  it('maps collector levels to Nest levels', () => {
    expect(toNestLogLevels('error')).toEqual(['error', 'fatal']);
    expect(toNestLogLevels('warn')).toEqual(['error', 'warn', 'fatal']);
    expect(toNestLogLevels('info')).toEqual(['error', 'warn', 'log', 'fatal']);
    expect(toNestLogLevels('debug')).toEqual([
      'error',
      'warn',
      'log',
      'debug',
      'fatal',
    ]);
    expect(toNestLogLevels('verbose')).toEqual([
      'error',
      'warn',
      'log',
      'debug',
      'verbose',
      'fatal',
    ]);
  });

  it.each(['trace', 'INFO', '0'])('rejects invalid level %s', (level) => {
    expect(() => parseCollectorLogLevel(level))
      .toThrow('COLLECTOR_LOG_LEVEL must be one of error, warn, info, debug, verbose');
  });
});

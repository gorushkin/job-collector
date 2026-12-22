import type { LogLevel } from '@nestjs/common';

export const COLLECTOR_LOG_LEVELS = [
  'error',
  'warn',
  'info',
  'debug',
  'verbose',
] as const;

export type CollectorLogLevel = (typeof COLLECTOR_LOG_LEVELS)[number];

export const DEFAULT_COLLECTOR_LOG_LEVEL: CollectorLogLevel = 'info';

const NEST_LOG_LEVELS: Record<CollectorLogLevel, LogLevel[]> = {
  error: ['error', 'fatal'],
  warn: ['error', 'warn', 'fatal'],
  info: ['error', 'warn', 'log', 'fatal'],
  debug: ['error', 'warn', 'log', 'debug', 'fatal'],
  verbose: ['error', 'warn', 'log', 'debug', 'verbose', 'fatal'],
};

export function parseCollectorLogLevel(
  value: string | undefined,
): CollectorLogLevel {
  const normalized = value?.trim();
  if (normalized === undefined || normalized === '') {
    return DEFAULT_COLLECTOR_LOG_LEVEL;
  }
  if ((COLLECTOR_LOG_LEVELS as readonly string[]).includes(normalized)) {
    return normalized as CollectorLogLevel;
  }
  throw new Error(
    `COLLECTOR_LOG_LEVEL must be one of ${COLLECTOR_LOG_LEVELS.join(', ')}`,
  );
}

export function toNestLogLevels(level: CollectorLogLevel): LogLevel[] {
  return [...NEST_LOG_LEVELS[level]];
}

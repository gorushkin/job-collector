import { currentLogContext } from './log-context.js';

export type LogEventLevel = 'log' | 'warn' | 'error' | 'debug';

export interface LoggerLike {
  log(message: unknown, ...optionalParams: unknown[]): unknown;
  warn(message: unknown, ...optionalParams: unknown[]): unknown;
  error(message: unknown, ...optionalParams: unknown[]): unknown;
  debug(message: unknown, ...optionalParams: unknown[]): unknown;
}

function normalizeError(error: unknown): Error | undefined {
  if (error === undefined) {
    return undefined;
  }
  if (error instanceof Error) {
    return error;
  }
  return new Error(String(error));
}

export function logEvent(
  logger: LoggerLike,
  level: LogEventLevel,
  message: string,
  event: string,
  fields: Record<string, unknown> = {},
  error?: unknown,
): void {
  const params = { ...currentLogContext(), event, ...fields };
  const normalized = normalizeError(error);
  if (level === 'error') {
    if (normalized === undefined) {
      logger.error(message, params);
    } else {
      logger.error(message, normalized, params);
    }
    return;
  }
  if (normalized === undefined) {
    logger[level](message, params);
    return;
  }
  logger[level](message, normalized, params);
}

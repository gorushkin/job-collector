import { ConsoleLogger } from '@nestjs/common';
import { parseCollectorLogLevel, toNestLogLevels } from './log-level.js';

export const REDACTED_LOG_KEYS = [
  'authorization',
  'apiKey',
  'api_key',
  'password',
  'secret',
  'token',
  'cookie',
] as const;

export function createCollectorLogger(
  env: NodeJS.ProcessEnv = process.env,
): ConsoleLogger {
  const level = parseCollectorLogLevel(env.COLLECTOR_LOG_LEVEL);
  return new ConsoleLogger({
    json: true,
    flattenParams: true,
    logLevels: toNestLogLevels(level),
    redact: [...REDACTED_LOG_KEYS],
  });
}

import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { RequestHandler, Response } from 'express';
import { summarizeHttpResponse } from './http-response-summary.js';
import { runWithLogContext } from './log-context.js';
import { logEvent, type LoggerLike } from './log-event.js';

function isLoggedPath(path: string): boolean {
  return path === '/health' || path === '/api' || path.startsWith('/api/');
}

function requestLogLevel(
  method: string,
  statusCode: number,
): 'log' | 'warn' | 'error' | 'debug' {
  if (statusCode >= 500) {
    return 'error';
  }
  if (statusCode >= 400) {
    return 'warn';
  }
  return method === 'GET' || method === 'HEAD' ? 'debug' : 'log';
}

export function createHttpRequestLoggingMiddleware(
  logger: LoggerLike = new Logger('HttpRequestLogging'),
): RequestHandler {
  return (request, response, next) => {
    if (!isLoggedPath(request.path)) {
      next();
      return;
    }

    const requestId = randomUUID();
    const startedAt = performance.now();
    let summary: Record<string, unknown> = {};
    let logged = false;

    const sendJson = response.json.bind(response);
    response.json = ((body?: unknown) => {
      summary = summarizeHttpResponse(body);
      return sendJson(body);
    }) as Response['json'];

    const logCompletion = (): void => {
      if (logged) {
        return;
      }
      logged = true;
      const statusCode = response.statusCode;
      logEvent(
        logger,
        requestLogLevel(request.method, statusCode),
        'HTTP request completed',
        'http.request.completed',
        {
          requestId,
          method: request.method,
          path: request.path,
          statusCode,
          durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
          ...summary,
        },
      );
    };

    response.once('finish', logCompletion);
    runWithLogContext({ requestId }, () => next());
  };
}

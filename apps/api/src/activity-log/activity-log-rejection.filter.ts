import { ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request } from 'express';
import type { ActivityLogOperation } from './activity-log.types.js';
import { ActivityLogService } from './activity-log.service.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOGGED_STATUSES = new Set([400, 404, 409]);

type MutationRoute = {
  method: 'POST' | 'PATCH' | 'DELETE';
  pattern: RegExp;
  operation: ActivityLogOperation;
};

const MUTATION_ROUTES: MutationRoute[] = [
  { method: 'POST', pattern: /^\/api\/v1\/searches$/, operation: 'create' },
  { method: 'PATCH', pattern: /^\/api\/v1\/searches\/([^/]+)$/, operation: 'update' },
  { method: 'DELETE', pattern: /^\/api\/v1\/searches\/([^/]+)$/, operation: 'delete' },
  { method: 'POST', pattern: /^\/api\/v1\/searches\/([^/]+)\/runs$/, operation: 'start_run' },
];

function readErrorCode(exception: HttpException): string | null {
  const response = exception.getResponse();
  if (typeof response !== 'object' || response === null || !('errorCode' in response)) {
    return null;
  }
  const { errorCode } = response as { errorCode?: unknown };
  return typeof errorCode === 'string' ? errorCode : null;
}

@Catch(HttpException)
export class ActivityLogRejectionFilter extends BaseExceptionFilter {
  constructor(private readonly activityLog: ActivityLogService) {
    super();
  }

  catch(exception: HttpException, host: ArgumentsHost): void {
    this.recordRejection(exception, host);
    super.catch(exception, host);
  }

  private recordRejection(exception: HttpException, host: ArgumentsHost): void {
    if (this.activityLog.mode !== 'full') {
      return;
    }

    const httpStatus = exception.getStatus();
    if (!LOGGED_STATUSES.has(httpStatus)) {
      return;
    }

    const request = host.switchToHttp().getRequest<Request>();
    const route = MUTATION_ROUTES.find((candidate) => (
      candidate.method === request.method && candidate.pattern.test(request.path)
    ));
    if (!route) {
      return;
    }

    const rawSearchId = route.pattern.exec(request.path)?.[1] ?? null;
    const searchId = rawSearchId !== null && UUID_PATTERN.test(rawSearchId)
      ? rawSearchId
      : null;

    this.activityLog.record({
      type: route.operation === 'start_run'
        ? 'run.start_rejected'
        : 'search.mutation_rejected',
      searchId,
      searchName: null,
      operation: route.operation,
      httpStatus,
      errorCode: readErrorCode(exception),
    });
  }
}

import { describe, expect, it, vi } from 'vitest';
import { currentLogContext, runWithLogContext } from './log-context.js';
import { logEvent, type LoggerLike } from './log-event.js';

function fakeLogger() {
  return {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } satisfies Record<keyof LoggerLike, unknown>;
}

describe('log context', () => {
  it('is empty outside an explicit context', () => {
    expect(currentLogContext()).toEqual({});
  });

  it('merges nested contexts and propagates through promises', async () => {
    await runWithLogContext({ requestId: 'request-1' }, async () => {
      expect(currentLogContext()).toEqual({ requestId: 'request-1' });
      await runWithLogContext({ runId: 'run-1', searchId: 'search-1' }, async () => {
        await Promise.resolve();
        expect(currentLogContext()).toEqual({
          requestId: 'request-1',
          runId: 'run-1',
          searchId: 'search-1',
        });
      });
      expect(currentLogContext()).toEqual({ requestId: 'request-1' });
    });
  });

  it('adds context and event fields to structured logs', () => {
    const logger = fakeLogger();
    runWithLogContext({ requestId: 'request-1' }, () => {
      logEvent(logger, 'log', 'Request done', 'http.request.completed', { statusCode: 200 });
    });
    expect(logger.log).toHaveBeenCalledWith('Request done', {
      requestId: 'request-1',
      event: 'http.request.completed',
      statusCode: 200,
    });
  });

  it('passes an Error object to the error logger', () => {
    const logger = fakeLogger();
    const error = new Error('boom');
    logEvent(logger, 'error', 'Failed', 'test.failed', { runId: 'run-1' }, error);
    expect(logger.error).toHaveBeenCalledWith('Failed', error, {
      event: 'test.failed',
      runId: 'run-1',
    });
  });
});

import { describe, expect, it, vi } from 'vitest';
import { RepeatedFailureLogger } from './repeated-failure-logger.js';

function fakeLogger() {
  return {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
}

describe('repeated failure logger', () => {
  it('logs the first failure immediately', () => {
    const logger = fakeLogger();
    const failures = new RepeatedFailureLogger(logger, {
      failureEvent: 'test.failed',
      recoveryEvent: 'test.recovered',
      now: () => 0,
    });

    failures.reportFailure('operation', 'Failed', { searchId: 'search-1' }, new Error('boom'));

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0]?.[1]).toBeInstanceOf(Error);
    expect(logger.error.mock.calls[0]?.[2]).toMatchObject({
      event: 'test.failed',
      searchId: 'search-1',
    });
  });

  it('suppresses repeated failures and reports the suppressed count after five minutes', () => {
    const logger = fakeLogger();
    let now = 0;
    const failures = new RepeatedFailureLogger(logger, {
      failureEvent: 'test.failed',
      recoveryEvent: 'test.recovered',
      now: () => now,
    });

    failures.reportFailure('operation', 'Failed', { attempt: 1 });
    now = 1000;
    failures.reportFailure('operation', 'Failed', { attempt: 2 });
    now = 2000;
    failures.reportFailure('operation', 'Failed', { attempt: 3 });
    expect(logger.error).toHaveBeenCalledTimes(1);

    now = 5 * 60_000;
    failures.reportFailure('operation', 'Failed', { attempt: 4 });

    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.error.mock.calls[1]?.[1]).toMatchObject({
      event: 'test.failed',
      attempt: 4,
      suppressedCount: 2,
    });
  });

  it('logs one recovery with the total suppressed count and resets the state', () => {
    const logger = fakeLogger();
    let now = 0;
    const failures = new RepeatedFailureLogger(logger, {
      failureEvent: 'test.failed',
      recoveryEvent: 'test.recovered',
      now: () => now,
    });

    failures.reportFailure('operation', 'Failed');
    now = 1000;
    failures.reportFailure('operation', 'Failed');
    now = 2000;
    failures.reportFailure('operation', 'Failed');
    failures.reportSuccess('operation', 'Recovered', { detail: 'ok' });
    failures.reportSuccess('operation', 'Recovered');

    expect(logger.log).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith('Recovered', {
      event: 'test.recovered',
      detail: 'ok',
      suppressedCount: 2,
    });
  });

  it('keeps independent failure keys', () => {
    const logger = fakeLogger();
    let now = 0;
    const failures = new RepeatedFailureLogger(logger, {
      failureEvent: 'test.failed',
      recoveryEvent: 'test.recovered',
      now: () => now,
    });

    failures.reportFailure('first', 'Failed first');
    failures.reportFailure('second', 'Failed second');
    now = 1000;
    failures.reportFailure('first', 'Failed first again');

    expect(logger.error).toHaveBeenCalledTimes(2);
  });
});

import { logEvent, type LoggerLike } from './log-event.js';

export const REPEATED_FAILURE_INTERVAL_MS = 5 * 60_000;

export interface RepeatedFailureLoggerOptions {
  failureEvent: string;
  recoveryEvent: string;
  intervalMs?: number;
  now?: () => number;
  failureLevel?: 'error' | 'warn';
}

interface FailureState {
  lastLoggedAt: number;
  suppressedSinceLastLog: number;
  totalSuppressed: number;
}

export class RepeatedFailureLogger {
  private readonly failures = new Map<string, FailureState>();
  private readonly intervalMs: number;
  private readonly now: () => number;
  private readonly failureLevel: 'error' | 'warn';

  constructor(
    private readonly logger: LoggerLike,
    private readonly options: RepeatedFailureLoggerOptions,
  ) {
    this.intervalMs = options.intervalMs ?? REPEATED_FAILURE_INTERVAL_MS;
    this.now = options.now ?? Date.now;
    this.failureLevel = options.failureLevel ?? 'error';
  }

  reportFailure(
    key: string,
    message: string,
    fields: Record<string, unknown> = {},
    error?: unknown,
  ): void {
    const now = this.now();
    const state = this.failures.get(key);
    if (!state) {
      logEvent(
        this.logger,
        this.failureLevel,
        message,
        this.options.failureEvent,
        fields,
        error,
      );
      this.failures.set(key, {
        lastLoggedAt: now,
        suppressedSinceLastLog: 0,
        totalSuppressed: 0,
      });
      return;
    }

    if (now - state.lastLoggedAt < this.intervalMs) {
      state.suppressedSinceLastLog += 1;
      return;
    }

    const suppressedCount = state.suppressedSinceLastLog;
    state.totalSuppressed += suppressedCount;
    state.suppressedSinceLastLog = 0;
    state.lastLoggedAt = now;
    logEvent(
      this.logger,
      this.failureLevel,
      message,
      this.options.failureEvent,
      { ...fields, suppressedCount },
      error,
    );
  }

  reportSuccess(
    key: string,
    message: string,
    fields: Record<string, unknown> = {},
  ): void {
    const state = this.failures.get(key);
    if (!state) {
      return;
    }
    this.failures.delete(key);
    logEvent(
      this.logger,
      'log',
      message,
      this.options.recoveryEvent,
      {
        ...fields,
        suppressedCount: state.totalSuppressed + state.suppressedSinceLastLog,
      },
    );
  }
}

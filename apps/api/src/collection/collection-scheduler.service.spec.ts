import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectorConfigService } from '../config/collector-config.service.js';
import type { CollectionRun } from '../db/schema.js';
import type { SearchesService, SearchWithLastRun } from '../searches/searches.service.js';
import { CollectionSchedulerService } from './collection-scheduler.service.js';
import type { CollectionService } from './collection.service.js';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function search(overrides: Partial<SearchWithLastRun> = {}): SearchWithLastRun {
  return {
    id: randomUUID(),
    name: 'Scheduled search',
    description: null,
    enabled: true,
    intervalSeconds: 60,
    filters: { text: 'TypeScript', search_field: [], experience: [], work_format: [] },
    createdAt: NOW,
    updatedAt: NOW,
    lastRun: null,
    ...overrides,
  };
}

function run(overrides: Partial<CollectionRun> = {}): CollectionRun {
  return {
    id: randomUUID(),
    searchId: randomUUID(),
    trigger: 'manual',
    status: 'success',
    startedAt: NOW,
    finishedAt: NOW,
    fetchedCount: 0,
    insertedCount: 0,
    updatedCount: 0,
    unchangedCount: 0,
    pagesFetched: 0,
    error: null,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('CollectionSchedulerService', () => {
  let scheduler: CollectionSchedulerService;
  const listEnabledWithLastRun = vi.fn<() => Promise<SearchWithLastRun[]>>();
  const startScheduledRun = vi.fn<(searchId: string) => Promise<CollectionRun | null>>();
  let loggerError: ReturnType<typeof vi.spyOn>;
  let loggerLog: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    listEnabledWithLastRun.mockReset().mockResolvedValue([]);
    startScheduledRun.mockReset().mockResolvedValue(null);
    loggerError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    loggerLog = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const searchesService = { listEnabledWithLastRun } as unknown as SearchesService;
    const collectionService = { startScheduledRun } as unknown as CollectionService;
    const configService = {
      config: { schedulerTickSeconds: 60 },
    } as unknown as CollectorConfigService;
    scheduler = new CollectionSchedulerService(
      searchesService,
      collectionService,
      configService,
    );
  });

  afterEach(() => {
    scheduler.onApplicationShutdown();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function flushMicrotasks(): Promise<void> {
    for (let index = 0; index < 5; index += 1) {
      await Promise.resolve();
    }
  }

  describe('tick rules', () => {
    it('starts an enabled search that has no runs', async () => {
      const dueSearch = search();
      listEnabledWithLastRun.mockResolvedValue([dueSearch]);

      await scheduler.runTick();

      expect(startScheduledRun).toHaveBeenCalledTimes(1);
      expect(startScheduledRun).toHaveBeenCalledWith(dueSearch.id);
    });

    it('starts a search when the interval since the last start has elapsed', async () => {
      const dueSearch = search({
        intervalSeconds: 60,
        lastRun: run({ startedAt: new Date(NOW.getTime() - 60_000) }),
      });
      listEnabledWithLastRun.mockResolvedValue([dueSearch]);

      await scheduler.runTick();

      expect(startScheduledRun).toHaveBeenCalledWith(dueSearch.id);
    });

    it('skips a search before its interval elapses', async () => {
      const recentSearch = search({
        intervalSeconds: 60,
        lastRun: run({ startedAt: new Date(NOW.getTime() - 59_999) }),
      });
      listEnabledWithLastRun.mockResolvedValue([recentSearch]);

      await scheduler.runTick();

      expect(startScheduledRun).not.toHaveBeenCalled();
    });

    it('skips a search whose last run is still running even when overdue', async () => {
      const activeSearch = search({
        intervalSeconds: 60,
        lastRun: run({
          startedAt: new Date(NOW.getTime() - 360_000),
          status: 'running',
          finishedAt: null,
        }),
      });
      listEnabledWithLastRun.mockResolvedValue([activeSearch]);

      await scheduler.runTick();

      expect(startScheduledRun).not.toHaveBeenCalled();
    });

    it('counts a recent manual run toward the interval', async () => {
      const manualSearch = search({
        intervalSeconds: 60,
        lastRun: run({
          trigger: 'manual',
          startedAt: new Date(NOW.getTime() - 30_000),
        }),
      });
      listEnabledWithLastRun.mockResolvedValue([manualSearch]);

      await scheduler.runTick();

      expect(startScheduledRun).not.toHaveBeenCalled();
    });

    it('skips a disabled search even without runs', async () => {
      listEnabledWithLastRun.mockResolvedValue([search({ enabled: false })]);

      await scheduler.runTick();

      expect(startScheduledRun).not.toHaveBeenCalled();
    });

    it('starts a severely overdue search only once per tick', async () => {
      const overdueSearch = search({
        intervalSeconds: 60,
        lastRun: run({ startedAt: new Date(NOW.getTime() - 600_000) }),
      });
      listEnabledWithLastRun.mockResolvedValue([overdueSearch]);

      await scheduler.runTick();

      expect(startScheduledRun).toHaveBeenCalledTimes(1);
    });

    it('continues with other searches when starting one fails', async () => {
      const first = search();
      const second = search();
      listEnabledWithLastRun.mockResolvedValue([first, second]);
      startScheduledRun
        .mockRejectedValueOnce(new Error('start failed'))
        .mockResolvedValueOnce(null);

      await expect(scheduler.runTick()).resolves.toBeUndefined();

      expect(startScheduledRun).toHaveBeenCalledTimes(2);
      expect(loggerError).toHaveBeenCalled();
    });

    it('logs a read failure and continues on the next tick', async () => {
      listEnabledWithLastRun
        .mockRejectedValueOnce(new Error('database unavailable'))
        .mockResolvedValueOnce([]);

      await expect(scheduler.runTick()).resolves.toBeUndefined();
      await expect(scheduler.runTick()).resolves.toBeUndefined();

      expect(listEnabledWithLastRun).toHaveBeenCalledTimes(2);
      expect(loggerError).toHaveBeenCalled();
    });

    it('suppresses repeated tick failures and logs one recovery', async () => {
      listEnabledWithLastRun.mockRejectedValue(new Error('database unavailable'));

      await scheduler.runTick();
      vi.setSystemTime(new Date(NOW.getTime() + 60_000));
      await scheduler.runTick();
      expect(loggerError).toHaveBeenCalledTimes(1);

      vi.setSystemTime(new Date(NOW.getTime() + 5 * 60_000));
      await scheduler.runTick();
      expect(loggerError).toHaveBeenCalledTimes(2);
      expect(loggerError.mock.calls[1]?.[2]).toMatchObject({
        event: 'collection.scheduler.failed',
        suppressedCount: 1,
      });

      listEnabledWithLastRun.mockResolvedValue([]);
      await scheduler.runTick();
      expect(loggerLog).toHaveBeenCalledWith(
        'Scheduled collection recovered',
        expect.objectContaining({
          event: 'collection.scheduler.recovered',
          suppressedCount: 1,
        }),
      );
    });
  });

  describe('timer loop', () => {
    it('does not check immediately on bootstrap and waits for the tick period', async () => {
      scheduler.onApplicationBootstrap();

      expect(listEnabledWithLastRun).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(59_999);
      expect(listEnabledWithLastRun).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(listEnabledWithLastRun).toHaveBeenCalledTimes(1);
    });

    it('does not overlap checks and schedules the next one after completion', async () => {
      const pending = deferred<SearchWithLastRun[]>();
      listEnabledWithLastRun
        .mockReturnValueOnce(pending.promise)
        .mockResolvedValueOnce([]);
      scheduler.onApplicationBootstrap();

      await vi.advanceTimersByTimeAsync(60_000);
      expect(listEnabledWithLastRun).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(120_000);
      expect(listEnabledWithLastRun).toHaveBeenCalledTimes(1);

      pending.resolve([]);
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(listEnabledWithLastRun).toHaveBeenCalledTimes(2);
    });

    it('keeps ticking after a failed check', async () => {
      listEnabledWithLastRun
        .mockRejectedValueOnce(new Error('database unavailable'))
        .mockResolvedValueOnce([]);
      scheduler.onApplicationBootstrap();

      await vi.advanceTimersByTimeAsync(60_000);
      expect(loggerError).toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(60_000);
      expect(listEnabledWithLastRun).toHaveBeenCalledTimes(2);
    });

    it('clears its timer on shutdown', async () => {
      scheduler.onApplicationBootstrap();
      scheduler.onApplicationShutdown();

      await vi.advanceTimersByTimeAsync(120_000);

      expect(listEnabledWithLastRun).not.toHaveBeenCalled();
    });
  });
});

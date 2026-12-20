import { describe, expect, it } from 'vitest';
import type { CollectorConfigService } from '../config/collector-config.service.js';
import { ActivityLogService } from './activity-log.service.js';
import type { ActivityLogEvent, LogMode } from './activity-log.types.js';

function createService(logMode: LogMode = 'basic', logMaxEntries = 2): ActivityLogService {
  return new ActivityLogService({
    config: { logMode, logMaxEntries },
  } as unknown as CollectorConfigService);
}

function created(searchId: string, searchName = 'Frontend'): ActivityLogEvent {
  return { type: 'search.created', searchId, searchName };
}

describe('ActivityLogService', () => {
  it('starts empty and reports the configured mode and limit', () => {
    const service = createService('full', 10);

    expect(service.mode).toBe('full');
    expect(service.maxEntries).toBe(10);
    expect(service.snapshot()).toEqual({ mode: 'full', maxEntries: 10, entries: [] });
  });

  it('returns entries from newest to oldest with unique increasing ids', () => {
    const service = createService('basic', 10);
    service.record(created('first', 'First'));
    service.record(created('second', 'Second'));
    service.record(created('third', 'Third'));

    const entries = service.snapshot().entries;

    expect(entries.map((entry) => entry.searchId)).toEqual(['third', 'second', 'first']);
    expect(entries.map((entry) => entry.id)).toEqual([3, 2, 1]);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(3);
    expect(entries.every((entry) => !Number.isNaN(Date.parse(entry.occurredAt)))).toBe(true);
  });

  it('evicts the oldest entries when the limit is reached', () => {
    const service = createService('basic', 2);
    service.record(created('first'));
    service.record(created('second'));
    service.record(created('third'));

    expect(service.snapshot()).toMatchObject({
      mode: 'basic',
      maxEntries: 2,
      entries: [
        { id: 3, searchId: 'third' },
        { id: 2, searchId: 'second' },
      ],
    });
    expect(service.snapshot().entries).toHaveLength(2);
  });

  it('keeps event details when the buffer wraps around', () => {
    const service = createService('full', 2);
    service.record({
      type: 'search.status_changed',
      searchId: 'search-id',
      searchName: 'Frontend',
      enabledBefore: false,
      enabledAfter: true,
    });
    service.record(created('other'));
    service.record({
      type: 'run.finished',
      searchId: 'search-id',
      searchName: 'Frontend',
      trigger: 'manual',
      status: 'partial',
      fetchedCount: 10,
      insertedCount: 3,
      updatedCount: 2,
      unchangedCount: 5,
      error: 'PAGE_LIMIT_REACHED',
    });

    expect(service.snapshot().entries).toEqual([
      expect.objectContaining({
        type: 'run.finished',
        status: 'partial',
        fetchedCount: 10,
        error: 'PAGE_LIMIT_REACHED',
      }),
      expect.objectContaining({ type: 'search.created', searchId: 'other' }),
    ]);
  });
});

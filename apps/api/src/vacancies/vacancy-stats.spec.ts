import { describe, expect, it } from 'vitest';
import {
  buildVacancyStats,
  VACANCY_STATS_WINDOW_KEYS,
  VACANCY_STATS_WINDOWS,
  type VacancyStatsAggregates,
} from './vacancy-stats.js';

const now = new Date('2026-12-21T10:29:00.000Z');

function aggregates(
  overrides: Partial<VacancyStatsAggregates> = {},
): VacancyStatsAggregates {
  return {
    added1hTotal: 0,
    added1hRemote: 0,
    updated1hTotal: 0,
    updated1hRemote: 0,
    added6hTotal: 0,
    added6hRemote: 0,
    updated6hTotal: 0,
    updated6hRemote: 0,
    added24hTotal: 0,
    added24hRemote: 0,
    updated24hTotal: 0,
    updated24hRemote: 0,
    ...overrides,
  };
}

describe('vacancy stats response', () => {
  it('defines the three rolling windows in the fixed order', () => {
    expect(VACANCY_STATS_WINDOW_KEYS).toEqual(['1h', '6h', '24h']);
    expect(VACANCY_STATS_WINDOWS.map(({ key }) => key)).toEqual(['1h', '6h', '24h']);
    expect(VACANCY_STATS_WINDOWS.map(({ durationMs }) => durationMs)).toEqual([
      60 * 60_000,
      6 * 60 * 60_000,
      24 * 60 * 60_000,
    ]);
  });

  it('maps aggregate counts to windows and computes nonRemote as the remainder', () => {
    const stats = buildVacancyStats(now, aggregates({
      added1hTotal: 12,
      added1hRemote: 5,
      updated1hTotal: 3,
      updated1hRemote: 1,
      added6hTotal: 40,
      added6hRemote: 15,
      updated6hTotal: 15,
      updated6hRemote: 6,
      added24hTotal: 120,
      added24hRemote: 50,
      updated24hTotal: 60,
      updated24hRemote: 20,
    }));

    expect(stats).toEqual({
      generatedAt: '2026-12-21T10:29:00.000Z',
      windows: [
        {
          window: '1h',
          added: { total: 12, remote: 5, nonRemote: 7 },
          updated: { total: 3, remote: 1, nonRemote: 2 },
        },
        {
          window: '6h',
          added: { total: 40, remote: 15, nonRemote: 25 },
          updated: { total: 15, remote: 6, nonRemote: 9 },
        },
        {
          window: '24h',
          added: { total: 120, remote: 50, nonRemote: 70 },
          updated: { total: 60, remote: 20, nonRemote: 40 },
        },
      ],
    });
  });

  it('returns zero buckets for an empty catalog', () => {
    const stats = buildVacancyStats(now, aggregates());

    expect(stats.windows).toHaveLength(3);
    for (const window of stats.windows) {
      expect(window.added).toEqual({ total: 0, remote: 0, nonRemote: 0 });
      expect(window.updated).toEqual({ total: 0, remote: 0, nonRemote: 0 });
    }
  });

  it('keeps total equal to remote plus nonRemote', () => {
    const stats = buildVacancyStats(now, aggregates({
      added1hTotal: 7,
      added1hRemote: 2,
      updated24hTotal: 5,
      updated24hRemote: 4,
    }));

    for (const window of stats.windows) {
      for (const bucket of [window.added, window.updated]) {
        expect(bucket.total).toBe(bucket.remote + bucket.nonRemote);
      }
    }
  });
});

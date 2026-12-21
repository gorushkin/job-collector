import { describe, expect, it } from 'vitest';
import { getVacancyNovelty } from './vacancy-novelty.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;

const publishedAt = new Date('2026-01-01T00:00:00.000Z');

function dates(
  difference: number | null,
  overrides: Partial<{ publishedAt: Date | null; lastChangedAt: Date | null }> = {},
) {
  return {
    publishedAt,
    lastChangedAt: difference === null
      ? null
      : new Date(publishedAt.getTime() + difference),
    ...overrides,
  };
}

describe('getVacancyNovelty', () => {
  it.each([
    ['no difference', 0, 'H'],
    ['59 minutes 59 seconds', HOUR - 1_000, 'H'],
    ['exactly 1 hour', HOUR, 'D'],
    ['23 hours 59 minutes', DAY - MINUTE, 'D'],
    ['exactly 1 day', DAY, 'W'],
    ['6 days 23 hours', WEEK - HOUR, 'W'],
    ['exactly 7 days', WEEK, 'M'],
    ['29 days 23 hours', MONTH - HOUR, 'M'],
    ['exactly 30 days', MONTH, null],
    ['31 days', 31 * DAY, null],
  ])('maps %s to the expected novelty', (_label, difference, expected) => {
    expect(getVacancyNovelty(dates(difference))).toBe(expected);
  });

  it('returns null when either date is missing', () => {
    expect(getVacancyNovelty(dates(DAY, { publishedAt: null }))).toBeNull();
    expect(getVacancyNovelty(dates(null))).toBeNull();
  });

  it('returns null when the change is earlier than the publication', () => {
    expect(getVacancyNovelty(dates(-MINUTE))).toBeNull();
  });

  it('uses only publishedAt and lastChangedAt', () => {
    const lastChangedAt = new Date(publishedAt.getTime() + 10 * DAY);
    const input = {
      publishedAt,
      lastChangedAt,
      sourceCreatedAt: new Date(lastChangedAt.getTime() - 30 * MINUTE),
      status: 'c5min',
    };
    expect(getVacancyNovelty(input)).toBe('M');
  });
});

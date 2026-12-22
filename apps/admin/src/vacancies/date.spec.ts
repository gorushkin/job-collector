import { describe, expect, it } from 'vitest';
import { formatVacancyDate, formatVacancyDateTime, formatVacancyElapsed } from './date';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function localDate(
  year: number,
  monthIndex: number,
  day: number,
  hours = 0,
  minutes = 0,
): string {
  return new Date(year, monthIndex, day, hours, minutes).toISOString();
}

function ago(now: Date, milliseconds: number): string {
  return new Date(now.getTime() - milliseconds).toISOString();
}

describe('formatVacancyDate', () => {
  const now = new Date(2026, 11, 20, 12, 0);

  it('returns null for a missing or invalid date', () => {
    expect(formatVacancyDate(null, now)).toBeNull();
    expect(formatVacancyDate('not-a-date', now)).toBeNull();
  });

  it('shows only the time for the current local calendar day', () => {
    expect(formatVacancyDate(localDate(2026, 11, 20, 10, 5), now)).toBe('10:05');
    expect(formatVacancyDate(localDate(2026, 11, 20, 0, 0), now)).toBe('00:00');
  });

  it('shows dd/mm/yy without time for other days', () => {
    expect(formatVacancyDate(localDate(2026, 0, 2, 15, 4), now)).toBe('02/01/26');
    expect(formatVacancyDate(localDate(2005, 8, 9, 23, 59), now)).toBe('09/09/05');
  });
});

describe('formatVacancyDateTime', () => {
  it('returns null for a missing or invalid date', () => {
    expect(formatVacancyDateTime(null)).toBeNull();
    expect(formatVacancyDateTime('not-a-date')).toBeNull();
  });

  it('shows the local date and time', () => {
    expect(formatVacancyDateTime(localDate(2026, 11, 20, 10, 5)))
      .toBe('20/12/26 10:05');
    expect(formatVacancyDateTime(localDate(2005, 8, 9, 23, 59)))
      .toBe('09/09/05 23:59');
    expect(formatVacancyDateTime(localDate(2026, 0, 2, 0, 0)))
      .toBe('02/01/26 00:00');
  });
});

describe('formatVacancyElapsed', () => {
  const now = new Date(2026, 11, 20, 12, 0);

  it('uses sourceCreatedAt for new vacancies even when lastChangedAt is later', () => {
    expect(formatVacancyElapsed('c5min', {
      sourceCreatedAt: ago(now, 5 * MINUTE_MS),
      lastChangedAt: ago(now, MINUTE_MS),
    }, now)).toBe('5 мин');
  });

  it('uses lastChangedAt for updated vacancies', () => {
    expect(formatVacancyElapsed('u1h', {
      sourceCreatedAt: ago(now, 5 * DAY_MS),
      lastChangedAt: ago(now, 10 * MINUTE_MS),
    }, now)).toBe('10 мин');
  });

  it('uses the most recent date for old vacancies', () => {
    expect(formatVacancyElapsed('old', {
      sourceCreatedAt: ago(now, 5 * DAY_MS),
      lastChangedAt: ago(now, 2 * DAY_MS),
    }, now)).toBe('2 д');
    expect(formatVacancyElapsed('old', {
      sourceCreatedAt: ago(now, 2 * DAY_MS),
      lastChangedAt: ago(now, 5 * DAY_MS),
    }, now)).toBe('2 д');
  });

  it('uses the remaining date for old vacancies with one missing date', () => {
    expect(formatVacancyElapsed('old', {
      sourceCreatedAt: ago(now, 3 * DAY_MS),
      lastChangedAt: null,
    }, now)).toBe('3 д');
    expect(formatVacancyElapsed('old', {
      sourceCreatedAt: null,
      lastChangedAt: ago(now, 3 * DAY_MS),
    }, now)).toBe('3 д');
  });

  it('returns null for unknown vacancies or a missing base date', () => {
    expect(formatVacancyElapsed('unknown', {
      sourceCreatedAt: null,
      lastChangedAt: null,
    }, now)).toBeNull();
    expect(formatVacancyElapsed('c5min', {
      sourceCreatedAt: null,
      lastChangedAt: ago(now, MINUTE_MS),
    }, now)).toBeNull();
  });

  it('shows "меньше минуты" for less than a minute and future dates', () => {
    expect(formatVacancyElapsed('u5min', {
      sourceCreatedAt: ago(now, HOUR_MS),
      lastChangedAt: ago(now, 30_000),
    }, now)).toBe('меньше минуты');
    expect(formatVacancyElapsed('c5min', {
      sourceCreatedAt: ago(now, -5 * MINUTE_MS),
      lastChangedAt: null,
    }, now)).toBe('меньше минуты');
  });

  it('formats the largest unit', () => {
    const cases: Array<{ milliseconds: number; expected: string }> = [
      { milliseconds: 5 * MINUTE_MS, expected: '5 мин' },
      { milliseconds: 3 * HOUR_MS, expected: '3 ч' },
      { milliseconds: 2 * DAY_MS, expected: '2 д' },
      { milliseconds: 3 * 30 * DAY_MS, expected: '3 мес' },
      { milliseconds: 2 * 365 * DAY_MS, expected: '2 г' },
    ];

    for (const { milliseconds, expected } of cases) {
      expect(formatVacancyElapsed('old', {
        sourceCreatedAt: ago(now, milliseconds),
        lastChangedAt: null,
      }, now)).toBe(expected);
    }
  });

  it('respects unit boundaries', () => {
    const cases: Array<{ milliseconds: number; expected: string }> = [
      { milliseconds: 59 * MINUTE_MS, expected: '59 мин' },
      { milliseconds: 60 * MINUTE_MS, expected: '1 ч' },
      { milliseconds: 23 * HOUR_MS, expected: '23 ч' },
      { milliseconds: DAY_MS, expected: '1 д' },
      { milliseconds: 29 * DAY_MS, expected: '29 д' },
      { milliseconds: 30 * DAY_MS, expected: '1 мес' },
      { milliseconds: 364 * DAY_MS, expected: '12 мес' },
      { milliseconds: 365 * DAY_MS, expected: '1 г' },
    ];

    for (const { milliseconds, expected } of cases) {
      expect(formatVacancyElapsed('old', {
        sourceCreatedAt: ago(now, milliseconds),
        lastChangedAt: null,
      }, now)).toBe(expected);
    }
  });
});

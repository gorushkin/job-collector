import { describe, expect, it } from 'vitest';
import { getVacancyStatus, type VacancyStatusDates } from './vacancy-status.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const now = new Date('2026-01-01T12:00:00.000Z');

function ago(ms: number): Date {
  return new Date(now.getTime() - ms);
}

function dates(overrides: Partial<VacancyStatusDates> = {}): VacancyStatusDates {
  return {
    sourceCreatedAt: null,
    lastChangedAt: null,
    ...overrides,
  };
}

describe('vacancy status calculation', () => {
  it.each([
    ['4 minutes 59 seconds', 5 * MINUTE - 1_000, 'c5min'],
    ['exactly 5 minutes', 5 * MINUTE, 'c1h'],
    ['59 minutes 59 seconds', HOUR - 1_000, 'c1h'],
    ['exactly 1 hour', HOUR, 'c24h'],
    ['23 hours 59 minutes 59 seconds', DAY - 1_000, 'c24h'],
    ['exactly 24 hours', DAY, 'old'],
  ])('uses created thresholds: %s', (_label, age, expected) => {
    expect(getVacancyStatus(dates({ sourceCreatedAt: ago(age) }), now)).toBe(expected);
  });

  it.each([
    ['4 minutes 59 seconds', 5 * MINUTE - 1_000, 'u5min'],
    ['exactly 5 minutes', 5 * MINUTE, 'u1h'],
    ['59 minutes 59 seconds', HOUR - 1_000, 'u1h'],
    ['exactly 1 hour', HOUR, 'u24h'],
    ['23 hours 59 minutes 59 seconds', DAY - 1_000, 'u24h'],
    ['exactly 24 hours', DAY, 'old'],
  ])('uses changed thresholds: %s', (_label, age, expected) => {
    expect(getVacancyStatus(dates({
      sourceCreatedAt: ago(2 * DAY),
      lastChangedAt: ago(age),
    }), now)).toBe(expected);
  });

  it('gives created statuses priority over fresh changes', () => {
    expect(getVacancyStatus(dates({
      sourceCreatedAt: ago(20 * HOUR),
      lastChangedAt: ago(MINUTE),
    }), now)).toBe('c24h');
    expect(getVacancyStatus(dates({
      sourceCreatedAt: ago(MINUTE),
      lastChangedAt: ago(MINUTE),
    }), now)).toBe('c5min');
  });

  it('returns unknown only when both dates are null', () => {
    expect(getVacancyStatus(dates(), now)).toBe('unknown');
  });

  it('uses the available date when the other one is null', () => {
    expect(getVacancyStatus(dates({ lastChangedAt: ago(MINUTE) }), now)).toBe('u5min');
    expect(getVacancyStatus(dates({ sourceCreatedAt: ago(MINUTE) }), now)).toBe('c5min');
    expect(getVacancyStatus(dates({ lastChangedAt: ago(2 * DAY) }), now)).toBe('old');
    expect(getVacancyStatus(dates({ sourceCreatedAt: ago(2 * DAY) }), now)).toBe('old');
  });

  it('ignores publishedAt when it is present on the input', () => {
    const input = {
      publishedAt: ago(MINUTE),
      sourceCreatedAt: ago(2 * DAY),
      lastChangedAt: ago(2 * DAY),
    };
    expect(getVacancyStatus(input, now)).toBe('old');
  });

  it('treats future dates as less than 5 minutes old', () => {
    expect(getVacancyStatus(dates({
      sourceCreatedAt: new Date(now.getTime() + HOUR),
    }), now)).toBe('c5min');
    expect(getVacancyStatus(dates({
      lastChangedAt: new Date(now.getTime() + HOUR),
    }), now)).toBe('u5min');
  });

  it('changes status as time passes without changing the dates', () => {
    const input = dates({ sourceCreatedAt: ago(2 * MINUTE) });
    expect(getVacancyStatus(input, now)).toBe('c5min');
    expect(getVacancyStatus(input, new Date(now.getTime() + 4 * MINUTE))).toBe('c1h');
  });
});

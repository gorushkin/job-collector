import { describe, expect, it } from 'vitest';
import type { Vacancy } from './api';
import { VACANCY_SECTION_LABELS, getVacancySection } from './sections';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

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

describe('getVacancySection', () => {
  const now = new Date(2026, 11, 20, 12, 0);

  it('uses the required labels', () => {
    expect(VACANCY_SECTION_LABELS).toEqual({
      'last-hour': 'За последний час',
      today: 'За сегодня',
      other: 'Все остальные',
    });
  });

  it('puts vacancies published less than 60 minutes ago into the last hour', () => {
    expect(getVacancySection(ago(now, 30 * MINUTE_MS), now)).toBe('last-hour');
    expect(getVacancySection(ago(now, HOUR_MS - 1), now)).toBe('last-hour');
    expect(getVacancySection(localDate(2026, 11, 20, 11, 30), now)).toBe('last-hour');
  });

  it('puts a vacancy published exactly 60 minutes ago into today', () => {
    expect(getVacancySection(ago(now, HOUR_MS), now)).toBe('today');
  });

  it('puts future publication dates into the last hour', () => {
    expect(getVacancySection(ago(now, -MINUTE_MS), now)).toBe('last-hour');
    expect(getVacancySection(localDate(2026, 11, 21, 0, 0), now)).toBe('last-hour');
  });

  it('uses the local calendar day for today', () => {
    expect(getVacancySection(localDate(2026, 11, 20, 0, 0), now)).toBe('today');
    expect(getVacancySection(localDate(2026, 11, 19, 23, 59), now)).toBe('other');
    expect(getVacancySection(localDate(2026, 11, 21, 0, 0), now)).toBe('last-hour');
  });

  it('gives the last hour priority over the calendar day across midnight', () => {
    const justAfterMidnight = new Date(2026, 11, 20, 0, 30);
    expect(getVacancySection(localDate(2026, 11, 19, 23, 45), justAfterMidnight))
      .toBe('last-hour');
    expect(getVacancySection(localDate(2026, 11, 19, 23, 0), justAfterMidnight))
      .toBe('other');
    expect(getVacancySection(localDate(2026, 11, 20, 0, 15), justAfterMidnight))
      .toBe('last-hour');
  });

  it('puts missing and invalid publication dates into the remaining section', () => {
    expect(getVacancySection(null, now)).toBe('other');
    expect(getVacancySection('not-a-date', now)).toBe('other');
  });

  it('determines the section only by publishedAt and now, ignoring other dates and status', () => {
    const publishedAt = localDate(2026, 11, 20, 9, 0);
    const snapshots: Array<Pick<
      Vacancy,
      'publishedAt' | 'sourceCreatedAt' | 'lastChangedAt' | 'createdAt' | 'status'
    >> = [
      {
        publishedAt,
        sourceCreatedAt: null,
        lastChangedAt: null,
        createdAt: localDate(2026, 11, 1, 0, 0),
        status: 'old',
      },
      {
        publishedAt,
        sourceCreatedAt: ago(now, 5 * MINUTE_MS),
        lastChangedAt: ago(now, MINUTE_MS),
        createdAt: ago(now, MINUTE_MS),
        status: 'c5min',
      },
    ];

    for (const snapshot of snapshots) {
      expect(getVacancySection(snapshot.publishedAt, now)).toBe('today');
    }
  });
});

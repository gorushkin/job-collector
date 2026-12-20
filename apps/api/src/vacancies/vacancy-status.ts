const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const VACANCY_STATUSES = [
  'c5min',
  'c1h',
  'c24h',
  'u5min',
  'u1h',
  'u24h',
  'old',
  'unknown',
] as const;

export type VacancyStatus = (typeof VACANCY_STATUSES)[number];

export interface VacancyStatusDates {
  sourceCreatedAt: Date | null;
  lastChangedAt: Date | null;
}

type AgeBucket = '5min' | '1h' | '24h';

function ageBucket(date: Date | null, now: Date): AgeBucket | null {
  if (date === null) {
    return null;
  }
  const age = now.getTime() - date.getTime();
  if (age < 5 * MINUTE_MS) {
    return '5min';
  }
  if (age < HOUR_MS) {
    return '1h';
  }
  if (age < DAY_MS) {
    return '24h';
  }
  return null;
}

export function getVacancyStatus(dates: VacancyStatusDates, now: Date): VacancyStatus {
  const created = ageBucket(dates.sourceCreatedAt, now);
  if (created !== null) {
    return `c${created}`;
  }
  const updated = ageBucket(dates.lastChangedAt, now);
  if (updated !== null) {
    return `u${updated}`;
  }
  return dates.sourceCreatedAt === null && dates.lastChangedAt === null
    ? 'unknown'
    : 'old';
}

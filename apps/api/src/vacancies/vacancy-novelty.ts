export const VACANCY_NOVELTY_VALUES = ['H', 'D', 'W', 'M'] as const;

export type VacancyNovelty = (typeof VACANCY_NOVELTY_VALUES)[number];

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;

export interface VacancyNoveltyDates {
  publishedAt: Date | null;
  lastChangedAt: Date | null;
}

export function getVacancyNovelty(dates: VacancyNoveltyDates): VacancyNovelty | null {
  if (dates.publishedAt === null || dates.lastChangedAt === null) {
    return null;
  }
  const difference = dates.lastChangedAt.getTime() - dates.publishedAt.getTime();
  if (difference < 0) {
    return null;
  }
  if (difference < HOUR_MS) {
    return 'H';
  }
  if (difference < DAY_MS) {
    return 'D';
  }
  if (difference < WEEK_MS) {
    return 'W';
  }
  if (difference < MONTH_MS) {
    return 'M';
  }
  return null;
}

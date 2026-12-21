export const VACANCY_SECTIONS = ['last-hour', 'today', 'other'] as const;

export type VacancySection = (typeof VACANCY_SECTIONS)[number];

export const VACANCY_SECTION_LABELS: Record<VacancySection, string> = {
  'last-hour': 'За последний час',
  today: 'За сегодня',
  other: 'Все остальные',
};

const HOUR_MS = 60 * 60 * 1000;

function parseDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSameLocalDay(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

export function getVacancySection(publishedAt: string | null, now: Date): VacancySection {
  const date = parseDate(publishedAt);
  if (date === null) {
    return 'other';
  }
  if (now.getTime() - date.getTime() < HOUR_MS) {
    return 'last-hour';
  }
  if (isSameLocalDay(date, now)) {
    return 'today';
  }
  return 'other';
}

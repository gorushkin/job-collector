import type { Vacancy, VacancyStatus } from './api';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const MONTH_DAYS = 30;
const YEAR_DAYS = 365;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function parseDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSameDay(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

export function formatVacancyDate(value: string | null, now: Date): string | null {
  const date = parseDate(value);
  if (date === null) {
    return null;
  }
  if (isSameDay(date, now)) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${pad(date.getFullYear() % 100)}`;
}

export function formatVacancyDateTime(value: string | null): string | null {
  const date = parseDate(value);
  if (date === null) {
    return null;
  }
  const day = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${pad(date.getFullYear() % 100)}`;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function elapsedBaseDate(
  status: VacancyStatus,
  dates: Pick<Vacancy, 'sourceCreatedAt' | 'lastChangedAt'>,
): Date | null {
  const created = parseDate(dates.sourceCreatedAt);
  const changed = parseDate(dates.lastChangedAt);
  switch (status) {
    case 'c5min':
    case 'c1h':
    case 'c24h':
      return created;
    case 'u5min':
    case 'u1h':
    case 'u24h':
      return changed;
    case 'old':
      if (created !== null && changed !== null) {
        return created.getTime() >= changed.getTime() ? created : changed;
      }
      return created ?? changed;
    case 'unknown':
      return null;
  }
}

export function formatVacancyElapsed(
  status: VacancyStatus,
  dates: Pick<Vacancy, 'sourceCreatedAt' | 'lastChangedAt'>,
  now: Date,
): string | null {
  const base = elapsedBaseDate(status, dates);
  if (base === null) {
    return null;
  }
  const elapsed = now.getTime() - base.getTime();
  if (elapsed < MINUTE_MS) {
    return 'меньше минуты';
  }
  const minutes = Math.floor(elapsed / MINUTE_MS);
  if (minutes < 60) {
    return `${minutes} мин`;
  }
  const hours = Math.floor(elapsed / HOUR_MS);
  if (hours < 24) {
    return `${hours} ч`;
  }
  const days = Math.floor(elapsed / DAY_MS);
  if (days < MONTH_DAYS) {
    return `${days} д`;
  }
  if (days < YEAR_DAYS) {
    return `${Math.floor(days / MONTH_DAYS)} мес`;
  }
  return `${Math.floor(days / YEAR_DAYS)} г`;
}

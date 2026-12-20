import type { VacancyStatus } from './api';

export type VacancyRowTone =
  | 'new-strong'
  | 'new-medium'
  | 'new-light'
  | 'updated-strong'
  | 'updated-medium'
  | 'updated-light';

const statusLabels: Partial<Record<VacancyStatus, string>> = {
  c5min: 'Новая',
  c1h: 'Новая',
  c24h: 'Новая',
  u5min: 'Обновлённая',
  u1h: 'Обновлённая',
  u24h: 'Обновлённая',
};

const statusTones: Partial<Record<VacancyStatus, VacancyRowTone>> = {
  c5min: 'new-strong',
  c1h: 'new-medium',
  c24h: 'new-light',
  u5min: 'updated-strong',
  u1h: 'updated-medium',
  u24h: 'updated-light',
};

export function formatVacancyStatus(status: VacancyStatus): string {
  return statusLabels[status] ?? '—';
}

export function getVacancyRowTone(status: VacancyStatus): VacancyRowTone | null {
  return statusTones[status] ?? null;
}

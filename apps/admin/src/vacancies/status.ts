import type { VacancyStatus } from './api';

const statusLabels: Partial<Record<VacancyStatus, string>> = {
  c5min: 'Создана < 5 мин',
  c1h: 'Создана < 1 ч',
  c24h: 'Создана < 24 ч',
  u5min: 'Изменена < 5 мин',
  u1h: 'Изменена < 1 ч',
  u24h: 'Изменена < 24 ч',
};

export function formatVacancyStatus(status: VacancyStatus): string {
  return statusLabels[status] ?? '—';
}

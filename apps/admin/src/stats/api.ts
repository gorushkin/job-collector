import { request } from '../api/http';

export const VACANCY_STATS_WINDOW_KEYS = ['1h', '6h', '24h'] as const;

export type VacancyStatsWindowKey = (typeof VACANCY_STATS_WINDOW_KEYS)[number];

export interface VacancyStatsBucket {
  total: number;
  remote: number;
  nonRemote: number;
}

export interface VacancyStatsWindow {
  window: VacancyStatsWindowKey;
  added: VacancyStatsBucket;
  updated: VacancyStatsBucket;
}

export interface VacancyStats {
  generatedAt: string;
  windows: VacancyStatsWindow[];
}

export const getVacancyStats = () => request<VacancyStats>('/api/v1/vacancies/stats');

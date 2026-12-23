import { request } from '../api/http';

export const VACANCIES_PAGE_SIZE = 20;

export const VACANCY_SORTS = [
  'publishedAt',
  'lastChangedAt',
  'sourceCreatedAt',
] as const;

export type VacancySort = (typeof VACANCY_SORTS)[number];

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

export const VACANCY_NOVELTIES = ['H', 'D', 'W', 'M'] as const;

export type VacancyNovelty = (typeof VACANCY_NOVELTIES)[number];

export interface Vacancy {
  id: string;
  source: string;
  externalId: string;
  title: string | null;
  externalUrl: string;
  employerName: string | null;
  salaryText: string | null;
  location: string | null;
  workFormats: string[] | null;
  publishedAt: string | null;
  sourceCreatedAt: string | null;
  lastChangedAt: string | null;
  responsesCount: number | null;
  totalResponsesCount: number | null;
  firstSeenAt: string;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
  status: VacancyStatus;
  novelty: VacancyNovelty | null;
}

export interface VacancyPage {
  items: Vacancy[];
  total: number;
  page: number;
  limit: number;
}

export const listVacancies = ({
  page,
  limit,
  sort,
}: {
  page: number;
  limit: number;
  sort: VacancySort;
}) =>
  request<VacancyPage>(`/api/v1/vacancies?page=${page}&limit=${limit}&sort=${sort}`);

export const getVacancy = (id: string) =>
  request<Vacancy>(`/api/v1/vacancies/${encodeURIComponent(id)}`);

import { request } from '../api/http';

export const VACANCIES_PAGE_SIZE = 20;

export interface Vacancy {
  id: string;
  source: string;
  externalId: string;
  title: string;
  externalUrl: string;
  employerName: string | null;
  salaryText: string | null;
  location: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface VacancyPage {
  items: Vacancy[];
  total: number;
  page: number;
  limit: number;
}

export const listVacancies = ({ page, limit }: { page: number; limit: number }) =>
  request<VacancyPage>(`/api/v1/vacancies?page=${page}&limit=${limit}`);

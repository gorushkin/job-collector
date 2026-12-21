import { Injectable } from '@nestjs/common';
import { count, desc, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service.js';
import { vacancies, type Vacancy } from '../db/schema.js';
import { getVacancyNovelty, type VacancyNovelty } from './vacancy-novelty.js';
import type { CatalogQuery } from './vacancy.validation.js';
import { getVacancyStatus, type VacancyStatus } from './vacancy-status.js';

export type CatalogVacancy = Omit<Vacancy, 'sourceData'> & {
  status: VacancyStatus;
  novelty: VacancyNovelty | null;
};

export interface VacancyPage {
  items: CatalogVacancy[];
  total: number;
  page: number;
  limit: number;
}

@Injectable()
export class VacanciesService {
  constructor(private readonly database: DatabaseService) {}

  async list({ page, limit }: CatalogQuery): Promise<VacancyPage> {
    const [items, totalRows] = await Promise.all([
      this.database.db
        .select({
          id: vacancies.id,
          source: vacancies.source,
          externalId: vacancies.externalId,
          title: vacancies.title,
          externalUrl: vacancies.externalUrl,
          employerName: vacancies.employerName,
          salaryText: vacancies.salaryText,
          location: vacancies.location,
          workFormats: vacancies.workFormats,
          publishedAt: vacancies.publishedAt,
          sourceCreatedAt: vacancies.sourceCreatedAt,
          lastChangedAt: vacancies.lastChangedAt,
          responsesCount: vacancies.responsesCount,
          totalResponsesCount: vacancies.totalResponsesCount,
          firstSeenAt: vacancies.firstSeenAt,
          lastSeenAt: vacancies.lastSeenAt,
          createdAt: vacancies.createdAt,
          updatedAt: vacancies.updatedAt,
        })
        .from(vacancies)
        .orderBy(sql`${vacancies.publishedAt} desc nulls last`, desc(vacancies.id))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.db.select({ total: count() }).from(vacancies),
    ]);

    const now = new Date();
    return {
      items: items.map((item) => ({
        ...item,
        status: getVacancyStatus(item, now),
        novelty: getVacancyNovelty(item),
      })),
      total: totalRows[0]?.total ?? 0,
      page,
      limit,
    };
  }
}

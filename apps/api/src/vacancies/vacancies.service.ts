import { Injectable } from '@nestjs/common';
import { count, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { DatabaseService } from '../db/database.service.js';
import { vacancies, type Vacancy } from '../db/schema.js';
import { getVacancyNovelty, type VacancyNovelty } from './vacancy-novelty.js';
import type { CatalogQuery, VacancyCatalogSort } from './vacancy.validation.js';
import {
  buildVacancyStats,
  VACANCY_STATS_WINDOWS,
  type VacancyStats,
  type VacancyStatsAggregates,
} from './vacancy-stats.js';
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

const publicVacancySelection = {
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
} as const;

type PublicVacancyRow = Pick<Vacancy, keyof typeof publicVacancySelection>;

const catalogSortColumns: Record<VacancyCatalogSort, AnyPgColumn> = {
  publishedAt: vacancies.publishedAt,
  lastChangedAt: vacancies.lastChangedAt,
  sourceCreatedAt: vacancies.sourceCreatedAt,
};

function toCatalogVacancy(vacancy: PublicVacancyRow, now: Date): CatalogVacancy {
  return {
    ...vacancy,
    status: getVacancyStatus(vacancy, now),
    novelty: getVacancyNovelty(vacancy),
  };
}

function countWhere(condition: SQL): SQL<number> {
  return sql<number>`count(*) filter (where ${condition})`.mapWith(Number);
}

@Injectable()
export class VacanciesService {
  constructor(private readonly database: DatabaseService) {}

  async stats(now: Date = new Date()): Promise<VacancyStats> {
    const remoteCondition = sql`'REMOTE' = ANY(${vacancies.workFormats})`;
    const fields: Record<string, SQL<number>> = {};

    for (const { key, durationMs } of VACANCY_STATS_WINDOWS) {
      const start = new Date(now.getTime() - durationMs);
      const addedCondition = sql`${vacancies.createdAt} >= ${start}`;
      const updatedCondition = sql`${vacancies.updatedAt} >= ${start} AND ${vacancies.createdAt} < ${start}`;
      fields[`added${key}Total`] = countWhere(addedCondition);
      fields[`added${key}Remote`] = countWhere(sql`${addedCondition} AND ${remoteCondition}`);
      fields[`updated${key}Total`] = countWhere(updatedCondition);
      fields[`updated${key}Remote`] = countWhere(
        sql`${updatedCondition} AND ${remoteCondition}`,
      );
    }

    const [row] = await this.database.db.select(fields).from(vacancies);
    return buildVacancyStats(now, row as unknown as VacancyStatsAggregates);
  }

  async list({ page, limit, sort }: CatalogQuery): Promise<VacancyPage> {
    const sortColumn = catalogSortColumns[sort];
    const [items, totalRows] = await Promise.all([
      this.database.db
        .select(publicVacancySelection)
        .from(vacancies)
        .orderBy(sql`${sortColumn} desc nulls last`, desc(vacancies.id))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.db.select({ total: count() }).from(vacancies),
    ]);

    const now = new Date();
    return {
      items: items.map((item) => toCatalogVacancy(item, now)),
      total: totalRows[0]?.total ?? 0,
      page,
      limit,
    };
  }

  async findById(id: string): Promise<CatalogVacancy | null> {
    const [item] = await this.database.db
      .select(publicVacancySelection)
      .from(vacancies)
      .where(eq(vacancies.id, id))
      .limit(1);

    return item === undefined ? null : toCatalogVacancy(item, new Date());
  }
}

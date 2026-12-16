import { Injectable } from '@nestjs/common';
import { count, desc } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service.js';
import { vacancies, type Vacancy } from '../db/schema.js';
import type { CatalogQuery } from './vacancy.validation.js';

export interface VacancyPage {
  items: Vacancy[];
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
        .select()
        .from(vacancies)
        .orderBy(desc(vacancies.firstSeenAt), desc(vacancies.id))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.db.select({ total: count() }).from(vacancies),
    ]);

    return {
      items,
      total: totalRows[0]?.total ?? 0,
      page,
      limit,
    };
  }
}

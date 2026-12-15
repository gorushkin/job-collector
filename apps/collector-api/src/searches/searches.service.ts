import { Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service.js';
import { searches, type Search } from '../db/schema.js';
import type { CreateSearch, PatchSearch } from './search.validation.js';

@Injectable()
export class SearchesService {
  constructor(private readonly database: DatabaseService) {}

  async create(input: CreateSearch): Promise<Search> {
    const [search] = await this.database.db.insert(searches).values({
      name: input.name,
      description: input.description ?? null,
      intervalSeconds: input.intervalSeconds,
      filters: input.filters,
      enabled: false,
    }).returning();
    return search;
  }

  async list(): Promise<Search[]> {
    return this.database.db.select().from(searches).orderBy(searches.createdAt, searches.id);
  }

  async get(id: string): Promise<Search> {
    const [search] = await this.database.db.select().from(searches).where(eq(searches.id, id));
    if (!search) throw new NotFoundException('Search not found');
    return search;
  }

  async update(id: string, input: PatchSearch): Promise<Search> {
    const [search] = await this.database.db.update(searches).set({
      ...input,
      updatedAt: new Date(),
    }).where(eq(searches.id, id)).returning();
    if (!search) throw new NotFoundException('Search not found');
    return search;
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.database.db.delete(searches).where(eq(searches.id, id)).returning({ id: searches.id });
    if (deleted.length === 0) throw new NotFoundException('Search not found');
  }
}

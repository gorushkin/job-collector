import { isDeepStrictEqual } from 'node:util';
import { Injectable, NotFoundException } from '@nestjs/common';
import { desc, eq, inArray } from 'drizzle-orm';
import { ActivityLogService } from '../activity-log/activity-log.service.js';
import type { SearchChangedField } from '../activity-log/activity-log.types.js';
import { DatabaseService } from '../db/database.service.js';
import {
  collectionRuns,
  searches,
  type CollectionRun,
  type Search,
} from '../db/schema.js';
import type { CreateSearch, PatchSearch } from './search.validation.js';

export type SearchWithLastRun = Search & { lastRun: CollectionRun | null };

@Injectable()
export class SearchesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly activityLog: ActivityLogService,
  ) {}

  async create(input: CreateSearch): Promise<SearchWithLastRun> {
    const [search] = await this.database.db.insert(searches).values({
      name: input.name,
      description: input.description ?? null,
      intervalSeconds: input.intervalSeconds,
      filters: input.filters,
      enabled: false,
    }).returning();
    this.activityLog.record({
      type: 'search.created',
      searchId: search.id,
      searchName: search.name,
    });
    return { ...search, lastRun: null };
  }

  async list(): Promise<SearchWithLastRun[]> {
    const rows = await this.database.db.select().from(searches)
      .orderBy(searches.createdAt, searches.id);
    return this.withLastRuns(rows);
  }

  async listEnabledWithLastRun(): Promise<SearchWithLastRun[]> {
    const rows = await this.database.db.select().from(searches)
      .where(eq(searches.enabled, true))
      .orderBy(searches.createdAt, searches.id);
    return this.withLastRuns(rows);
  }

  private async withLastRuns(rows: Search[]): Promise<SearchWithLastRun[]> {
    if (rows.length === 0) {
      return [];
    }

    const lastRuns = await this.database.db
      .selectDistinctOn([collectionRuns.searchId])
      .from(collectionRuns)
      .where(inArray(collectionRuns.searchId, rows.map((search) => search.id)))
      .orderBy(collectionRuns.searchId, desc(collectionRuns.startedAt), desc(collectionRuns.id));
    const bySearch = new Map(lastRuns.map((run) => [run.searchId, run]));

    return rows.map((search) => ({
      ...search,
      lastRun: bySearch.get(search.id) ?? null,
    }));
  }

  async get(id: string): Promise<SearchWithLastRun> {
    const search = await this.find(id);
    if (!search) throw new NotFoundException('Search not found');
    return { ...search, lastRun: await this.getLastRun(id) };
  }

  async find(id: string): Promise<Search | null> {
    const [search] = await this.database.db.select().from(searches).where(eq(searches.id, id));
    return search ?? null;
  }

  async update(id: string, input: PatchSearch): Promise<SearchWithLastRun> {
    const existing = await this.find(id);
    if (!existing) throw new NotFoundException('Search not found');

    const [search] = await this.database.db.update(searches).set({
      ...input,
      updatedAt: new Date(),
    }).where(eq(searches.id, id)).returning();
    if (!search) throw new NotFoundException('Search not found');

    const changedFields: SearchChangedField[] = [];
    if (search.name !== existing.name) changedFields.push('name');
    if (search.description !== existing.description) changedFields.push('description');
    if (search.intervalSeconds !== existing.intervalSeconds) changedFields.push('intervalSeconds');
    if (!isDeepStrictEqual(search.filters, existing.filters)) changedFields.push('filters');

    if (changedFields.length > 0) {
      this.activityLog.record({
        type: 'search.updated',
        searchId: search.id,
        searchName: search.name,
        changedFields,
      });
    }
    if (search.enabled !== existing.enabled) {
      this.activityLog.record({
        type: 'search.status_changed',
        searchId: search.id,
        searchName: search.name,
        enabledBefore: existing.enabled,
        enabledAfter: search.enabled,
      });
    }

    return { ...search, lastRun: await this.getLastRun(id) };
  }

  async remove(id: string): Promise<void> {
    const [deleted] = await this.database.db.delete(searches)
      .where(eq(searches.id, id))
      .returning({ id: searches.id, name: searches.name });
    if (!deleted) throw new NotFoundException('Search not found');
    this.activityLog.record({
      type: 'search.deleted',
      searchId: deleted.id,
      searchName: deleted.name,
    });
  }

  private async getLastRun(searchId: string): Promise<CollectionRun | null> {
    const [run] = await this.database.db.select().from(collectionRuns)
      .where(eq(collectionRuns.searchId, searchId))
      .orderBy(desc(collectionRuns.startedAt), desc(collectionRuns.id))
      .limit(1);
    return run ?? null;
  }
}

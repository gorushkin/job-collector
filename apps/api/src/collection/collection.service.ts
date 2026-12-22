import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { ActivityLogService } from '../activity-log/activity-log.service.js';
import type { TerminalRunStatus } from '../activity-log/activity-log.types.js';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { DatabaseService } from '../db/database.service.js';
import {
  collectionRuns,
  searchVacancies,
  searches,
  type CollectionRun,
  type CollectionRunTrigger,
} from '../db/schema.js';
import { insertVacancyEventOutbox } from '../events/vacancy-event-outbox.js';
import { runWithLogContext } from '../logging/log-context.js';
import { logEvent } from '../logging/log-event.js';
import type { SearchFilters } from '../searches/search.validation.js';
import { upsertVacancyCards } from '../vacancies/vacancy-upsert.js';
import {
  HhConnectorClient,
  HhConnectorError,
  readConnectorIssues,
  type ConnectorPage,
  type VacancyCard,
} from './hh-connector.client.js';

class RunGoneError extends Error {}

@Injectable()
export class CollectionService implements OnModuleInit {
  private readonly logger = new Logger(CollectionService.name);
  private readonly activeSearches = new Set<string>();

  constructor(
    private readonly database: DatabaseService,
    private readonly connector: HhConnectorClient,
    private readonly configService: CollectorConfigService,
    private readonly activityLog: ActivityLogService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.database.db.update(collectionRuns).set({
      status: 'failed',
      finishedAt: new Date(),
      error: 'RUN_INTERRUPTED',
    }).where(eq(collectionRuns.status, 'running'));
  }

  async startManualRun(searchId: string): Promise<CollectionRun> {
    const run = await this.startRun(searchId, 'manual');
    if (!run) {
      throw new NotFoundException('Search not found');
    }
    return run;
  }

  async startScheduledRun(searchId: string): Promise<CollectionRun | null> {
    return this.startRun(searchId, 'scheduled');
  }

  private async startRun(
    searchId: string,
    trigger: CollectionRunTrigger,
  ): Promise<CollectionRun | null> {
    if (this.activeSearches.has(searchId)) {
      if (trigger === 'manual') {
        throw new ConflictException({
          errorCode: 'SEARCH_RUN_IN_PROGRESS',
          message: 'Search run already in progress',
          statusCode: 409,
          error: 'Conflict',
        });
      }
      return null;
    }

    this.activeSearches.add(searchId);
    let started = false;
    try {
      const start = await this.database.db.transaction(async (tx) => {
        const [search] = await tx.select().from(searches)
          .where(eq(searches.id, searchId))
          .for('update');
        if (!search) {
          if (trigger === 'manual') {
            throw new NotFoundException('Search not found');
          }
          return null;
        }
        if (trigger === 'scheduled' && !search.enabled) {
          return null;
        }

        const [run] = await tx.insert(collectionRuns).values({
          searchId,
          trigger,
          status: 'running',
        }).returning();
        return { run, filters: search.filters, searchName: search.name };
      });
      if (!start) {
        return null;
      }

      started = true;
      logEvent(this.logger, 'log', 'Collection run started', 'collection.run.started', {
        runId: start.run.id,
        searchId,
        trigger: start.run.trigger,
      });

      void runWithLogContext(
        { runId: start.run.id, searchId },
        () => this.executeRun(start.run.id, searchId, start.filters, start.searchName),
      )
        .catch((error: unknown) => {
          logEvent(
            this.logger,
            'error',
            `Collection run ${start.run.id} failed unexpectedly`,
            'collection.run.failed',
            { runId: start.run.id, searchId },
            error,
          );
        })
        .finally(() => {
          this.activeSearches.delete(searchId);
        });

      return start.run;
    } finally {
      if (!started) {
        this.activeSearches.delete(searchId);
      }
    }
  }

  async getRun(searchId: string, runId: string): Promise<CollectionRun> {
    const [run] = await this.database.db.select().from(collectionRuns).where(and(
      eq(collectionRuns.searchId, searchId),
      eq(collectionRuns.id, runId),
    ));
    if (!run) {
      throw new NotFoundException('Collection run not found');
    }
    return run;
  }

  private async executeRun(
    runId: string,
    searchId: string,
    filters: SearchFilters,
    searchName: string,
  ): Promise<void> {
    const maxPages = this.configService.config.maxPagesPerRun;
    const seenExternalIds = new Set<string>();
    let pagesSaved = 0;

    try {
      for (let page = 0; page < maxPages; page += 1) {
        if (!(await this.runExists(runId, searchId))) {
          return;
        }

        const connectorPage = await this.connector.fetchPage(filters, page);
        this.logIssues(runId, page, connectorPage);
        const cards: VacancyCard[] = [];
        for (const card of connectorPage.items) {
          if (seenExternalIds.has(card.id)) {
            continue;
          }
          seenExternalIds.add(card.id);
          cards.push(card);
        }

        await this.savePage(runId, searchId, cards, page);
        pagesSaved += 1;

        if (connectorPage.hasNextPage === null) {
          await this.markFinished(runId, searchId, searchName, 'partial', 'PAGINATION_UNKNOWN');
          return;
        }
        if (!connectorPage.hasNextPage) {
          await this.markFinished(runId, searchId, searchName, 'success', null);
          return;
        }
        if (page + 1 >= maxPages) {
          await this.markFinished(runId, searchId, searchName, 'partial', 'PAGE_LIMIT_REACHED');
          return;
        }
      }
    } catch (error) {
      if (error instanceof RunGoneError) {
        return;
      }
      if (!(await this.runExists(runId, searchId))) {
        return;
      }

      const errorMessage = error instanceof HhConnectorError ? error.code : 'COLLECTION_FAILED';
      await this.markFinished(
        runId,
        searchId,
        searchName,
        pagesSaved > 0 ? 'partial' : 'failed',
        errorMessage,
        error instanceof HhConnectorError ? undefined : error,
      );
    }
  }

  private logIssues(runId: string, page: number, connectorPage: ConnectorPage): void {
    const issues = readConnectorIssues(connectorPage);
    for (const issue of issues) {
      logEvent(
        this.logger,
        issue.severity === 'error' ? 'error' : 'warn',
        `HH Connector issue ${issue.code}`,
        'collection.issue',
        {
          runId,
          code: issue.code,
          severity: issue.severity,
          field: issue.field,
          page,
        },
      );
    }
  }

  private async runExists(runId: string, searchId: string): Promise<boolean> {
    const [run] = await this.database.db.select({ id: collectionRuns.id })
      .from(collectionRuns)
      .where(and(
        eq(collectionRuns.id, runId),
        eq(collectionRuns.searchId, searchId),
      ))
      .limit(1);
    return run !== undefined;
  }

  private async markFinished(
    runId: string,
    searchId: string,
    searchName: string,
    status: TerminalRunStatus,
    error: string | null,
    cause?: unknown,
  ): Promise<void> {
    const [run] = await this.database.db.update(collectionRuns).set({
      status,
      finishedAt: new Date(),
      error,
    }).where(and(
      eq(collectionRuns.id, runId),
      eq(collectionRuns.searchId, searchId),
    )).returning();
    if (!run) {
      return;
    }
    const finishedAt = run.finishedAt ?? new Date();
    logEvent(
      this.logger,
      status === 'success' ? 'log' : status === 'partial' ? 'warn' : 'error',
      `Collection run ${run.id} finished with status ${run.status}`,
      'collection.run.finished',
      {
        runId: run.id,
        searchId: run.searchId,
        trigger: run.trigger,
        status: run.status,
        fetchedCount: run.fetchedCount,
        insertedCount: run.insertedCount,
        updatedCount: run.updatedCount,
        unchangedCount: run.unchangedCount,
        pagesFetched: run.pagesFetched,
        durationMs: Math.max(0, finishedAt.getTime() - run.startedAt.getTime()),
        errorCode: run.error,
      },
      cause,
    );
    this.activityLog.record({
      type: 'run.finished',
      searchId,
      searchName,
      trigger: run.trigger,
      status,
      fetchedCount: run.fetchedCount,
      insertedCount: run.insertedCount,
      updatedCount: run.updatedCount,
      unchangedCount: run.unchangedCount,
      error: run.error,
    });
  }

  private async savePage(
    runId: string,
    searchId: string,
    cards: VacancyCard[],
    page: number,
  ): Promise<void> {
    const eventCounts = await this.database.db.transaction(async (tx) => {
      const now = new Date();
      const saved = await upsertVacancyCards(tx, cards, now);
      const counts = await insertVacancyEventOutbox(tx, saved.changes, now);

      for (const vacancy of saved.items) {
        await tx.insert(searchVacancies).values({
          searchId,
          vacancyId: vacancy.id,
          firstSeenAt: now,
          lastSeenAt: now,
        }).onConflictDoUpdate({
          target: [searchVacancies.searchId, searchVacancies.vacancyId],
          set: { lastSeenAt: now },
        });
      }

      const updatedRun = await tx.update(collectionRuns).set({
        fetchedCount: sql`${collectionRuns.fetchedCount} + ${cards.length}`,
        insertedCount: sql`${collectionRuns.insertedCount} + ${saved.insertedCount}`,
        updatedCount: sql`${collectionRuns.updatedCount} + ${saved.updatedCount}`,
        unchangedCount: sql`${collectionRuns.unchangedCount} + ${saved.unchangedCount}`,
        pagesFetched: sql`${collectionRuns.pagesFetched} + 1`,
      }).where(and(
        eq(collectionRuns.id, runId),
        eq(collectionRuns.searchId, searchId),
      )).returning({ id: collectionRuns.id });

      if (updatedRun.length === 0) {
        throw new RunGoneError();
      }
      return counts;
    });
    if (eventCounts.queued > 0) {
      logEvent(this.logger, 'log', 'Vacancy events queued', 'outbox.events_queued', {
        source: 'collection',
        runId,
        searchId,
        page,
        discovered: eventCounts.discovered,
        updated: eventCounts.updated,
        queued: eventCounts.queued,
      });
    }
  }
}

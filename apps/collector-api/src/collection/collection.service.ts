import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { DatabaseService } from '../db/database.service.js';
import {
  collectionRuns,
  searchVacancies,
  vacancies,
  type CollectionRun,
  type Vacancy,
} from '../db/schema.js';
import { SearchesService } from '../searches/searches.service.js';
import type { SearchFilters } from '../searches/search.validation.js';
import {
  HhConnectorClient,
  HhConnectorError,
  readConnectorIssues,
  type ConnectorPage,
  type VacancyCard,
} from './hh-connector.client.js';

const HH_SOURCE = 'hh';

class RunGoneError extends Error {}

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}

function normalizedCardValues(card: VacancyCard) {
  return {
    title: card.title,
    externalUrl: card.url,
    employerName: card.employerName,
    salaryText: card.salaryText,
    location: card.location,
    publishedAt: toDate(card.publishedAt),
    sourceCreatedAt: toDate(card.createdAt),
    lastChangedAt: toDate(card.lastChangedAt),
    responsesCount: card.responsesCount,
    totalResponsesCount: card.totalResponsesCount,
  };
}

function sameInstant(left: Date | null, right: Date | null): boolean {
  return left === null
    ? right === null
    : right !== null && left.getTime() === right.getTime();
}

function cardChanged(vacancy: Vacancy, card: VacancyCard): boolean {
  const fields = normalizedCardValues(card);
  return vacancy.title !== fields.title
    || vacancy.externalUrl !== fields.externalUrl
    || vacancy.employerName !== fields.employerName
    || vacancy.salaryText !== fields.salaryText
    || vacancy.location !== fields.location
    || !sameInstant(vacancy.publishedAt, fields.publishedAt)
    || !sameInstant(vacancy.sourceCreatedAt, fields.sourceCreatedAt)
    || !sameInstant(vacancy.lastChangedAt, fields.lastChangedAt)
    || vacancy.responsesCount !== fields.responsesCount
    || vacancy.totalResponsesCount !== fields.totalResponsesCount;
}

function cardValues(card: VacancyCard, now: Date) {
  return {
    ...normalizedCardValues(card),
    sourceData: card.sourceData,
    lastSeenAt: now,
  };
}

@Injectable()
export class CollectionService implements OnModuleInit {
  private readonly logger = new Logger(CollectionService.name);
  private readonly activeSearches = new Set<string>();

  constructor(
    private readonly database: DatabaseService,
    private readonly searchesService: SearchesService,
    private readonly connector: HhConnectorClient,
    private readonly configService: CollectorConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.database.db.update(collectionRuns).set({
      status: 'failed',
      finishedAt: new Date(),
      error: 'RUN_INTERRUPTED',
    }).where(eq(collectionRuns.status, 'running'));
  }

  async startManualRun(searchId: string): Promise<CollectionRun> {
    if (this.activeSearches.has(searchId)) {
      throw new ConflictException({
        errorCode: 'SEARCH_RUN_IN_PROGRESS',
        message: 'Search run already in progress',
        statusCode: 409,
        error: 'Conflict',
      });
    }

    this.activeSearches.add(searchId);
    try {
      const search = await this.searchesService.get(searchId);
      const [run] = await this.database.db.insert(collectionRuns).values({
        searchId,
        trigger: 'manual',
        status: 'running',
      }).returning();

      void this.executeRun(run.id, searchId, search.filters)
        .catch((error: unknown) => {
          this.logger.error(
            `Collection run ${run.id} failed unexpectedly`,
            error instanceof Error ? error.stack : String(error),
          );
        })
        .finally(() => {
          this.activeSearches.delete(searchId);
        });

      return run;
    } catch (error) {
      this.activeSearches.delete(searchId);
      throw error;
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

  private async executeRun(runId: string, searchId: string, filters: SearchFilters): Promise<void> {
    const maxPages = this.configService.config.maxPagesPerRun;
    const seenExternalIds = new Set<string>();
    let pagesSaved = 0;

    try {
      for (let page = 0; page < maxPages; page += 1) {
        if (!(await this.runExists(runId, searchId))) {
          return;
        }

        const connectorPage = await this.connector.fetchPage(filters, page);
        this.logIssues(runId, connectorPage);
        const cards: VacancyCard[] = [];
        for (const card of connectorPage.items) {
          if (seenExternalIds.has(card.id)) {
            continue;
          }
          seenExternalIds.add(card.id);
          cards.push(card);
        }

        await this.savePage(runId, searchId, cards);
        pagesSaved += 1;

        if (connectorPage.hasNextPage === null) {
          await this.markFinished(runId, 'partial', 'PAGINATION_UNKNOWN');
          return;
        }
        if (!connectorPage.hasNextPage) {
          await this.markFinished(runId, 'success', null);
          return;
        }
        if (page + 1 >= maxPages) {
          await this.markFinished(runId, 'partial', 'PAGE_LIMIT_REACHED');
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
      if (!(error instanceof HhConnectorError)) {
        this.logger.error(
          `Collection run ${runId} failed while processing a page`,
          error instanceof Error ? error.stack : String(error),
        );
      }
      await this.markFinished(runId, pagesSaved > 0 ? 'partial' : 'failed', errorMessage);
    }
  }

  private logIssues(runId: string, page: ConnectorPage): void {
    for (const issue of readConnectorIssues(page)) {
      const message = `Collection run ${runId}: HH Connector issue ${issue.code} `
        + `(${issue.severity}) field=${issue.field} page=${issue.pageUrl}`;
      if (issue.severity === 'error') {
        this.logger.error(message);
      } else {
        this.logger.warn(message);
      }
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
    status: 'success' | 'partial' | 'failed',
    error: string | null,
  ): Promise<void> {
    await this.database.db.update(collectionRuns).set({
      status,
      finishedAt: new Date(),
      error,
    }).where(eq(collectionRuns.id, runId));
  }

  private async savePage(runId: string, searchId: string, cards: VacancyCard[]): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const now = new Date();
      let insertedCount = 0;
      let updatedCount = 0;
      let unchangedCount = 0;

      for (const card of cards) {
        const [existing] = await tx.select().from(vacancies).where(and(
          eq(vacancies.source, HH_SOURCE),
          eq(vacancies.externalId, card.id),
        )).limit(1);

        let vacancyId: string;

        if (!existing) {
          const [inserted] = await tx.insert(vacancies).values({
            source: HH_SOURCE,
            externalId: card.id,
            ...cardValues(card, now),
            firstSeenAt: now,
            createdAt: now,
            updatedAt: now,
          }).onConflictDoNothing({
            target: [vacancies.source, vacancies.externalId],
          }).returning({ id: vacancies.id });

          if (inserted) {
            vacancyId = inserted.id;
            insertedCount += 1;
          } else {
            const [current] = await tx.select().from(vacancies).where(and(
              eq(vacancies.source, HH_SOURCE),
              eq(vacancies.externalId, card.id),
            )).limit(1);
            if (!current) {
              throw new Error(`Vacancy ${card.id} was not found after conflict`);
            }
            vacancyId = current.id;
            if (cardChanged(current, card)) {
              await tx.update(vacancies).set({
                ...cardValues(card, now),
                updatedAt: now,
              }).where(eq(vacancies.id, vacancyId));
              updatedCount += 1;
            } else {
              await tx.update(vacancies).set({ lastSeenAt: now }).where(eq(vacancies.id, vacancyId));
              unchangedCount += 1;
            }
          }
        } else {
          vacancyId = existing.id;
          if (cardChanged(existing, card)) {
            await tx.update(vacancies).set({
              ...cardValues(card, now),
              updatedAt: now,
            }).where(eq(vacancies.id, vacancyId));
            updatedCount += 1;
          } else {
            await tx.update(vacancies).set({ lastSeenAt: now }).where(eq(vacancies.id, vacancyId));
            unchangedCount += 1;
          }
        }

        await tx.insert(searchVacancies).values({
          searchId,
          vacancyId,
          firstSeenAt: now,
          lastSeenAt: now,
        }).onConflictDoUpdate({
          target: [searchVacancies.searchId, searchVacancies.vacancyId],
          set: { lastSeenAt: now },
        });
      }

      const updatedRun = await tx.update(collectionRuns).set({
        fetchedCount: sql`${collectionRuns.fetchedCount} + ${cards.length}`,
        insertedCount: sql`${collectionRuns.insertedCount} + ${insertedCount}`,
        updatedCount: sql`${collectionRuns.updatedCount} + ${updatedCount}`,
        unchangedCount: sql`${collectionRuns.unchangedCount} + ${unchangedCount}`,
        pagesFetched: sql`${collectionRuns.pagesFetched} + 1`,
      }).where(and(
        eq(collectionRuns.id, runId),
        eq(collectionRuns.searchId, searchId),
      )).returning({ id: collectionRuns.id });

      if (updatedRun.length === 0) {
        throw new RunGoneError();
      }
    });
  }
}

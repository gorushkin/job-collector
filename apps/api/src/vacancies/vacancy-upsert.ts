import { and, eq } from 'drizzle-orm';
import type { VacancyCard } from '../collection/hh-connector.client.js';
import type { DatabaseService } from '../db/database.service.js';
import { vacancies, type Vacancy } from '../db/schema.js';

export const HH_SOURCE = 'hh';

export type VacancyUpsertTransaction = Parameters<
  Parameters<DatabaseService['db']['transaction']>[0]
>[0];

export const VACANCY_CHANGE_KINDS = ['discovered', 'updated', 'unchanged'] as const;

export type VacancyChangeKind = (typeof VACANCY_CHANGE_KINDS)[number];

export interface VacancyUpsertChange {
  vacancy: Vacancy;
  change: VacancyChangeKind;
}

export interface VacancyUpsertResult {
  items: Vacancy[];
  changes: VacancyUpsertChange[];
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
}

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}

function cardDateValues(card: VacancyCard) {
  return {
    publishedAt: toDate(card.publishedAt),
    sourceCreatedAt: toDate(card.createdAt),
    lastChangedAt: toDate(card.lastChangedAt),
  };
}

function cardFieldValues(card: VacancyCard) {
  return {
    title: card.title,
    externalUrl: card.url,
    employerName: card.employerName,
    salaryText: card.salaryText,
    location: card.location,
    workFormats: card.workFormats,
    responsesCount: card.responsesCount,
    totalResponsesCount: card.totalResponsesCount,
  };
}

function normalizedCardValues(card: VacancyCard) {
  return {
    ...cardFieldValues(card),
    ...cardDateValues(card),
  };
}

function sameInstant(left: Date | null, right: Date | null): boolean {
  return left === null
    ? right === null
    : right !== null && left.getTime() === right.getTime();
}

function sameStringSet(left: string[] | null, right: string[] | null): boolean {
  if (left === null || right === null) {
    return left === right;
  }
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  if (leftSet.size !== rightSet.size) {
    return false;
  }
  return [...leftSet].every((value) => rightSet.has(value));
}

function cardFieldsChanged(vacancy: Vacancy, card: VacancyCard): boolean {
  const fields = cardFieldValues(card);
  return vacancy.title !== fields.title
    || vacancy.externalUrl !== fields.externalUrl
    || vacancy.employerName !== fields.employerName
    || vacancy.salaryText !== fields.salaryText
    || vacancy.location !== fields.location
    || !sameStringSet(vacancy.workFormats, fields.workFormats)
    || vacancy.responsesCount !== fields.responsesCount
    || vacancy.totalResponsesCount !== fields.totalResponsesCount;
}

function cardDatesChanged(vacancy: Vacancy, card: VacancyCard): boolean {
  const dates = cardDateValues(card);
  return !sameInstant(vacancy.publishedAt, dates.publishedAt)
    || !sameInstant(vacancy.sourceCreatedAt, dates.sourceCreatedAt)
    || !sameInstant(vacancy.lastChangedAt, dates.lastChangedAt);
}

function cardValues(card: VacancyCard, now: Date) {
  return {
    ...normalizedCardValues(card),
    sourceData: card.sourceData,
    lastSeenAt: now,
  };
}

async function findVacancy(
  tx: VacancyUpsertTransaction,
  externalId: string,
): Promise<Vacancy | undefined> {
  const [vacancy] = await tx.select().from(vacancies).where(and(
    eq(vacancies.source, HH_SOURCE),
    eq(vacancies.externalId, externalId),
  )).limit(1);
  return vacancy;
}

async function updateVacancy(
  tx: VacancyUpsertTransaction,
  vacancy: Vacancy,
  card: VacancyCard,
  now: Date,
): Promise<{ vacancy: Vacancy; change: 'updated' | 'unchanged' }> {
  const datesChanged = cardDatesChanged(vacancy, card);
  const fieldsChanged = cardFieldsChanged(vacancy, card);

  if (datesChanged || fieldsChanged) {
    const [updated] = await tx.update(vacancies).set({
      ...cardValues(card, now),
      updatedAt: now,
    }).where(eq(vacancies.id, vacancy.id)).returning();
    if (!updated) {
      throw new Error(`Vacancy ${vacancy.externalId} was not updated`);
    }
    return { vacancy: updated, change: datesChanged ? 'updated' : 'unchanged' };
  }

  const [seen] = await tx.update(vacancies).set({
    lastSeenAt: now,
  }).where(eq(vacancies.id, vacancy.id)).returning();
  if (!seen) {
    throw new Error(`Vacancy ${vacancy.externalId} was not found after conflict`);
  }
  return { vacancy: seen, change: 'unchanged' };
}

export async function upsertVacancyCards(
  tx: VacancyUpsertTransaction,
  cards: VacancyCard[],
  now: Date,
): Promise<VacancyUpsertResult> {
  const items: Vacancy[] = [];
  const changes: VacancyUpsertChange[] = [];
  let insertedCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;

  for (const card of cards) {
    let vacancy = await findVacancy(tx, card.id);

    if (!vacancy) {
      const [inserted] = await tx.insert(vacancies).values({
        source: HH_SOURCE,
        externalId: card.id,
        ...cardValues(card, now),
        firstSeenAt: now,
        createdAt: now,
        updatedAt: now,
      }).onConflictDoNothing({
        target: [vacancies.source, vacancies.externalId],
      }).returning();

      if (inserted) {
        items.push(inserted);
        changes.push({ vacancy: inserted, change: 'discovered' });
        insertedCount += 1;
        continue;
      }

      vacancy = await findVacancy(tx, card.id);
      if (!vacancy) {
        throw new Error(`Vacancy ${card.id} was not found after conflict`);
      }
    }

    const result = await updateVacancy(tx, vacancy, card, now);
    items.push(result.vacancy);
    changes.push({ vacancy: result.vacancy, change: result.change });
    if (result.change === 'updated') {
      updatedCount += 1;
    } else {
      unchangedCount += 1;
    }
  }

  return { items, changes, insertedCount, updatedCount, unchangedCount };
}

import { randomUUID } from 'node:crypto';
import { vacancyOutbox } from '../db/schema.js';
import type {
  VacancyUpsertChange,
  VacancyUpsertTransaction,
} from '../vacancies/vacancy-upsert.js';
import { createVacancyEvent } from './vacancy-event-builder.js';
import type { VacancyEvent } from './vacancy-event.js';

export interface VacancyEventOutboxRow {
  eventId: string;
  type: VacancyEvent['type'];
  vacancyId: string;
  payload: VacancyEvent;
  createdAt: Date;
}

export function buildVacancyEventOutboxRows(
  changes: VacancyUpsertChange[],
  occurredAt: Date,
  generateEventId: () => string = randomUUID,
): VacancyEventOutboxRow[] {
  const rows: VacancyEventOutboxRow[] = [];

  for (const { vacancy, change } of changes) {
    if (change === 'unchanged') {
      continue;
    }
    const type = change === 'discovered' ? 'vacancy.discovered' : 'vacancy.updated';
    const event = createVacancyEvent(type, vacancy, occurredAt, generateEventId());
    rows.push({
      eventId: event.eventId,
      type: event.type,
      vacancyId: vacancy.id,
      payload: event,
      createdAt: occurredAt,
    });
  }

  return rows;
}

export async function insertVacancyEventOutbox(
  tx: VacancyUpsertTransaction,
  changes: VacancyUpsertChange[],
  occurredAt: Date,
): Promise<void> {
  const rows = buildVacancyEventOutboxRows(changes, occurredAt);
  if (rows.length > 0) {
    await tx.insert(vacancyOutbox).values(rows);
  }
}

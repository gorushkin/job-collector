import { randomUUID } from 'node:crypto';
import type { Vacancy } from '../db/schema.js';
import {
  VACANCY_EVENT_SCHEMA_VERSION,
  type VacancyEvent,
  type VacancyEventType,
} from './vacancy-event.js';
import type { VacancyPublicSnapshot } from '../vacancies/vacancy-public.js';

function toIso(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

export function toVacancyPublicSnapshot(vacancy: Vacancy): VacancyPublicSnapshot {
  return {
    id: vacancy.id,
    source: vacancy.source,
    externalId: vacancy.externalId,
    title: vacancy.title,
    externalUrl: vacancy.externalUrl,
    employerName: vacancy.employerName,
    salaryText: vacancy.salaryText,
    location: vacancy.location,
    workFormats: vacancy.workFormats === null ? null : [...vacancy.workFormats],
    publishedAt: toIso(vacancy.publishedAt),
    sourceCreatedAt: toIso(vacancy.sourceCreatedAt),
    lastChangedAt: toIso(vacancy.lastChangedAt),
    responsesCount: vacancy.responsesCount,
    totalResponsesCount: vacancy.totalResponsesCount,
    firstSeenAt: vacancy.firstSeenAt.toISOString(),
    lastSeenAt: vacancy.lastSeenAt.toISOString(),
    createdAt: vacancy.createdAt.toISOString(),
    updatedAt: vacancy.updatedAt.toISOString(),
  };
}

export function createVacancyEvent(
  type: VacancyEventType,
  vacancy: Vacancy,
  occurredAt: Date,
  eventId: string = randomUUID(),
): VacancyEvent {
  return {
    eventId,
    type,
    schemaVersion: VACANCY_EVENT_SCHEMA_VERSION,
    occurredAt: occurredAt.toISOString(),
    vacancy: toVacancyPublicSnapshot(vacancy),
  };
}

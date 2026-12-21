import { z } from 'zod';
import { vacancyPublicSnapshotSchema } from '../vacancies/vacancy-public.js';

export const VACANCY_EVENT_SCHEMA_VERSION = 1;

export const VACANCY_EVENT_TYPES = [
  'vacancy.discovered',
  'vacancy.updated',
] as const;

export type VacancyEventType = (typeof VACANCY_EVENT_TYPES)[number];

export const vacancyEventSchema = z.strictObject({
  eventId: z.uuid(),
  type: z.enum(VACANCY_EVENT_TYPES),
  schemaVersion: z.literal(VACANCY_EVENT_SCHEMA_VERSION),
  occurredAt: z.iso.datetime(),
  vacancy: vacancyPublicSnapshotSchema,
});

export type VacancyEvent = z.infer<typeof vacancyEventSchema>;

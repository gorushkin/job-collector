import { z } from 'zod';

export const vacancyPublicFieldSchemas = {
  id: z.uuid(),
  source: z.string(),
  externalId: z.string(),
  title: z.string().nullable(),
  externalUrl: z.string(),
  employerName: z.string().nullable(),
  salaryText: z.string().nullable(),
  location: z.string().nullable(),
  workFormats: z.array(z.string()).nullable(),
  publishedAt: z.iso.datetime().nullable(),
  sourceCreatedAt: z.iso.datetime().nullable(),
  lastChangedAt: z.iso.datetime().nullable(),
  responsesCount: z.number().int().nonnegative().nullable(),
  totalResponsesCount: z.number().int().nonnegative().nullable(),
  firstSeenAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
} as const;

export const vacancyPublicSnapshotSchema = z.strictObject(vacancyPublicFieldSchemas);
export type VacancyPublicSnapshot = z.infer<typeof vacancyPublicSnapshotSchema>;

import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';
import { VACANCY_STATS_WINDOW_KEYS } from './vacancy-stats.js';

export const vacancyStatsBucketSchema = z.strictObject({
  total: z.number().int().nonnegative(),
  remote: z.number().int().nonnegative(),
  nonRemote: z.number().int().nonnegative(),
});

export const vacancyStatsWindowSchema = z.strictObject({
  window: z.enum(VACANCY_STATS_WINDOW_KEYS),
  added: vacancyStatsBucketSchema,
  updated: vacancyStatsBucketSchema,
});

export const vacancyStatsResponseSchema = z.strictObject({
  generatedAt: z.iso.datetime(),
  windows: z.array(vacancyStatsWindowSchema).length(VACANCY_STATS_WINDOW_KEYS.length),
});

export const vacancyStatsResponseOpenApiSchema = z.toJSONSchema(vacancyStatsResponseSchema, {
  target: 'openapi-3.0',
}) as unknown as SchemaObject;

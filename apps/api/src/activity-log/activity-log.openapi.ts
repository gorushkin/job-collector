import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';
import {
  ACTIVITY_LOG_EVENT_TYPES,
  SEARCH_CHANGED_FIELDS,
} from './activity-log.types.js';

export const activityLogEntrySchema = z.strictObject({
  id: z.number().int().positive(),
  occurredAt: z.iso.datetime(),
  type: z.enum(ACTIVITY_LOG_EVENT_TYPES),
  searchId: z.uuid().nullable(),
  searchName: z.string().nullable(),
  changedFields: z.array(z.enum(SEARCH_CHANGED_FIELDS)).optional(),
  enabledBefore: z.boolean().optional(),
  enabledAfter: z.boolean().optional(),
  trigger: z.enum(['manual', 'scheduled']).optional(),
  status: z.enum(['success', 'partial', 'failed']).optional(),
  fetchedCount: z.number().int().nonnegative().optional(),
  insertedCount: z.number().int().nonnegative().optional(),
  updatedCount: z.number().int().nonnegative().optional(),
  unchangedCount: z.number().int().nonnegative().optional(),
  error: z.string().nullable().optional(),
  operation: z.enum(['create', 'update', 'delete', 'start_run']).optional(),
  httpStatus: z.union([z.literal(400), z.literal(404), z.literal(409)]).optional(),
  errorCode: z.string().nullable().optional(),
});

export const activityLogResponseSchema = z.strictObject({
  mode: z.enum(['basic', 'full']),
  maxEntries: z.number().int().positive(),
  entries: z.array(activityLogEntrySchema),
});

export const activityLogResponseOpenApiSchema = z.toJSONSchema(
  activityLogResponseSchema,
  { target: 'openapi-3.0' },
) as unknown as SchemaObject;

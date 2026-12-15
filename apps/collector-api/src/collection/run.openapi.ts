import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';

export const collectionRunResponseSchema = z.strictObject({
  id: z.uuid(),
  searchId: z.uuid(),
  trigger: z.enum(['manual', 'scheduled']),
  status: z.enum(['running', 'success', 'partial', 'failed']),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  pagesFetched: z.number().int().nonnegative(),
  fetchedCount: z.number().int().nonnegative(),
  insertedCount: z.number().int().nonnegative(),
  updatedCount: z.number().int().nonnegative(),
  unchangedCount: z.number().int().nonnegative(),
  error: z.string().nullable(),
});

export const collectionRunResponseOpenApiSchema = z.toJSONSchema(
  collectionRunResponseSchema,
  { target: 'openapi-3.0' },
) as unknown as SchemaObject;

export const runInProgressErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message', 'statusCode', 'error'],
  properties: {
    errorCode: { type: 'string', enum: ['SEARCH_RUN_IN_PROGRESS'] },
    message: { type: 'string' },
    statusCode: { type: 'integer', enum: [409] },
    error: { type: 'string' },
  },
};

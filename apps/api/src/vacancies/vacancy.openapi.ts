import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';
import { VACANCY_STATUSES } from './vacancy-status.js';
import { VACANCY_NOVELTY_VALUES } from './vacancy-novelty.js';

export const vacancyResponseSchema = z.strictObject({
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
  status: z.enum(VACANCY_STATUSES),
  novelty: z.enum(VACANCY_NOVELTY_VALUES).nullable(),
});

export const vacancyResponseOpenApiSchema = z.toJSONSchema(vacancyResponseSchema, {
  target: 'openapi-3.0',
}) as unknown as SchemaObject;

export const vacancyPageResponseSchema = z.strictObject({
  items: z.array(vacancyResponseSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().min(1).max(100),
});

export const vacancyPageResponseOpenApiSchema = z.toJSONSchema(vacancyPageResponseSchema, {
  target: 'openapi-3.0',
}) as unknown as SchemaObject;

export const catalogPageQueryOpenApiSchema: SchemaObject = {
  type: 'integer',
  minimum: 1,
  default: 1,
};

export const catalogLimitQueryOpenApiSchema: SchemaObject = {
  type: 'integer',
  minimum: 1,
  maximum: 100,
  default: 20,
};

export const invalidCatalogQueryErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message', 'issues'],
  properties: {
    errorCode: { type: 'string', enum: ['INVALID_CATALOG_QUERY'] },
    message: { type: 'string' },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        required: ['path', 'message'],
        properties: { path: { type: 'string' }, message: { type: 'string' } },
      },
    },
  },
};

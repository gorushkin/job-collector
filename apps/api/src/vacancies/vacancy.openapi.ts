import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';
import { VACANCY_STATUSES } from './vacancy-status.js';
import { VACANCY_NOVELTY_VALUES } from './vacancy-novelty.js';
import { vacancyPublicFieldSchemas } from './vacancy-public.js';
import { VACANCY_CATALOG_SORTS } from './vacancy.validation.js';

export const vacancyResponseSchema = z.strictObject({
  ...vacancyPublicFieldSchemas,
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

export const catalogSortQueryOpenApiSchema: SchemaObject = {
  type: 'string',
  enum: [...VACANCY_CATALOG_SORTS],
  default: 'publishedAt',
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

export const invalidVacancyIdErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message', 'issues'],
  properties: {
    errorCode: { type: 'string', enum: ['INVALID_VACANCY_ID'] },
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

export const vacancyNotFoundErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message'],
  properties: {
    errorCode: { type: 'string', enum: ['VACANCY_NOT_FOUND'] },
    message: { type: 'string' },
  },
};

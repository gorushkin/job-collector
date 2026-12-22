import type { SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';
import { vacancyResponseSchema } from '../vacancies/vacancy.openapi.js';
import { VACANCY_CHANGE_KINDS } from '../vacancies/vacancy-upsert.js';
import { interactiveSearchRequestSchema } from './interactive-search.validation.js';

export const interactiveSearchVacancyResponseSchema = vacancyResponseSchema.extend({
  changeKind: z.enum(VACANCY_CHANGE_KINDS),
});

export const interactiveSearchResponseSchema = z.strictObject({
  items: z.array(interactiveSearchVacancyResponseSchema),
  page: z.number().int().positive(),
  hasNextPage: z.boolean().nullable(),
});

export const interactiveSearchResponseOpenApiSchema = z.toJSONSchema(
  interactiveSearchResponseSchema,
  { target: 'openapi-3.0' },
) as unknown as SchemaObject;

export const interactiveSearchBodySchema = z.toJSONSchema(interactiveSearchRequestSchema, {
  io: 'input',
  target: 'openapi-3.0',
}) as unknown as SchemaObject;

export const invalidInteractiveSearchErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message', 'issues'],
  properties: {
    errorCode: { type: 'string', enum: ['INVALID_SEARCH_QUERY'] },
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

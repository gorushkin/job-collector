import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';
import { collectionRunResponseSchema } from '../collection/run.openapi.js';
import { createSearchSchema, patchSearchSchema } from './search.validation.js';

export const searchResponseSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  enabled: z.boolean(),
  intervalSeconds: z.number().int().positive(),
  filters: z.strictObject({
    text: z.string().min(1),
    excluded_text: z.string().min(1).optional(),
    area: z.string().regex(/^[1-9]\d*$/).optional(),
    professional_role: z.string().regex(/^[1-9]\d*$/).optional(),
    search_field: z.array(z.enum(['name', 'company_name', 'description'])),
    experience: z.array(z.enum(['noExperience', 'between1And3', 'between3And6', 'moreThan6'])),
    work_format: z.array(z.enum(['ON_SITE', 'REMOTE', 'HYBRID', 'FIELD_WORK'])),
    search_period: z.enum(['0', '1', '3', '7']).optional(),
    order_by: z.literal('publication_time').optional(),
  }),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  lastRun: collectionRunResponseSchema.nullable(),
});

export const searchResponseOpenApiSchema = z.toJSONSchema(searchResponseSchema, {
  target: 'openapi-3.0',
}) as unknown as SchemaObject;

export const searchesResponseOpenApiSchema: SchemaObject = {
  type: 'array',
  items: searchResponseOpenApiSchema,
};

export const invalidSearchErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message', 'issues'],
  properties: {
    errorCode: { type: 'string', enum: ['INVALID_SEARCH_CONFIGURATION'] },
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

export const standardErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['message', 'error', 'statusCode'],
  properties: {
    message: { type: 'string' },
    error: { type: 'string' },
    statusCode: { type: 'integer' },
  },
};

export const createSearchBodySchema = z.toJSONSchema(createSearchSchema, {
  io: 'input',
  target: 'openapi-3.0',
}) as unknown as SchemaObject;

export const patchSearchBodySchema = z.toJSONSchema(patchSearchSchema, {
  io: 'input',
  target: 'openapi-3.0',
}) as unknown as SchemaObject;

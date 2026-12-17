import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

const unique = <T>(values: T[]): T[] => [...new Set(values)];
const choice = <T extends readonly [string, ...string[]]>(values: T) =>
  z.array(z.enum(values)).default([]).transform(unique);

export const searchFiltersSchema = z.object({
  text: z.string().trim().min(1),
  excluded_text: z.string().trim().min(1).optional(),
  area: z.string().regex(/^[1-9]\d*$/).optional(),
  professional_role: z.string().regex(/^[1-9]\d*$/).optional(),
  search_field: choice(['name', 'company_name', 'description']),
  experience: choice(['noExperience', 'between1And3', 'between3And6', 'moreThan6']),
  work_format: choice(['ON_SITE', 'REMOTE', 'HYBRID', 'FIELD_WORK']),
  search_period: z.enum(['0', '1', '3', '7']).optional(),
  order_by: z.literal('publication_time').optional(),
}).strict();

const interval = z.number().int().positive().max(2147483647);

export const createSearchSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().nullable().optional(),
  intervalSeconds: interval,
  filters: searchFiltersSchema,
  enabled: z.boolean().optional(),
}).strict();

export const patchSearchSchema = z.object({
  name: z.string().trim().min(1).optional(),
  description: z.string().nullable().optional(),
  intervalSeconds: interval.optional(),
  filters: searchFiltersSchema.optional(),
  enabled: z.boolean().optional(),
}).strict();

export type SearchFilters = z.output<typeof searchFiltersSchema>;
export type CreateSearch = z.output<typeof createSearchSchema>;
export type PatchSearch = z.output<typeof patchSearchSchema>;

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({
      errorCode: 'INVALID_SEARCH_CONFIGURATION',
      message: 'Invalid search configuration',
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }
  return result.data;
}

export const parseCreateSearch = (input: unknown): CreateSearch => parse(createSearchSchema, input);
export const parsePatchSearch = (input: unknown): PatchSearch => parse(patchSearchSchema, input);

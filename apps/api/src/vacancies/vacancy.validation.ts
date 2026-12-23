import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export const VACANCY_CATALOG_SORTS = [
  'publishedAt',
  'lastChangedAt',
  'sourceCreatedAt',
] as const;

export type VacancyCatalogSort = (typeof VACANCY_CATALOG_SORTS)[number];

export const catalogQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(VACANCY_CATALOG_SORTS).default('publishedAt'),
});

export type CatalogQuery = z.output<typeof catalogQuerySchema>;

function validationIssues(error: z.ZodError) {
  return error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        path: [...issue.path, key].join('.'),
        message: issue.message,
      }));
    }
    return [{
      path: issue.path.join('.'),
      message: issue.message,
    }];
  });
}

export function parseCatalogQuery(input: unknown): CatalogQuery {
  const result = catalogQuerySchema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({
      errorCode: 'INVALID_CATALOG_QUERY',
      message: 'Invalid catalog query',
      issues: validationIssues(result.error),
    });
  }
  return result.data;
}

const vacancyIdSchema = z.uuid();

export function parseVacancyId(input: unknown): string {
  const result = vacancyIdSchema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({
      errorCode: 'INVALID_VACANCY_ID',
      message: 'Invalid vacancy id',
      issues: validationIssues(result.error).map((issue) => ({
        ...issue,
        path: issue.path || 'id',
      })),
    });
  }
  return result.data;
}

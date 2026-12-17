import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { searchFiltersSchema } from '../searches/search.validation.js';

export const interactiveSearchRequestSchema = z.strictObject({
  filters: searchFiltersSchema,
  page: z.number().int().min(1).default(1),
});

export type InteractiveSearchRequest = z.output<typeof interactiveSearchRequestSchema>;

export function parseInteractiveSearchRequest(input: unknown): InteractiveSearchRequest {
  const result = interactiveSearchRequestSchema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({
      errorCode: 'INVALID_SEARCH_QUERY',
      message: 'Invalid search query',
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }
  return result.data;
}

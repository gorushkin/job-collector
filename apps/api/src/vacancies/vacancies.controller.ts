import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  catalogLimitQueryOpenApiSchema,
  catalogPageQueryOpenApiSchema,
  invalidCatalogQueryErrorOpenApiSchema,
  vacancyPageResponseOpenApiSchema,
} from './vacancy.openapi.js';
import { vacancyStatsResponseOpenApiSchema } from './vacancy-stats.openapi.js';
import { parseCatalogQuery } from './vacancy.validation.js';
import { VacanciesService } from './vacancies.service.js';
import { ApiKeyProtected } from '../auth/api-key.openapi.js';

@ApiKeyProtected()
@Controller('api/v1/vacancies')
@ApiTags('vacancies')
export class VacanciesController {
  constructor(private readonly vacancies: VacanciesService) {}

  @Get()
  @ApiOperation({ summary: 'Получить общий каталог вакансий' })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Номер страницы, начиная с 1',
    schema: catalogPageQueryOpenApiSchema,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Размер страницы от 1 до 100',
    schema: catalogLimitQueryOpenApiSchema,
  })
  @ApiResponse({ status: 200, schema: vacancyPageResponseOpenApiSchema })
  @ApiResponse({ status: 400, schema: invalidCatalogQueryErrorOpenApiSchema })
  list(@Query() query: unknown) {
    return this.vacancies.list(parseCatalogQuery(query));
  }

  @Get('stats')
  @ApiOperation({ summary: 'Получить статистику вакансий по окнам' })
  @ApiResponse({ status: 200, schema: vacancyStatsResponseOpenApiSchema })
  stats() {
    return this.vacancies.stats();
  }
}

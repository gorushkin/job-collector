import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  catalogLimitQueryOpenApiSchema,
  catalogPageQueryOpenApiSchema,
  catalogSortQueryOpenApiSchema,
  invalidCatalogQueryErrorOpenApiSchema,
  invalidVacancyIdErrorOpenApiSchema,
  vacancyPageResponseOpenApiSchema,
  vacancyNotFoundErrorOpenApiSchema,
  vacancyResponseOpenApiSchema,
} from './vacancy.openapi.js';
import { vacancyStatsResponseOpenApiSchema } from './vacancy-stats.openapi.js';
import { parseCatalogQuery, parseVacancyId } from './vacancy.validation.js';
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
  @ApiQuery({
    name: 'sort',
    required: false,
    description: 'Поле сортировки каталога: publishedAt, lastChangedAt или sourceCreatedAt',
    schema: catalogSortQueryOpenApiSchema,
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

  @Get(':id')
  @ApiOperation({ summary: 'Получить вакансию каталога по ID' })
  @ApiParam({
    name: 'id',
    description: 'UUID вакансии каталога',
    type: 'string',
    format: 'uuid',
  })
  @ApiResponse({ status: 200, schema: vacancyResponseOpenApiSchema })
  @ApiResponse({ status: 400, schema: invalidVacancyIdErrorOpenApiSchema })
  @ApiResponse({ status: 404, schema: vacancyNotFoundErrorOpenApiSchema })
  async get(@Param('id') id: string) {
    const vacancy = await this.vacancies.findById(parseVacancyId(id));
    if (vacancy === null) {
      throw new NotFoundException({
        errorCode: 'VACANCY_NOT_FOUND',
        message: 'Vacancy not found',
      });
    }
    return vacancy;
  }
}

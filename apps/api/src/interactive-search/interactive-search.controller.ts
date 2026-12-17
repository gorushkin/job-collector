import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { hhConnectorDiagnosticsErrorOpenApiSchema } from '../collection/hh-connector-diagnostics.openapi.js';
import { InteractiveSearchService } from './interactive-search.service.js';
import {
  interactiveSearchBodySchema,
  interactiveSearchResponseOpenApiSchema,
  invalidInteractiveSearchErrorOpenApiSchema,
} from './interactive-search.openapi.js';
import { parseInteractiveSearchRequest } from './interactive-search.validation.js';
import { ApiKeyProtected } from '../auth/api-key.openapi.js';

@ApiKeyProtected()
@Controller('api/v1/search')
@ApiTags('search')
export class InteractiveSearchController {
  constructor(private readonly searchService: InteractiveSearchService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Получить страницу результатов поиска по фильтрам' })
  @ApiBody({
    description:
      'Фильтры HH Connector и номер страницы. Запрос выполняет один вызов коннектора '
      + 'и обновляет найденные вакансии в общем каталоге.',
    schema: interactiveSearchBodySchema,
  })
  @ApiResponse({ status: 200, schema: interactiveSearchResponseOpenApiSchema })
  @ApiResponse({ status: 400, schema: invalidInteractiveSearchErrorOpenApiSchema })
  @ApiResponse({ status: 502, schema: hhConnectorDiagnosticsErrorOpenApiSchema })
  search(@Body() body: unknown) {
    return this.searchService.search(parseInteractiveSearchRequest(body));
  }
}

import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { standardErrorOpenApiSchema } from '../searches/search.openapi.js';
import { CollectionService } from './collection.service.js';
import {
  collectionRunResponseOpenApiSchema,
  runInProgressErrorOpenApiSchema,
} from './run.openapi.js';
import { ApiKeyProtected } from '../auth/api-key.openapi.js';

@ApiKeyProtected()
@Controller('api/v1/searches')
@ApiTags('runs')
export class RunsController {
  constructor(private readonly collectionService: CollectionService) {}

  @Post(':id/runs')
  @HttpCode(202)
  @ApiOperation({ summary: 'Запустить ручной сбор поиска' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 202, schema: collectionRunResponseOpenApiSchema })
  @ApiResponse({ status: 400, schema: standardErrorOpenApiSchema })
  @ApiResponse({ status: 404, schema: standardErrorOpenApiSchema })
  @ApiResponse({ status: 409, schema: runInProgressErrorOpenApiSchema })
  start(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.collectionService.startManualRun(id);
  }

  @Get(':id/runs/:runId')
  @ApiOperation({ summary: 'Получить состояние запуска сбора' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiParam({ name: 'runId', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, schema: collectionRunResponseOpenApiSchema })
  @ApiResponse({ status: 400, schema: standardErrorOpenApiSchema })
  @ApiResponse({ status: 404, schema: standardErrorOpenApiSchema })
  get(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('runId', new ParseUUIDPipe()) runId: string,
  ) {
    return this.collectionService.getRun(id, runId);
  }
}

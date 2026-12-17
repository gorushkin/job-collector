import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  hhConnectorDiagnosticsErrorOpenApiSchema,
  hhConnectorDiagnosticsResponseOpenApiSchema,
} from './hh-connector-diagnostics.openapi.js';
import { HhConnectorDiagnosticsService } from './hh-connector-diagnostics.service.js';
import { ApiKeyProtected } from '../auth/api-key.openapi.js';

@ApiKeyProtected()
@Controller('api/v1/hh-connector')
@ApiTags('diagnostics')
export class HhConnectorDiagnosticsController {
  constructor(private readonly diagnosticsService: HhConnectorDiagnosticsService) {}

  @Get('diagnostics')
  @ApiOperation({ summary: 'Получить диагностику HH Connector' })
  @ApiOkResponse({ schema: hhConnectorDiagnosticsResponseOpenApiSchema })
  @ApiResponse({ status: 502, schema: hhConnectorDiagnosticsErrorOpenApiSchema })
  get() {
    return this.diagnosticsService.getDiagnostics();
  }
}

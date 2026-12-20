import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiKeyProtected } from '../auth/api-key.openapi.js';
import { activityLogResponseOpenApiSchema } from './activity-log.openapi.js';
import { ActivityLogService } from './activity-log.service.js';

@ApiKeyProtected()
@Controller('api/v1/logs')
@ApiTags('logs')
export class ActivityLogController {
  constructor(private readonly activityLog: ActivityLogService) {}

  @Get()
  @ApiOperation({ summary: 'Получить журнал событий Collector API' })
  @ApiOkResponse({ schema: activityLogResponseOpenApiSchema })
  get() {
    return this.activityLog.snapshot();
  }
}

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiKeyGuard } from './auth/api-key.guard.js';
import { CollectionSchedulerService } from './collection/collection-scheduler.service.js';
import { CollectionService } from './collection/collection.service.js';
import { HhConnectorClient } from './collection/hh-connector.client.js';
import { HhConnectorDiagnosticsController } from './collection/hh-connector-diagnostics.controller.js';
import { HhConnectorDiagnosticsService } from './collection/hh-connector-diagnostics.service.js';
import { RunsController } from './collection/runs.controller.js';
import { CollectorConfigService } from './config/collector-config.service.js';
import { DatabaseService } from './db/database.service.js';
import { HealthController } from './health/health.controller.js';
import { InteractiveSearchController } from './interactive-search/interactive-search.controller.js';
import { InteractiveSearchService } from './interactive-search/interactive-search.service.js';
import { SearchesController } from './searches/searches.controller.js';
import { SearchesService } from './searches/searches.service.js';
import { VacanciesController } from './vacancies/vacancies.controller.js';
import { VacanciesService } from './vacancies/vacancies.service.js';

@Module({
  controllers: [
    SearchesController,
    RunsController,
    VacanciesController,
    HhConnectorDiagnosticsController,
    InteractiveSearchController,
    HealthController,
  ],
  providers: [
    DatabaseService,
    SearchesService,
    VacanciesService,
    CollectorConfigService,
    HhConnectorClient,
    HhConnectorDiagnosticsService,
    CollectionService,
    CollectionSchedulerService,
    InteractiveSearchService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})
export class AppModule {}

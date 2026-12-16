import { Module } from '@nestjs/common';
import { CollectionService } from './collection/collection.service.js';
import { HhConnectorClient } from './collection/hh-connector.client.js';
import { HhConnectorDiagnosticsController } from './collection/hh-connector-diagnostics.controller.js';
import { HhConnectorDiagnosticsService } from './collection/hh-connector-diagnostics.service.js';
import { RunsController } from './collection/runs.controller.js';
import { CollectorConfigService } from './config/collector-config.service.js';
import { DatabaseService } from './db/database.service.js';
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
  ],
  providers: [
    DatabaseService,
    SearchesService,
    VacanciesService,
    CollectorConfigService,
    HhConnectorClient,
    HhConnectorDiagnosticsService,
    CollectionService,
  ],
})
export class AppModule {}

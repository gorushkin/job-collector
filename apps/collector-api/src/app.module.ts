import { Module } from '@nestjs/common';
import { CollectionService } from './collection/collection.service.js';
import { HhConnectorClient } from './collection/hh-connector.client.js';
import { RunsController } from './collection/runs.controller.js';
import { CollectorConfigService } from './config/collector-config.service.js';
import { DatabaseService } from './db/database.service.js';
import { SearchesController } from './searches/searches.controller.js';
import { SearchesService } from './searches/searches.service.js';

@Module({
  controllers: [SearchesController, RunsController],
  providers: [
    DatabaseService,
    SearchesService,
    CollectorConfigService,
    HhConnectorClient,
    CollectionService,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { DatabaseService } from './db/database.service.js';
import { SearchesController } from './searches/searches.controller.js';
import { SearchesService } from './searches/searches.service.js';

@Module({
  controllers: [SearchesController],
  providers: [DatabaseService, SearchesService],
})
export class AppModule {}

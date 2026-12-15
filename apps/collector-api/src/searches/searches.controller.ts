import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { parseCreateSearch, parsePatchSearch } from './search.validation.js';
import { SearchesService } from './searches.service.js';

@Controller('api/v1/searches')
export class SearchesController {
  constructor(private readonly searches: SearchesService) {}

  @Post()
  create(@Body() body: unknown) {
    return this.searches.create(parseCreateSearch(body));
  }

  @Get()
  list() {
    return this.searches.list();
  }

  @Get(':id')
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.searches.get(id);
  }

  @Patch(':id')
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    return this.searches.update(id, parsePatchSearch(body));
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.searches.remove(id);
  }
}

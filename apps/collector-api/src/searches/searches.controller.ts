import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import {
  createSearchBodySchema,
  invalidSearchErrorOpenApiSchema,
  patchSearchBodySchema,
  searchResponseOpenApiSchema,
  searchesResponseOpenApiSchema,
  standardErrorOpenApiSchema,
} from "./search.openapi.js";
import { parseCreateSearch, parsePatchSearch } from "./search.validation.js";
import { SearchesService } from "./searches.service.js";
import { ApiKeyProtected } from '../auth/api-key.openapi.js';

@ApiKeyProtected()
@Controller("api/v1/searches")
@ApiTags("searches")
export class SearchesController {
  constructor(private readonly searches: SearchesService) {}

  @Post()
  @ApiOperation({ summary: "Создать выключенный поиск" })
  @ApiBody({
    description:
      "Новый поиск всегда выключен; переданное enabled игнорируется.",
    schema: createSearchBodySchema,
  })
  @ApiResponse({ status: 201, schema: searchResponseOpenApiSchema })
  @ApiResponse({ status: 400, schema: invalidSearchErrorOpenApiSchema })
  create(@Body() body: unknown) {
    return this.searches.create(parseCreateSearch(body));
  }

  @Get()
  @ApiOperation({ summary: "Получить список поисков" })
  @ApiResponse({ status: 200, schema: searchesResponseOpenApiSchema })
  list() {
    return this.searches.list();
  }

  @Get(":id")
  @ApiOperation({ summary: "Получить поиск по ID" })
  @ApiParam({ name: "id", type: "string", format: "uuid" })
  @ApiResponse({ status: 200, schema: searchResponseOpenApiSchema })
  @ApiResponse({ status: 400, schema: standardErrorOpenApiSchema })
  @ApiResponse({ status: 404, schema: standardErrorOpenApiSchema })
  get(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.searches.get(id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Изменить поиск" })
  @ApiParam({ name: "id", type: "string", format: "uuid" })
  @ApiBody({
    description:
      "Переданные поля изменяются; объект filters заменяется целиком.",
    schema: patchSearchBodySchema,
  })
  @ApiResponse({ status: 200, schema: searchResponseOpenApiSchema })
  @ApiResponse({
    status: 400,
    schema: {
      oneOf: [invalidSearchErrorOpenApiSchema, standardErrorOpenApiSchema],
    },
  })
  @ApiResponse({ status: 404, schema: standardErrorOpenApiSchema })
  update(@Param("id", new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    return this.searches.update(id, parsePatchSearch(body));
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Удалить поиск" })
  @ApiParam({ name: "id", type: "string", format: "uuid" })
  @ApiResponse({ status: 204, description: "Поиск удалён" })
  @ApiResponse({ status: 400, schema: standardErrorOpenApiSchema })
  @ApiResponse({ status: 404, schema: standardErrorOpenApiSchema })
  remove(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.searches.remove(id);
  }
}

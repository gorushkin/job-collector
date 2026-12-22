# api-documentation Specification

## Purpose

Предоставляет разработчикам интерактивное описание действующего Collector API и машинно-читаемый контракт, который сохраняется актуальным при изменении маршрутов.

## Requirements

### Requirement: Доступность документации вне production
Collector API SHALL предоставлять Swagger UI по `/docs` и OpenAPI JSON по `/docs-json` в окружениях разработки и тестирования. В production оба маршрута MUST быть недоступны по умолчанию.

#### Scenario: Просмотр в разработке
- **WHEN** разработчик открывает `/docs` или `/docs-json` в окружении разработки
- **THEN** система возвращает соответственно интерактивную страницу или корректный OpenAPI-документ

#### Scenario: Production без документации
- **WHEN** клиент запрашивает `/docs` или `/docs-json` в production
- **THEN** система отвечает `404` и не выдаёт страницу или схему документации

### Requirement: Документирование действующего API
OpenAPI-документ SHALL включать каждый действующий HTTP-маршрут Collector API с методом, путём, параметрами, телом запроса, успешными ответами и применимыми ошибками. Описанные ограничения полей MUST соответствовать принимаемым API данным.

#### Scenario: Текущие маршруты поисков
- **WHEN** клиент получает `/docs-json`
- **THEN** документ содержит `POST` и `GET` для `/api/v1/searches`, а также `GET`, `PATCH` и `DELETE` для `/api/v1/searches/{id}`

#### Scenario: Маршруты ручного запуска
- **WHEN** клиент получает `/docs-json`
- **THEN** документ содержит `POST` для `/api/v1/searches/{id}/runs` и `GET` для `/api/v1/searches/{id}/runs/{runId}` с успешными ответами `202` и `200`

#### Scenario: Запросы и ответы поисков
- **WHEN** разработчик смотрит операции поисков
- **THEN** документ описывает допустимые фильтры, обязательность и ограничения полей, UUID параметра `id`, тело ответов, поле `lastRun` и статусы `200`, `201`, `204`, `400` и `404` там, где они применимы

#### Scenario: Запуски сбора
- **WHEN** разработчик смотрит операции запусков
- **THEN** документ описывает объект запуска, значения статусов, `trigger` и применимые ошибки `400`, `404` и `409`

#### Scenario: Маршруты каталога вакансий
- **WHEN** клиент получает `/docs-json`
- **THEN** документ содержит `GET` для `/api/v1/vacancies` с параметрами `page` и `limit`, схемой ответа с `items`, `total`, `page`, `limit` и ошибкой `400`

#### Scenario: Новый маршрут или изменённый контракт
- **WHEN** в Collector API добавляют маршрут или меняют принимаемое поле, ответ либо статус
- **THEN** проверка проекта выявляет отсутствие или несоответствие соответствующего описания OpenAPI до завершения изменения

### Requirement: Документирование полей карточки вакансии
OpenAPI-схема ответа `GET /api/v1/vacancies` SHALL включать поля `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount`, `workFormats`, `novelty` и `status`, SHALL описывать `title` как nullable и SHALL описывать `status` как обязательное поле со значениями `c5min`, `c1h`, `c24h`, `u5min`, `u1h`, `u24h`, `old`, `unknown`. Документ SHALL описывать `workFormats` как массив строк или `null`, допускающий неизвестные строковые коды, а `novelty` — как поле со значениями `H`, `D`, `W`, `M` или `null`. Схема элемента `items` ответа `POST /api/v1/search` SHALL включать поля схемы каталога и дополнительное обязательное поле `changeKind` со значениями `discovered`, `updated` и `unchanged`, не допускающее `null`. Документ MUST NOT описывать `sourceData` как поле ответа каталога и MUST NOT описывать `changeKind` как поле элемента ответа `GET /api/v1/vacancies`. Ограничения полей MUST соответствовать фактическому ответу Collector API.

#### Scenario: Расширенная схема каталога
- **WHEN** клиент получает `/docs-json`
- **THEN** схема элемента `items` у `GET /api/v1/vacancies` содержит `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount`, `workFormats`, `novelty` и `status`

#### Scenario: Схема форматов и новизны
- **WHEN** разработчик смотрит схему ответа `GET /api/v1/vacancies`
- **THEN** `workFormats` описано как массив строк или `null` без ограничения известными кодами, а `novelty` — как поле со значениями `H`, `D`, `W` и `M`, допускающее `null`

#### Scenario: Схема статуса каталога
- **WHEN** разработчик смотрит схему ответа `GET /api/v1/vacancies`
- **THEN** поле `status` описано как обязательное, не допускающее `null`, со значениями `c5min`, `c1h`, `c24h`, `u5min`, `u1h`, `u24h`, `old` и `unknown`

#### Scenario: Nullable title
- **WHEN** разработчик смотрит схему ответа каталога
- **THEN** поле `title` описано как допускающее `null`

#### Scenario: sourceData не входит в ответ каталога
- **WHEN** разработчик смотрит схему ответа `GET /api/v1/vacancies`
- **THEN** поле `sourceData` в ней отсутствует

#### Scenario: changeKind в схеме интерактивного поиска
- **WHEN** разработчик смотрит схему элемента `items` у `POST /api/v1/search`
- **THEN** поле `changeKind` описано как обязательное, не допускающее `null`, со значениями `discovered`, `updated` и `unchanged`

#### Scenario: changeKind отсутствует в схеме каталога
- **WHEN** разработчик смотрит схему элемента `items` у `GET /api/v1/vacancies`
- **THEN** поле `changeKind` в ней отсутствует

### Requirement: Документирование маршрута диагностики HH Connector
OpenAPI-документ SHALL описывать `GET /api/v1/hh-connector/diagnostics` с успешным ответом `200` и схемой `startedAt`, `summary` и `history`, а также ошибкой `502` с кодами `HH_CONNECTOR_UNAVAILABLE`, `HH_CONNECTOR_TIMEOUT`, `HH_CONNECTOR_HTTP_<status>` и `HH_CONNECTOR_INVALID_RESPONSE`. Описание MUST соответствовать фактическому ответу Collector API и не должно раскрывать API-ключ или базовый адрес коннектора.

#### Scenario: Маршрут диагностики в OpenAPI
- **WHEN** клиент получает `/docs-json`
- **THEN** документ содержит `GET` для `/api/v1/hh-connector/diagnostics`, схему ответа со `startedAt`, `summary` и `history` и ошибку `502`

#### Scenario: Секреты в документации
- **WHEN** разработчик смотрит описание маршрута диагностики
- **THEN** документация не содержит API-ключ или базовый адрес HH Connector

### Requirement: Документирование маршрута интерактивного поиска
OpenAPI-документ SHALL содержать `POST /api/v1/search` с телом `{ filters, page }`, где `filters` описаны по контракту фильтров сохранённого поиска, а `page` — целое число не меньше 1 со значением по умолчанию 1. Документ SHALL описывать успешный ответ `200` с `items`, `page` и `hasNextPage` (`boolean` или `null`), а `items` — по схеме вакансии каталога без `sourceData` и с обязательным полем `changeKind` со значениями `discovered`, `updated` и `unchanged`. Документ SHALL описывать `400` с `INVALID_SEARCH_QUERY` и `502` с кодами ошибок HH Connector. Описание MUST соответствовать фактическому контракту маршрута.

#### Scenario: Маршрут интерактивного поиска в OpenAPI
- **WHEN** клиент получает `/docs-json`
- **THEN** документ содержит `POST /api/v1/search` с телом и схемой успешного ответа

#### Scenario: Схема элементов
- **WHEN** разработчик смотрит схему ответа интерактивного поиска
- **THEN** `items` содержит поля вакансии каталога и обязательное `changeKind`, `hasNextPage` допускает `null`, а `sourceData` отсутствует

#### Scenario: Ошибки интерактивного поиска
- **WHEN** разработчик смотрит описание маршрута интерактивного поиска
- **THEN** документ описывает `400` с `INVALID_SEARCH_QUERY` и `502` с применимыми кодами ошибок HH Connector

### Requirement: Документирование маршрута журнала
OpenAPI-документ SHALL описывать `GET /api/v1/logs` с успешным ответом `200` и схемой, содержащей `mode`, `maxEntries` и `entries`, а также ответ `401` для защищённого маршрута. Документ SHALL описывать запись журнала с полями `id`, `occurredAt`, `type`, `searchId`, `searchName` и зависящими от типа полями `changedFields`, `enabledBefore`, `enabledAfter`, `trigger`, `status`, `fetchedCount`, `insertedCount`, `updatedCount`, `unchangedCount`, `error`, `operation`, `httpStatus` и `errorCode`. Документ SHALL перечислять типы событий и режимы `basic` и `full`. Описание MUST соответствовать фактическому ответу Collector API и MUST NOT содержать значения ключей доступа.

#### Scenario: Маршрут журнала в OpenAPI
- **WHEN** клиент получает `/docs-json` вне production
- **THEN** документ содержит `GET` для `/api/v1/logs` с ответом `200` и схемой с `mode`, `maxEntries` и `entries`

#### Scenario: Схема записи журнала
- **WHEN** разработчик смотрит схему ответа маршрута журнала
- **THEN** схема описывает общие поля записи, типы событий и зависящие от типа поля

#### Scenario: Защита маршрута журнала
- **WHEN** разработчик смотрит описание маршрута журнала
- **THEN** документ описывает ответ `401` и не содержит значений ключей доступа

### Requirement: Документирование маршрута статистики вакансий
OpenAPI-документ SHALL описывать `GET /api/v1/vacancies/stats` с успешным ответом `200` и схемой, содержащей `generatedAt` и `windows` с окнами `1h`, `6h` и `24h`, где каждое окно содержит `added` и `updated`, а каждый из них — `total`, `remote` и `nonRemote`. Документ SHALL описывать ответ `401` для защищённого маршрута, как у остальных маршрутов `/api/v1/*`. Описание MUST соответствовать фактическому ответу Collector API и MUST NOT содержать значений API-ключа доступа. Документ MUST NOT описывать недельное окно (`7d`, `1w` или иное) и параметры запроса, меняющие окна.

#### Scenario: Маршрут статистики в OpenAPI
- **WHEN** клиент получает `/docs-json` вне production
- **THEN** документ содержит `GET` для `/api/v1/vacancies/stats` с ответом `200` и схемой с `generatedAt` и `windows`

#### Scenario: Схема окон и разбивки
- **WHEN** разработчик смотрит схему ответа маршрута статистики
- **THEN** схема описывает три окна `1h`, `6h` и `24h`, а для каждого — `added` и `updated` с полями `total`, `remote` и `nonRemote`

#### Scenario: Защита маршрута статистики
- **WHEN** разработчик смотрит описание маршрута статистики
- **THEN** документ описывает ответ `401` и не содержит значений ключей доступа

#### Scenario: Недельное окно не документируется
- **WHEN** разработчик смотрит описание маршрута статистики
- **THEN** в документе нет недельного окна и параметров, меняющих набор окон

### Requirement: Документирование маршрута вакансии по ID
OpenAPI-документ SHALL описывать `GET /api/v1/vacancies/{id}` с UUID-параметром пути `id`, успешным ответом `200` и схемой, совпадающей со схемой элемента `items` ответа `GET /api/v1/vacancies`, включая обязательное поле `status`, поле `novelty` со значениями `H`, `D`, `W`, `M` или `null`, а также nullable-поля карточки. Документ SHALL описывать ошибку `400` с кодом `INVALID_VACANCY_ID` для некорректного UUID, ошибку `404` с кодом `VACANCY_NOT_FOUND` для отсутствующей вакансии и ответ `401` для защищённого маршрута. Документ MUST NOT описывать `sourceData` и `changeKind` как поля ответа этого маршрута. Описание MUST соответствовать фактическому ответу Collector API.

#### Scenario: Маршрут вакансии по ID
- **WHEN** клиент получает `/docs-json`
- **THEN** документ содержит `GET` для `/api/v1/vacancies/{id}` с параметром пути `id` формата UUID и успешным ответом `200`

#### Scenario: Схема ответа одной вакансии
- **WHEN** разработчик смотрит схему ответа `GET /api/v1/vacancies/{id}`
- **THEN** она содержит те же поля, что элемент `items` каталога, включая `status` и `novelty`, и не содержит `sourceData` и `changeKind`

#### Scenario: Ошибки маршрута вакансии по ID
- **WHEN** разработчик смотрит операции `GET /api/v1/vacancies/{id}`
- **THEN** документ описывает `400` с `INVALID_VACANCY_ID`, `404` с `VACANCY_NOT_FOUND` и `401` для защищённого маршрута

#### Scenario: sourceData не входит в ответ одной вакансии
- **WHEN** разработчик смотрит схему успешного ответа `GET /api/v1/vacancies/{id}`
- **THEN** поле `sourceData` в ней отсутствует


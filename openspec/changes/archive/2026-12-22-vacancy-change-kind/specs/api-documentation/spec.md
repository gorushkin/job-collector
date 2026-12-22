## MODIFIED Requirements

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

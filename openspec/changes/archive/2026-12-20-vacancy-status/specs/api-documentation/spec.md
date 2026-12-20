## MODIFIED Requirements

### Requirement: Документирование полей карточки вакансии
OpenAPI-схема ответа `GET /api/v1/vacancies` SHALL включать поля `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount` и `status`, SHALL описывать `title` как nullable и SHALL описывать `status` как обязательное поле со значениями `c5min`, `c1h`, `c24h`, `u5min`, `u1h`, `u24h`, `old`, `unknown`. Документ MUST NOT описывать `sourceData` как поле ответа каталога. Ограничения полей MUST соответствовать фактическому ответу Collector API.

#### Scenario: Расширенная схема каталога
- **WHEN** клиент получает `/docs-json`
- **THEN** схема элемента `items` у `GET /api/v1/vacancies` содержит `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount` и `status`

#### Scenario: Схема статуса каталога
- **WHEN** разработчик смотрит схему ответа `GET /api/v1/vacancies`
- **THEN** поле `status` описано как обязательное, не допускающее `null`, со значениями `c5min`, `c1h`, `c24h`, `u5min`, `u1h`, `u24h`, `old` и `unknown`

#### Scenario: Nullable title
- **WHEN** разработчик смотрит схему ответа каталога
- **THEN** поле `title` описано как допускающее `null`

#### Scenario: sourceData не входит в ответ каталога
- **WHEN** разработчик смотрит схему ответа `GET /api/v1/vacancies`
- **THEN** поле `sourceData` в ней отсутствует

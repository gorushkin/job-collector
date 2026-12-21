## MODIFIED Requirements

### Requirement: Документирование полей карточки вакансии
OpenAPI-схема ответа `GET /api/v1/vacancies` SHALL включать поля `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount`, `workFormats`, `novelty` и `status`, SHALL описывать `title` как nullable и SHALL описывать `status` как обязательное поле со значениями `c5min`, `c1h`, `c24h`, `u5min`, `u1h`, `u24h`, `old`, `unknown`. Документ SHALL описывать `workFormats` как массив строк или `null`, допускающий неизвестные строковые коды, а `novelty` — как поле со значениями `H`, `D`, `W`, `M` или `null`. Эта же схема вакансии используется для элементов `POST /api/v1/search`. Документ MUST NOT описывать `sourceData` как поле ответа каталога. Ограничения полей MUST соответствовать фактическому ответу Collector API.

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

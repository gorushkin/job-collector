## ADDED Requirements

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

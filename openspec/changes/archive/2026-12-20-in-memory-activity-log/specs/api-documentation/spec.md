## ADDED Requirements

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

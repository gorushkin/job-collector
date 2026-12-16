# Spec Delta

## Purpose

Предоставляет разработчикам интерактивное описание действующего Collector API и машинно-читаемый контракт, который сохраняется актуальным при изменении маршрутов.

## ADDED Requirements

### Requirement: Документирование маршрута диагностики HH Connector
OpenAPI-документ SHALL описывать `GET /api/v1/hh-connector/diagnostics` с успешным ответом `200` и схемой `startedAt`, `summary` и `history`, а также ошибкой `502` с кодами `HH_CONNECTOR_UNAVAILABLE`, `HH_CONNECTOR_TIMEOUT`, `HH_CONNECTOR_HTTP_<status>` и `HH_CONNECTOR_INVALID_RESPONSE`. Описание MUST соответствовать фактическому ответу Collector API и не должно раскрывать API-ключ или базовый адрес коннектора.

#### Scenario: Маршрут диагностики в OpenAPI
- **WHEN** клиент получает `/docs-json`
- **THEN** документ содержит `GET` для `/api/v1/hh-connector/diagnostics`, схему ответа со `startedAt`, `summary` и `history` и ошибку `502`

#### Scenario: Секреты в документации
- **WHEN** разработчик смотрит описание маршрута диагностики
- **THEN** документация не содержит API-ключ или базовый адрес HH Connector

# Spec Delta

## Purpose

Предоставляет разработчикам интерактивное описание действующего Collector API и машинно-читаемый контракт, который сохраняется актуальным при изменении маршрутов.

## ADDED Requirements

### Requirement: Документирование полей карточки вакансии
OpenAPI-схема ответа `GET /api/v1/vacancies` SHALL включать поля `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount` и `totalResponsesCount` и SHALL описывать `title` как nullable. Документ MUST NOT описывать `sourceData` как поле ответа каталога. Ограничения полей MUST соответствовать фактическому ответу Collector API.

#### Scenario: Расширенная схема каталога
- **WHEN** клиент получает `/docs-json`
- **THEN** схема элемента `items` у `GET /api/v1/vacancies` содержит `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount` и `totalResponsesCount`

#### Scenario: Nullable title
- **WHEN** разработчик смотрит схему ответа каталога
- **THEN** поле `title` описано как допускающее `null`

#### Scenario: sourceData не входит в ответ каталога
- **WHEN** разработчик смотрит схему ответа `GET /api/v1/vacancies`
- **THEN** поле `sourceData` в ней отсутствует

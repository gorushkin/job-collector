## Why

Сейчас изменением карточки считается любое из сохранённых полей, включая счётчики откликов. Из-за этого при каждом сборе счётчики порождают `vacancy.updated`, увеличивают `updatedCount` и сдвигают `updatedAt`, хотя сама вакансия не менялась. Нужно определить степень новизны вакансии только по трём датам и наличию записи в каталоге, чтобы в очередь попадали только действительно новые и изменённые вакансии.

## What Changes

- Ввести `VacancyChangeKind` со значениями `discovered`, `updated`, `unchanged`. Значение вычисляется при обработке карточки и не хранится в БД: вакансии нет в каталоге — `discovered`; есть, любая из трёх дат (`publishedAt`, `sourceCreatedAt`, `lastChangedAt`) отличается — `updated`; есть, все три даты совпали — `unchanged`.
- При `unchanged` всё равно сохранять изменившиеся поля карточки, включая счётчики, `sourceData`, `lastSeenAt` и `updatedAt`, но не менять `VacancyChangeKind` и не создавать событие.
- Создавать событие в outbox только для `discovered` и `updated`; `unchanged` в очередь не попадает.
- Считать `updatedCount` только по `updated`, а не-датовые изменения относить к `unchangedCount`.
- Возвращать `changeKind` в каждом элементе ответа интерактивного поиска и описать поле в OpenAPI. Каталог поле `changeKind` не получает: при чтении каталога входящей карточки для сравнения нет. События продолжают различать типы через `type`.
- `updatedAt` продолжает обновляться при любом фактическом изменении сохранённых полей, поэтому правила статистики вакансий не меняются.
- Три вычисляемые оси (`status`, `novelty`, `changeKind`) остаются; их последующее упрощение вне рамок этого change.

## Capabilities

### New Capabilities

Нет.

### Modified Capabilities

- `vacancy-collection`: определение изменения вакансии и `VacancyChangeKind`, правила сохранения существующей вакансии и счётчики запуска.
- `vacancy-event-stream`: условие создания события в outbox по трём датам.
- `interactive-search`: правило обновления каталога и поле `changeKind` в элементах ответа.
- `api-documentation`: описание `changeKind` в схеме ответа интерактивного поиска.

## Impact

- `apps/api/src/vacancies/vacancy-upsert.ts`: вычисление `VacancyChangeKind` и правило обновления.
- `apps/api/src/events/vacancy-event-outbox.ts`, `apps/api/src/collection/collection.service.ts`: события и счётчики запуска.
- `apps/api/src/interactive-search/interactive-search.service.ts` и `interactive-search.openapi.ts`: поле `changeKind`.
- Тесты сбора, событий и интерактивного поиска; `README.md`.

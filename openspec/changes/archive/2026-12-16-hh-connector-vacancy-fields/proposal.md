## Why

HH Connector расширил контракт поисковой выдачи: в карточках появились точные даты, счётчики и исходный объект вакансии, часть полей стала nullable, а страница теперь может сообщать `hasNextPage: null`, `issues` и накопительную диагностику. Job Hunter сейчас отбрасывает новые поля и падает на допустимом ответе с `title: null`, `employerName: null` или `hasNextPage: null`, поэтому собранные данные неполны, а часть корректных ответов не сохраняется.

## What Changes

- Принимать обновлённый контракт HH Connector: карточки с nullable `title`, `employerName`, датами, счётчиками и `sourceData`; страницы с `hasNextPage: true | false | null`, необязательными `issues` и `diagnostics.summary`.
- Сохранять новые поля в общем каталоге: `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount` и исходный снимок `sourceData` в JSONB. Имя `sourceCreatedAt` выбрано потому, что `createdAt` уже означает время записи вакансии в Job Hunter.
- Отдавать новые нормализованные поля в `GET /api/v1/vacancies` и показывать в Collector Admin дату публикации и счётчики откликов; `sourceData` в каталоге не выводить.
- **BREAKING**: поле `title` в ответе каталога может быть `null`, как и в контракте HH Connector.
- Определять `updatedAt` и `updatedCount` только по нормализованным полям карточки; изменение одного `sourceData` обновлением не считается.
- При `hasNextPage: null` прекращать обход и завершать запуск статусом `partial` с ошибкой `PAGINATION_UNKNOWN`. Ответы с `issues` не считать ошибкой запуска.
- Не включать в этот change детальную карточку вакансии (`descriptionHtml`, `keySkills`) и сохранение диагностики по запускам.

## Capabilities

### New Capabilities

Нет.

### Modified Capabilities

- `vacancy-collection`: расширяется хранение полей карточки и обработка ответа HH Connector, включая nullable-пагинацию, неполные карточки и приём диагностики.
- `vacancy-catalog`: расширяется состав полей ответа каталога и отображение новых полей в Collector Admin.
- `api-documentation`: OpenAPI и документация каталога описывают новые поля и nullable-значения.

## Impact

Затрагиваются клиент HH Connector, сервис сбора, схема и миграция БД, сервис и OpenAPI каталога, типы и страница каталога Collector Admin, README и тесты. Новых внешних зависимостей и новых маршрутов нет. Для старых строк каталога новые поля остаются `null` до следующего сбора.

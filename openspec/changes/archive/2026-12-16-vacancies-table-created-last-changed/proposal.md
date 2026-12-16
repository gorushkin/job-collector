# Proposal: колонки createdAt и lastChangedAt в таблице вакансий

## Why

Таблица каталога показывает время первого и последнего обнаружения, но не показывает, когда запись была создана в Job Hunter и когда вакансия последний раз менялась у hh. Для разбора свежести данных и истории изменений администратору нужны именно `createdAt` и `lastChangedAt`, поэтому ими заменяются колонки `firstSeenAt` и `lastSeenAt`.

## What Changes

- В таблице страницы `/vacancies` выводить `createdAt` (колонка «Создана в Job Hunter») и `lastChangedAt` (колонка «Изменена у hh»).
- Убрать из таблицы колонки `firstSeenAt` («Впервые найдена») и `lastSeenAt` («Последний раз найдена»); поля остаются в API и модели данных.
- Обновить тесты страницы каталога и README под новый состав колонок.
- Не входят: изменение контракта `GET /api/v1/vacancies`, порядка каталога, фильтры, пользовательская сортировка и возврат колонок `firstSeenAt`/`lastSeenAt` в UI.

## Capabilities

### New Capabilities

- Нет.

### Modified Capabilities

- `vacancy-catalog`: состав колонок страницы каталога в Collector Admin — вывод `createdAt` и `lastChangedAt` вместо `firstSeenAt` и `lastSeenAt`.

## Impact

Затрагиваются только `apps/collector-admin` (таблица в `VacanciesPage.tsx`, тесты страницы и README). Collector API, схема БД, миграции и OpenAPI не меняются: оба поля уже возвращаются в ответе каталога.

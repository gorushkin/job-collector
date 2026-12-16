## Why

Администратору важно видеть в каталоге даты, которые пришли из HH Connector: когда вакансия опубликована, создана у hh и последний раз изменена у hh. Сейчас таблица показывает дату публикации и дату изменения у hh, но вместо даты создания вакансии у hh выводит локальное время записи в Job Hunter (`createdAt`). Поле `sourceCreatedAt` — дата создания вакансии у hh — уже хранится и возвращается API, но в таблице не отображается.

## What Changes

- В таблице страницы `/vacancies` выводить три даты из коннектора подряд в конце строки, после счётчиков откликов: «Опубликовано» (`publishedAt`), «Создано» (`sourceCreatedAt`), «Изменено» (`lastChangedAt`).
- Убрать из таблицы локальное время записи в Job Hunter (`createdAt`). В ответе API поле остаётся, меняется только отображение.
- Отсутствующую дату (в том числе `sourceCreatedAt = null` у вакансий, собранных до появления поля) показывать как `—`.
- Колонки `firstSeenAt` и `lastSeenAt` по-прежнему в таблице не выводятся.
- Обновить тесты страницы и README.

## Capabilities

### New Capabilities

Нет.

### Modified Capabilities

- `vacancy-catalog`: состав колонок страницы каталога в Collector Admin — три колонки дат из коннектора (`publishedAt`, `sourceCreatedAt`, `lastChangedAt`) вместо `publishedAt`, `createdAt` и `lastChangedAt`, их порядок и отображение отсутствующих дат.

## Impact

- `apps/collector-admin/src/vacancies/VacanciesPage.tsx` — заголовки, порядок колонок и содержимое ячеек дат.
- `apps/collector-admin/src/vacancies/VacanciesPage.spec.tsx` — проверки колонок и значений.
- `openspec/specs/vacancy-catalog/spec.md` — требование к странице каталога в Collector Admin.
- `README.md` — описание таблицы раздела «Вакансии».
- Collector API, схема БД, миграции и контракт `GET /api/v1/vacancies` не меняются: нужные поля уже хранятся и возвращаются.

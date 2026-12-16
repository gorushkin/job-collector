## 1. Контракт HH Connector

- [x] 1.1 Расширить zod-схемы и типы в `apps/collector-api/src/collection/hh-connector.client.ts`: новые поля `publishedAt`, `createdAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount`, `sourceData`; nullable `title`, `employerName`, `salaryText`, `location`, даты и счётчики; `hasNextPage: boolean | null`; необязательные `issues` и `diagnostics.summary`. Сохранить обязательность непустых `id` и `url`.
- [x] 1.2 Добавить юнит-тесты клиента на новую карточку, nullable поля, `hasNextPage: null`, отсутствие и нераспознаваемую форму `issues`/`diagnostics.summary`, неизвестные дополнительные поля, ошибки HTTP, таймаут и некорректный JSON; проверить, что форма диагностики не делает валидную страницу ошибочной.

## 2. База данных и миграция

- [x] 2.1 В `apps/collector-api/src/db/schema.ts` добавить nullable-колонки `published_at`, `source_created_at`, `last_changed_at`, `responses_count`, `total_responses_count`, `source_data`, проверки неотрицательности счётчиков и снять `NOT NULL` с `title`. Сгенерировать миграцию Drizzle и проверить, что она только добавляет колонки и ослабляет ограничение.
- [x] 2.2 Применить миграцию к dev-базе, проверить повторное применение и чтение старых вакансий с `null` в новых полях; убедиться, что существующие поиски, связи и запуски не затронуты.

## 3. Сбор и статусы

- [x] 3.1 Обновить `apps/collector-api/src/collection/collection.service.ts`: сохранять новые поля и `source_data` при вставке и при изменении нормализованных полей, не перезаписывать `source_data`, если изменился только он, и корректно считать `insertedCount`, `updatedCount`, `unchangedCount` и `fetchedCount`.
- [x] 3.2 Обработать `hasNextPage: null` после сохранения страницы: не запрашивать следующую, переводить запуск в `partial` с `error: PAGINATION_UNKNOWN`; ответы с `issues` не считать ошибкой, а распознаваемые проблемы писать в журнал. Проверить сохранение `null` в `title`/`employerName`.
- [x] 3.3 Обновить юнит- и интеграционные тесты сбора: новые поля карточки, неполные карточки, `hasNextPage: null` на первой и последующих страницах, `issues`, изменение только `sourceData`, лимит страниц, ошибка до и после сохранённой страницы и инвариант `fetchedCount`.

## 4. API каталога

- [x] 4.1 Обновить сервис каталога и OpenAPI (`apps/collector-api/src/vacancies/vacancies.service.ts`, `vacancy.openapi.ts`): отдавать `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount`, `totalResponsesCount`, допускать nullable `title`, не включать `sourceData` в ответ.
- [x] 4.2 Обновить интеграционные и unit-тесты каталога: новые поля, `null` в необязательных полях, nullable `title`, отсутствие `sourceData` в ответе, прежние пагинация и порядок. Обновить `apps/collector-api/src/swagger.spec.ts` ожидаемой схемой.

## 5. Collector Admin

- [x] 5.1 Обновить типы и клиент каталога в `apps/collector-admin/src/vacancies/api.ts`: новые поля, nullable `title`, прочие `null`-значения; обновить `api.spec.ts`.
- [x] 5.2 Обновить `VacanciesPage.tsx`: колонки даты публикации и счётчиков, отображение отсутствующих значений, ссылка с текстом «Без названия» при `title: null`; сохранить состояния загрузки/ошибки/пустоты и правило единственного действия в строке.
- [x] 5.3 Обновить `VacanciesPage.spec.tsx`: отображение новых колонок, отсутствующие значения, пустое название, сохранение поведения строки и пагинации.

## 6. Документация и проверка

- [x] 6.1 Обновить `README.md`: новые поля контракта и каталога, отдельное имя `sourceCreatedAt`, nullable `title`, хранение `sourceData` без вывода в каталоге, поведение `hasNextPage: null` и код `PAGINATION_UNKNOWN`, правило `updatedCount`/`updatedAt`.
- [x] 6.2 Запустить `pnpm --filter @job-hunter/collector-api test`, `pnpm --filter @job-hunter/collector-admin test` и `pnpm build`; после загрузки `.env.dev` и применения миграций выполнить `pnpm --filter @job-hunter/collector-api test:db`.
- [x] 6.3 Проверить на dev-стенде каталог и сбор: новые поля отображаются, старые строки читаются с `null`, запуск с `hasNextPage: null` получает `partial` и `PAGINATION_UNKNOWN`.

## 1. Upsert и VacancyChangeKind

- [x] 1.1 В `apps/api/src/vacancies/vacancy-upsert.ts` разделить сравнение карточки на датовое (`publishedAt`, `sourceCreatedAt`, `lastChangedAt`) и не-датовое. `VacancyChangeKind` вычислять только по наличию вакансии в каталоге и датовому сравнению; использовать существующий экспортируемый тип, не храня его в БД.
- [x] 1.2 Для существующей вакансии с отличающейся датой сохранять всю карточку (`cardValues`, `sourceData`, `lastSeenAt`, `updatedAt`) и возвращать `updated`; для существующей вакансии с совпавшими датами и изменившимся не-датовым полем, включая счётчики, сохранять поля, `sourceData`, `lastSeenAt`, `updatedAt` и возвращать `unchanged`; если при совпавших датах изменился только `sourceData`, обновлять только `lastSeenAt`.
- [x] 1.3 Проверить, что сбор и outbox работают по новому `VacancyChangeKind`: `updatedCount`/`unchangedCount` считаются по нему, а `insertVacancyEventOutbox` пропускает `unchanged` без дополнительных изменений.

## 2. Контракт интерактивного поиска

- [x] 2.1 В `apps/api/src/interactive-search/interactive-search.service.ts` добавить `changeKind` в тип элемента ответа и проставить его каждому элементу из соответствия «вакансия -> change», которое возвращает upsert; порядок `items` и вычисляемые `status`/`novelty` не менять.
- [x] 2.2 В `apps/api/src/interactive-search/interactive-search.openapi.ts` описать отдельную схему элемента интерактивного поиска с обязательным `changeKind` (`discovered`, `updated`, `unchanged`); схему каталога `vacancyResponseSchema` не расширять.
- [x] 2.3 Проверить, что `GET /api/v1/vacancies` не отдаёт `changeKind`, а `POST /api/v1/search` отдаёт его в каждом элементе.

## 3. Тесты

- [x] 3.1 Обновить `apps/api/src/collection/collection.integration.spec.ts`: заменить ожидание «изменение счётчика — updated» на `unchangedCount` без события; добавить случаи изменения даты (`updatedCount`, `vacancy.updated`) и изменения поля при прежних датах (сохранение в БД, `unchangedCount`, без события).
- [x] 3.2 Обновить `apps/api/src/interactive-search/interactive-search.integration.spec.ts`: проверять `changeKind` для `discovered`, `updated` и `unchanged`, сохранение счётчиков и других полей при `unchanged`, отсутствие события для `unchanged`.
- [x] 3.3 Обновить unit-тесты схемы/OpenAPI (`apps/api/src/swagger.spec.ts` и связанные спеки), чтобы `changeKind` был только в интерактивном поиске. При необходимости добавить/расширить тесты upsert и outbox.
- [x] 3.4 Запустить `pnpm --filter api test`, `pnpm --filter api build` и, при доступной БД, `pnpm --filter api test:db`.

## 4. Документация

- [x] 4.1 Обновить `README.md`: правило определения `VacancyChangeKind` по трём датам, сохранение полей и счётчиков при `unchanged`, отсутствие события у `unchanged`, наличие `changeKind` в ответе интерактивного поиска и отсутствие в каталоге.
- [x] 4.2 Проверить, что описания в README согласуются с delta-спеками и фактическим OpenAPI.

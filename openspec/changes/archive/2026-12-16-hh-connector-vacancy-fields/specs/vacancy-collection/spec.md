# Spec Delta

## Purpose

Собирает вакансии из HH Connector по сохранённым поискам в ручном режиме, хранит их в общем каталоге, связи с поисками и историю запусков.

## MODIFIED Requirements

### Requirement: Хранение вакансий в общем каталоге
Система SHALL хранить каждую найденную вакансию в общем каталоге в одном экземпляре и MUST обеспечивать уникальность по паре `source` и `external_id`. Система SHALL сохранять `source`, `external_id`, `title`, `external_url`, `employer_name`, `salary_text`, `location`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count`, `total_responses_count`, `source_data`, `first_seen_at`, `last_seen_at`, `created_at` и `updated_at`; источником вакансии HH Connector является `hh`. Система SHALL принимать `null` в полях `title`, `employer_name`, `salary_text`, `location`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count`, `total_responses_count` и `source_data` и сохранять его как отсутствующее значение; заменять `null` выдуманным значением MUST NOT. `source_created_at` — дата создания вакансии у hh, отдельная от `created_at` — времени записи в Job Hunter. `published_at`, `source_created_at` и `last_changed_at` SHALL быть моментами времени, `responses_count` и `total_responses_count` — неотрицательными целыми, `source_data` — исходным объектом вакансии из выдачи или `null`. Нормализованными полями карточки для определения изменения SHALL считаться `title`, `external_url`, `employer_name`, `salary_text`, `location`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count` и `total_responses_count`. Изменение `source_data` само по себе MUST NOT считаться изменением карточки. Система MUST NOT удалять вакансию или помечать её закрытой из-за отсутствия в очередной выдаче.

#### Scenario: Новая вакансия
- **WHEN** запуск получает карточку вакансии, которой ещё нет в каталоге
- **THEN** система сохраняет одну запись со всеми полями карточки, включая новые даты, счётчики и `source_data`, и одинаковыми значениями `first_seen_at`, `last_seen_at`, `created_at` и `updated_at`

#### Scenario: Неполная карточка
- **WHEN** HH Connector возвращает карточку с `title: null` или `employerName: null` и корректными `id` и `url`
- **THEN** система сохраняет вакансию с `null` в соответствующем поле и не завершает запуск ошибкой из-за этого

#### Scenario: Отсутствуют новые данные
- **WHEN** карточка не содержит дату, счётчик или `sourceData` (передано `null`)
- **THEN** вакансия сохраняется с `null` в соответствующих полях, а остальные поля карточки сохраняются

#### Scenario: Повторное обнаружение без изменений
- **WHEN** вакансия уже есть в каталоге и новая карточка не меняет нормализованные поля
- **THEN** система обновляет только `last_seen_at`, не меняя `first_seen_at`, `updated_at` и сохранённый `source_data`

#### Scenario: Изменение карточки
- **WHEN** вакансия уже есть в каталоге и изменилось хотя бы одно из нормализованных полей карточки, включая даты или счётчики
- **THEN** система сохраняет новые значения и `source_data`, обновляет `last_seen_at` и `updated_at`, не меняя `first_seen_at`

#### Scenario: Изменился только sourceData
- **WHEN** вакансия уже есть в каталоге, нормализованные поля карточки совпадают, а `sourceData` отличается
- **THEN** система обновляет только `last_seen_at`, не меняя `updated_at` и сохранённый `source_data`

#### Scenario: Вакансия пропала из выдачи
- **WHEN** при очередном запуске вакансия не встретилась в выдаче
- **THEN** её запись и связь с поиском остаются без пометки о закрытии

### Requirement: Запрос страниц HH Connector
Система SHALL запрашивать выдачу HH Connector по фильтрам сохранённого поиска постранично, начиная с `page=0` и передавая `all=false`. Система SHALL принимать страницу с `hasNextPage: true`, `false` или `null`, карточками с допустимыми `null` и необязательными `issues` и `diagnostics.summary`. После успешного сохранения страницы система SHALL запрашивать следующую, пока `hasNextPage` равно `true` и не достигнут лимит страниц. Если `hasNextPage` равно `null`, система MUST прекратить обход без следующего запроса и MUST завершить запуск статусом `partial` с ошибкой `PAGINATION_UNKNOWN`. Ошибка запроса страницы MUST прекращать дальнейший обход; вакансии и связи ранее сохранённых страниц MUST оставаться в базе. Наличие `issues` в ответе `200` MUST NOT считаться ошибкой запуска.

#### Scenario: Первая страница
- **WHEN** ручной запуск начинает обход поиска
- **THEN** система запрашивает у HH Connector страницу с фильтрами поиска, `page=0` и `all=false`

#### Scenario: Переход к следующей странице
- **WHEN** HH Connector вернул страницу с `hasNextPage: true`
- **THEN** после сохранения этой страницы система запрашивает следующую страницу с увеличенным номером

#### Scenario: Конец выдачи
- **WHEN** HH Connector вернул страницу с `hasNextPage: false`
- **THEN** обход завершается, а запуск получает статус `success`

#### Scenario: Неизвестно наличие следующей страницы
- **WHEN** HH Connector вернул страницу с `hasNextPage: null`
- **THEN** система не запрашивает следующую страницу, сохраняет полученные вакансии и завершает запуск статусом `partial` с ошибкой `PAGINATION_UNKNOWN`

#### Scenario: Ответ с issues
- **WHEN** HH Connector вернул `200` с валидными карточками и `issues`
- **THEN** доступные значения карточек сохраняются, обход продолжается по `hasNextPage`, а `issues` не переводят запуск в ошибку

#### Scenario: Ошибка после сохранённых страниц
- **WHEN** запрос или сохранение очередной страницы завершается ошибкой после успешного сохранения хотя бы одной страницы
- **THEN** обход прекращается, ранее сохранённые вакансии и связи остаются, а запуск получает статус `partial`

### Requirement: Статусы и статистика запуска
Система SHALL хранить для каждого запуска `trigger`, `status`, `startedAt`, `finishedAt`, `pagesFetched`, `fetchedCount`, `insertedCount`, `updatedCount`, `unchangedCount` и `error`. Статус SHALL быть `success`, когда все страницы обойдены; `partial` — при ошибке после успешного сохранения хотя бы одной страницы, при достижении лимита и `hasNextPage: true` либо при `hasNextPage: null`; `failed` — при ошибке до сохранения первой страницы. Успешный запуск SHALL иметь `finishedAt` и пустой `error`, а запуск с ошибкой SHALL иметь `finishedAt` и непустой `error`. Счётчики SHALL отражать только успешно сохранённые страницы. `fetchedCount` SHALL считать уникальные внешние ID, обработанные в запуске, и MUST быть равен сумме `insertedCount`, `updatedCount` и `unchangedCount`. `insertedCount` SHALL считать новые вакансии, `updatedCount` — существующие с изменившимися нормализованными полями карточки, `unchangedCount` — существующие без изменений; изменение одного `source_data` MUST NOT увеличивать `updatedCount`. Наличие `issues` в успешном ответе HH Connector само по себе MUST NOT менять статус запуска.

#### Scenario: Успешный обход
- **WHEN** запуск обошёл все доступные страницы без ошибок
- **THEN** запуск получает статус `success`, `finishedAt`, непустой `pagesFetched` и счётчики, сумма которых равна `fetchedCount`

#### Scenario: Частичный успех из-за ошибки
- **WHEN** запуск сохранил одну страницу, а запрос следующей завершился ошибкой
- **THEN** запуск получает статус `partial`, заполненные `finishedAt` и `error`, а счётчики и вакансии отражают только сохранённые страницы

#### Scenario: Частичный успех из-за неизвестной пагинации
- **WHEN** запуск сохранил страницу, а HH Connector вернул `hasNextPage: null`
- **THEN** запуск получает статус `partial`, `finishedAt` и `error: PAGINATION_UNKNOWN`, а счётчики отражают сохранённую страницу

#### Scenario: Ошибка на первой странице
- **WHEN** запрос первой страницы завершился ошибкой
- **THEN** запуск получает статус `failed`, заполненные `finishedAt` и `error`, а вакансии не добавляются

#### Scenario: Счётчики повторных запусков
- **WHEN** второй запуск снова находит ранее сохранённую вакансию без изменений, а третий запуск — ту же вакансию с изменившимся нормализованным полем
- **THEN** второй запуск увеличивает `unchangedCount`, а третий — `updatedCount`, не создавая дублей вакансии

#### Scenario: Изменился только sourceData
- **WHEN** повторный запуск находит вакансию с совпадающими нормализованными полями и отличающимся `sourceData`
- **THEN** запуск увеличивает `unchangedCount`, а не `updatedCount`

#### Scenario: Повтор вакансии на двух страницах
- **WHEN** один и тот же внешний ID встречается на разных страницах одного запуска
- **THEN** вакансия и её связь сохраняются один раз, а `fetchedCount` учитывает её один раз

## ADDED Requirements

### Requirement: Приём диагностики ответа HH Connector
Система SHALL принимать необязательные `issues` и `diagnostics.summary` в ответе страницы HH Connector и MUST NOT отклонять страницу только из-за их наличия. Распознаваемые значения `issues` с полями `severity`, `code`, `field` и `pageUrl` SHALL записываться в журнал Collector API. Журнал MUST NOT содержать API-ключ HH Connector, заголовок авторизации или сырой HTML. Нераспознаваемая форма `issues` или `diagnostics.summary` MUST NOT делать валидную страницу ошибочной. Накопительная диагностика `diagnostics.summary` MUST NOT сохраняться в базе и MUST NOT влиять на статус запуска.

#### Scenario: Ответ с issues
- **WHEN** HH Connector возвращает `200` с валидной страницей и `issues` уровня `error`
- **THEN** страница сохраняется, проблема записывается в журнал Collector API, а запуск не становится ошибкой только из-за этой проблемы

#### Scenario: Присутствует накопительная диагностика
- **WHEN** HH Connector возвращает `200` с `diagnostics.summary`, но без `issues`
- **THEN** страница обрабатывается обычным образом, а `diagnostics.summary` не сохраняется в базе

#### Scenario: Нераспознаваемая форма диагностики
- **WHEN** `issues` или `diagnostics.summary` не соответствуют ожидаемой структуре, но `items`, `page` и `hasNextPage` валидны
- **THEN** страница обрабатывается, а запуск не падает из-за формы диагностики

#### Scenario: Ключ не попадает в журнал
- **WHEN** Collector API записывает проблему из `issues`
- **THEN** запись содержит `severity`, `code`, `field` и `pageUrl` и не содержит API-ключ HH Connector, заголовок авторизации или сырой HTML

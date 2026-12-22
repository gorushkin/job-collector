## MODIFIED Requirements

### Requirement: Хранение вакансий в общем каталоге
Система SHALL хранить каждую найденную вакансию в общем каталоге в одном экземпляре и MUST обеспечивать уникальность по паре `source` и `external_id`. Система SHALL сохранять `source`, `external_id`, `title`, `external_url`, `employer_name`, `salary_text`, `location`, `work_formats`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count`, `total_responses_count`, `source_data`, `first_seen_at`, `last_seen_at`, `created_at` и `updated_at`; источником вакансии HH Connector является `hh`. Система SHALL принимать `null` в полях `title`, `employer_name`, `salary_text`, `location`, `work_formats`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count`, `total_responses_count` и `source_data` и сохранять его как отсутствующее значение; заменять `null` выдуманным значением MUST NOT. `source_created_at` — дата создания вакансии у hh, отдельная от `created_at` — времени записи в Job Collector. `published_at`, `source_created_at` и `last_changed_at` SHALL быть моментами времени, `responses_count` и `total_responses_count` — неотрицательными целыми, `work_formats` — массивом строк из поля карточки `workFormats` или `null`, `source_data` — исходным объектом вакансии из выдачи или `null`. Неизвестные строковые коды в `workFormats` SHALL сохраняться без изменений. Нормализованными полями карточки SHALL считаться `title`, `external_url`, `employer_name`, `salary_text`, `location`, `work_formats`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count` и `total_responses_count`. Изменение `source_data` само по себе MUST NOT считаться изменением карточки. Система MUST NOT удалять вакансию или помечать её закрытой из-за отсутствия в очередной выдаче.

Collector API SHALL вычислять при обработке каждой карточки степень новизны `VacancyChangeKind` со значениями `discovered`, `updated` или `unchanged` и MUST NOT хранить её в БД. `discovered` SHALL назначаться, если вакансии с парой `source = hh` и `externalId` карточки ещё нет в каталоге. Для существующей вакансии `updated` SHALL назначаться, если хотя бы одна из трёх дат карточки — `publishedAt`, `sourceCreatedAt` или `lastChangedAt` — отличается от сохранённой, а `unchanged` SHALL назначаться, если все три даты совпадают. Даты SHALL сравниваться как моменты времени: `null` и `null` SHALL считаться совпадением, а `null` и значение — отличием. `VacancyChangeKind` SHALL зависеть только от наличия вакансии в каталоге и этих трёх дат и MUST NOT зависеть от остальных полей карточки и от `sourceData`. `updatedAt` SHALL обновляться при любом фактическом изменении сохранённых полей карточки, включая счётчики; при изменении только `lastSeenAt` или только `sourceData` он MUST NOT изменяться.

#### Scenario: Новая вакансия
- **WHEN** запуск получает карточку вакансии, которой ещё нет в каталоге
- **THEN** система сохраняет одну запись со всеми полями карточки, включая новые даты, счётчики, `workFormats` и `source_data`, с одинаковыми значениями `first_seen_at`, `last_seen_at`, `created_at` и `updated_at` и назначает `VacancyChangeKind = discovered`

#### Scenario: Неполная карточка
- **WHEN** HH Connector возвращает карточку с `title: null` или `employerName: null` и корректными `id` и `url`
- **THEN** система сохраняет вакансию с `null` в соответствующем поле и не завершает запуск ошибкой из-за этого

#### Scenario: Отсутствуют новые данные
- **WHEN** карточка не содержит дату, счётчик, форматы работы или `sourceData` (передано `null`)
- **THEN** вакансия сохраняется с `null` в соответствующих полях, а остальные поля карточки сохраняются

#### Scenario: Форматы работы сохраняются полностью
- **WHEN** карточка содержит `workFormats: ["REMOTE", "HYBRID", "NEW_FORMAT"]`
- **THEN** система сохраняет все три кода без изменений, включая неизвестный

#### Scenario: Изменилась дата
- **WHEN** вакансия уже есть в каталоге и хотя бы одна из дат `publishedAt`, `sourceCreatedAt` или `lastChangedAt` отличается от сохранённой
- **THEN** система сохраняет все поля карточки, включая даты, счётчики, `workFormats` и `source_data`, обновляет `last_seen_at` и `updated_at`, не меняя `first_seen_at`, и назначает `VacancyChangeKind = updated`

#### Scenario: Повторное обнаружение без изменений
- **WHEN** вакансия уже есть в каталоге, все три даты карточки совпадают с сохранёнными и остальные нормализованные поля не изменились
- **THEN** система обновляет только `last_seen_at`, не меняя `first_seen_at`, `updated_at` и сохранённый `source_data`, и назначает `VacancyChangeKind = unchanged`

#### Scenario: Изменились только счётчики при прежних датах
- **WHEN** вакансия уже есть в каталоге, все три даты совпадают, а `responsesCount` или `totalResponsesCount` отличается
- **THEN** система сохраняет новые счётчики и `source_data`, обновляет `last_seen_at` и `updated_at`, не меняя `first_seen_at`, и назначает `VacancyChangeKind = unchanged`

#### Scenario: Изменилось поле карточки при прежних датах
- **WHEN** вакансия уже есть в каталоге, все три даты совпадают, а отличается хотя бы одно из полей `title`, `externalUrl`, `employerName`, `salaryText`, `location` или `workFormats`
- **THEN** система сохраняет новые значения этих полей и `source_data`, обновляет `last_seen_at` и `updated_at`, не меняя `first_seen_at`, и назначает `VacancyChangeKind = unchanged`

#### Scenario: Изменились только форматы работы при прежних датах
- **WHEN** вакансия уже есть в каталоге, даты и остальные поля совпадают, а `workFormats` отличается
- **THEN** система сохраняет новый массив и `source_data`, обновляет `last_seen_at` и `updated_at`, не меняя `first_seen_at`, и назначает `VacancyChangeKind = unchanged`

#### Scenario: Изменился только sourceData
- **WHEN** вакансия уже есть в каталоге, нормализованные поля и все три даты совпадают, а `sourceData` отличается
- **THEN** система обновляет только `last_seen_at`, не меняя `updated_at` и сохранённый `source_data`, и назначает `VacancyChangeKind = unchanged`

#### Scenario: Даты null считаются совпавшими
- **WHEN** вакансия уже есть в каталоге, а сохранённые и пришедшие даты обе равны `null`
- **THEN** даты считаются совпавшими для определения `VacancyChangeKind`

#### Scenario: Вакансия пропала из выдачи
- **WHEN** при очередном запуске вакансия не встретилась в выдаче
- **THEN** её запись и связь с поиском остаются без пометки о закрытии

### Requirement: Статусы и статистика запуска
Система SHALL хранить для каждого запуска `trigger`, `status`, `startedAt`, `finishedAt`, `pagesFetched`, `fetchedCount`, `insertedCount`, `updatedCount`, `unchangedCount` и `error`. Статус SHALL быть `success`, когда все страницы обойдены; `partial` — при ошибке после успешного сохранения хотя бы одной страницы, при достижении лимита и `hasNextPage: true` либо при `hasNextPage: null`; `failed` — при ошибке до сохранения первой страницы. Успешный запуск SHALL иметь `finishedAt` и пустой `error`, а запуск с ошибкой SHALL иметь `finishedAt` и непустой `error`. Счётчики SHALL отражать только успешно сохранённые страницы. `fetchedCount` SHALL считать уникальные внешние ID, обработанные в запуске, и MUST быть равен сумме `insertedCount`, `updatedCount` и `unchangedCount`. `insertedCount` SHALL считать новые вакансии с `VacancyChangeKind = discovered`, `updatedCount` — существующие вакансии с `VacancyChangeKind = updated` (изменилась хотя бы одна из трёх дат), `unchangedCount` — существующие вакансии с `VacancyChangeKind = unchanged` (все три даты совпали, независимо от того, были ли при этом сохранены изменившиеся счётчики или другие поля карточки); изменение одного `source_data` MUST NOT увеличивать `updatedCount`. Наличие `issues` в успешном ответе HH Connector само по себе MUST NOT менять статус запуска.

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
- **WHEN** второй запуск снова находит ранее сохранённую вакансию с теми же тремя датами, а третий запуск — ту же вакансию с изменившейся датой
- **THEN** второй запуск увеличивает `unchangedCount`, а третий — `updatedCount`, не создавая дублей вакансии

#### Scenario: Изменились только счётчики
- **WHEN** повторный запуск находит вакансию с совпавшими тремя датами и отличающимися счётчиками откликов
- **THEN** вакансия сохраняет новые счётчики, а запуск увеличивает `unchangedCount`, а не `updatedCount`

#### Scenario: Изменился только sourceData
- **WHEN** повторный запуск находит вакансию с совпадающими нормализованными полями и отличающимся `sourceData`
- **THEN** запуск увеличивает `unchangedCount`, а не `updatedCount`

#### Scenario: Повтор вакансии на двух страницах
- **WHEN** один и тот же внешний ID встречается на разных страницах одного запуска
- **THEN** вакансия и её связь сохраняются один раз, а `fetchedCount` учитывает её один раз

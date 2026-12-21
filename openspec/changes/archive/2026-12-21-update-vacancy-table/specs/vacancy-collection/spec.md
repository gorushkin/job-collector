## MODIFIED Requirements

### Requirement: Хранение вакансий в общем каталоге
Система SHALL хранить каждую найденную вакансию в общем каталоге в одном экземпляре и MUST обеспечивать уникальность по паре `source` и `external_id`. Система SHALL сохранять `source`, `external_id`, `title`, `external_url`, `employer_name`, `salary_text`, `location`, `work_formats`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count`, `total_responses_count`, `source_data`, `first_seen_at`, `last_seen_at`, `created_at` и `updated_at`; источником вакансии HH Connector является `hh`. Система SHALL принимать `null` в полях `title`, `employer_name`, `salary_text`, `location`, `work_formats`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count`, `total_responses_count` и `source_data` и сохранять его как отсутствующее значение; заменять `null` выдуманным значением MUST NOT. `source_created_at` — дата создания вакансии у hh, отдельная от `created_at` — времени записи в Job Collector. `published_at`, `source_created_at` и `last_changed_at` SHALL быть моментами времени, `responses_count` и `total_responses_count` — неотрицательными целыми, `work_formats` — массивом строк из поля карточки `workFormats` или `null`, `source_data` — исходным объектом вакансии из выдачи или `null`. Неизвестные строковые коды в `workFormats` SHALL сохраняться без изменений. Нормализованными полями карточки для определения изменения SHALL считаться `title`, `external_url`, `employer_name`, `salary_text`, `location`, `work_formats`, `published_at`, `source_created_at`, `last_changed_at`, `responses_count` и `total_responses_count`. Изменение `source_data` само по себе MUST NOT считаться изменением карточки. Система MUST NOT удалять вакансию или помечать её закрытой из-за отсутствия в очередной выдаче.

#### Scenario: Новая вакансия
- **WHEN** запуск получает карточку вакансии, которой ещё нет в каталоге
- **THEN** система сохраняет одну запись со всеми полями карточки, включая новые даты, счётчики, `workFormats` и `source_data`, и одинаковыми значениями `first_seen_at`, `last_seen_at`, `created_at` и `updated_at`

#### Scenario: Неполная карточка
- **WHEN** HH Connector возвращает карточку с `title: null` или `employerName: null` и корректными `id` и `url`
- **THEN** система сохраняет вакансию с `null` в соответствующем поле и не завершает запуск ошибкой из-за этого

#### Scenario: Отсутствуют новые данные
- **WHEN** карточка не содержит дату, счётчик, форматы работы или `sourceData` (передано `null`)
- **THEN** вакансия сохраняется с `null` в соответствующих полях, а остальные поля карточки сохраняются

#### Scenario: Форматы работы сохраняются полностью
- **WHEN** карточка содержит `workFormats: ["REMOTE", "HYBRID", "NEW_FORMAT"]`
- **THEN** система сохраняет все три кода без изменений, включая неизвестный

#### Scenario: Повторное обнаружение без изменений
- **WHEN** вакансия уже есть в каталоге и новая карточка не меняет нормализованные поля
- **THEN** система обновляет только `last_seen_at`, не меняя `first_seen_at`, `updated_at` и сохранённый `source_data`

#### Scenario: Изменение карточки
- **WHEN** вакансия уже есть в каталоге и изменилось хотя бы одно из нормализованных полей карточки, включая даты, счётчики или форматы работы
- **THEN** система сохраняет новые значения и `source_data`, обновляет `last_seen_at` и `updated_at`, не меняя `first_seen_at`

#### Scenario: Изменились только форматы работы
- **WHEN** вакансия уже есть в каталоге, остальные нормализованные поля совпадают, а `workFormats` отличается
- **THEN** система сохраняет новый массив и `source_data`, обновляет `last_seen_at` и `updated_at`, не меняя `first_seen_at`

#### Scenario: Изменился только sourceData
- **WHEN** вакансия уже есть в каталоге, нормализованные поля карточки совпадают, а `sourceData` отличается
- **THEN** система обновляет только `last_seen_at`, не меняя `updated_at` и сохранённый `source_data`

#### Scenario: Вакансия пропала из выдачи
- **WHEN** при очередном запуске вакансия не встретилась в выдаче
- **THEN** её запись и связь с поиском остаются без пометки о закрытии

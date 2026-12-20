# activity-log Specification

## Purpose

Добавляет в Collector API оперативный журнал последних событий изменения поисков и завершения запусков сбора: кольцевой буфер в памяти процесса, два режима детализации, настраиваемый лимит и защищённый маршрут чтения.

## Requirements

### Requirement: Хранение событий в памяти
Collector API SHALL хранить журнал событий в оперативной памяти процесса в виде ограниченного буфера. Максимальное число записей SHALL задаваться настройкой журнала. При добавлении записи сверх лимита самая старая запись MUST вытесняться. Каждая запись SHALL соответствовать одному событию. Журнал MUST NOT сохраняться в PostgreSQL и MUST NOT переживать перезапуск процесса: после запуска Collector API журнал SHALL быть пустым. У каждого процесса Collector API SHALL быть собственный журнал.

#### Scenario: Переполнение буфера
- **WHEN** лимит равен 3 и в журнал записаны 4 события
- **THEN** журнал содержит 3 последних события, а самое старое вытеснено

#### Scenario: Работа без базы данных
- **WHEN** событие записывается в журнал
- **THEN** запись остаётся только в памяти процесса и не создаёт строк в PostgreSQL

#### Scenario: Перезапуск процесса
- **WHEN** Collector API перезапускается после накопления событий
- **THEN** журнал нового процесса пуст

### Requirement: Настройка журнала через окружение
Collector API SHALL читать режим журнала из переменной окружения `COLLECTOR_LOG_MODE` со значениями `basic` и `full`; если переменная не задана или пуста, режим SHALL быть `basic`. Collector API SHALL читать лимит записей из переменной окружения `COLLECTOR_LOG_MAX_ENTRIES`; если переменная не задана или пуста, лимит SHALL быть равен 500. Лимит MUST быть целым положительным числом; значение 500 не является потолком, допускаются и большие значения. При недопустимом режиме или лимите Collector API MUST NOT запускаться и MUST сообщать об ошибке конфигурации.

#### Scenario: Значения по умолчанию
- **WHEN** Collector API запускается без `COLLECTOR_LOG_MODE` и `COLLECTOR_LOG_MAX_ENTRIES` или с пустыми значениями
- **THEN** режим журнала равен `basic`, а лимит равен 500 записям

#### Scenario: Настроенные значения
- **WHEN** Collector API запускается с `COLLECTOR_LOG_MODE=full` и `COLLECTOR_LOG_MAX_ENTRIES=1000`
- **THEN** режим журнала равен `full`, а лимит равен 1000 записям

#### Scenario: Недопустимый режим
- **WHEN** `COLLECTOR_LOG_MODE` содержит значение, отличное от `basic` и `full`
- **THEN** Collector API не запускается и сообщает об ошибке конфигурации

#### Scenario: Недопустимый лимит
- **WHEN** `COLLECTOR_LOG_MAX_ENTRIES` не является целым положительным числом
- **THEN** Collector API не запускается и сообщает об ошибке конфигурации

### Requirement: Событие создания поиска
После успешного создания поиска Collector API SHALL записывать событие типа `search.created` с идентификатором и названием созданного поиска.

#### Scenario: Поиск создан
- **WHEN** запрос `POST /api/v1/searches` успешно создаёт поиск
- **THEN** в журнал добавляется событие `search.created` с `searchId` и `searchName` созданного поиска

### Requirement: Событие изменения поиска
После успешного изменения поиска, фактически изменившего хотя бы одно из полей `name`, `description`, `intervalSeconds` или `filters`, Collector API SHALL записывать событие типа `search.updated` с идентификатором поиска, его названием после изменения и `changedFields` — списком имён фактически изменённых полей. Поле `enabled` MUST NOT входить в `changedFields` и MUST обрабатываться событием смены статуса. Если запрос не изменил ни одного значения полей, событие `search.updated` MUST NOT создаваться. Значения изменённых полей, включая содержимое `filters`, MUST NOT попадать в журнал.

#### Scenario: Изменены название и фильтры
- **WHEN** запрос `PATCH /api/v1/searches/:id` успешно меняет название и фильтры поиска
- **THEN** в журнал добавляется событие `search.updated` с новым названием поиска и `changedFields`, содержащим `name` и `filters`

#### Scenario: Значение не изменилось
- **WHEN** запрос `PATCH /api/v1/searches/:id` успешно завершается, но значения полей поиска остались прежними
- **THEN** событие `search.updated` не создаётся

### Requirement: Событие смены статуса поиска
После успешного изменения признака `enabled` Collector API SHALL записывать событие типа `search.status_changed` с идентификатором и названием поиска, а также прежним и новым значениями `enabled`. Если запрос задаёт значение, совпадающее с текущим, событие MUST NOT создаваться.

#### Scenario: Поиск включён
- **WHEN** запрос `PATCH /api/v1/searches/:id` успешно меняет `enabled` с `false` на `true`
- **THEN** в журнал добавляется событие `search.status_changed` с `enabledBefore: false` и `enabledAfter: true`

#### Scenario: Поиск выключен
- **WHEN** запрос `PATCH /api/v1/searches/:id` успешно меняет `enabled` с `true` на `false`
- **THEN** в журнал добавляется событие `search.status_changed` с `enabledBefore: true` и `enabledAfter: false`

#### Scenario: Статус не изменился
- **WHEN** запрос `PATCH /api/v1/searches/:id` задаёт `enabled`, равный текущему значению
- **THEN** событие `search.status_changed` не создаётся

### Requirement: Событие удаления поиска
После успешного удаления поиска Collector API SHALL записывать событие типа `search.deleted` с идентификатором и названием поиска на момент удаления.

#### Scenario: Поиск удалён
- **WHEN** запрос `DELETE /api/v1/searches/:id` успешно удаляет поиск
- **THEN** в журнал добавляется событие `search.deleted` с идентификатором и прежним названием поиска

### Requirement: Событие завершения запуска сбора
При переходе запуска сбора в терминальный статус `success`, `partial` или `failed` Collector API SHALL записывать событие типа `run.finished` с идентификатором и названием поиска, `trigger`, `status`, счётчиками `fetchedCount`, `insertedCount`, `updatedCount`, `unchangedCount` и полем `error`. Значения счётчиков и ошибки MUST совпадать с сохранёнными у запуска. Событие SHALL создаваться для ручных и плановых запусков. Создание запуска, пропуск планового запуска выключенного поиска, обработка отдельных страниц и восстановление запусков при старте API MUST NOT создавать событие `run.finished`.

#### Scenario: Успешный ручной запуск
- **WHEN** ручной запуск завершился со статусом `success`
- **THEN** в журнал добавляется событие `run.finished` с `trigger: manual`, статусом `success`, итоговыми счётчиками и `error: null`

#### Scenario: Частичный плановый запуск
- **WHEN** плановый запуск завершился со статусом `partial` и ошибкой `PAGE_LIMIT_REACHED`
- **THEN** в журнал добавляется событие `run.finished` с `trigger: scheduled`, статусом `partial`, накопленными счётчиками и `error: PAGE_LIMIT_REACHED`

#### Scenario: Запуск с ошибкой
- **WHEN** запуск завершился со статусом `failed` до сохранения первой страницы
- **THEN** в журнал добавляется событие `run.finished` со статусом `failed`, нулевыми счётчиками и непустым `error`

#### Scenario: События, которых нет
- **WHEN** запуск создан, страница обработана или запуск восстановлен при старте API
- **THEN** события `run.finished` на эти действия не создаются

### Requirement: Отклонённые операции в полном режиме
В режиме `full` Collector API SHALL записывать отклонённые запросы на создание, изменение и удаление поиска, а также на запуск сбора, если они завершились статусом `400`, `404` или `409`. Для мутаций поиска событие SHALL иметь тип `search.mutation_rejected`, для запуска — `run.start_rejected`. Запись SHALL содержать `operation` (`create`, `update`, `delete` или `start_run`), `httpStatus` и `errorCode` из ответа API либо `null`, если код отсутствует. `searchId` SHALL содержаться в записи, когда из пути запроса известно корректное UUID-значение поиска; иначе он равен `null`. В режиме `basic` отклонённые запросы MUST NOT создавать записи. Отказы авторизации и запросы на чтение MUST NOT записываться ни в одном режиме.

#### Scenario: Отклонённое создание
- **WHEN** в режиме `full` запрос `POST /api/v1/searches` отклонён с `400` и `errorCode: INVALID_SEARCH_CONFIGURATION`
- **THEN** в журнал добавляется событие `search.mutation_rejected` с `operation: create`, `httpStatus: 400`, `errorCode: INVALID_SEARCH_CONFIGURATION` и `searchId: null`

#### Scenario: Запуск уже выполняется
- **WHEN** в режиме `full` запрос `POST /api/v1/searches/:id/runs` отклонён с `409` и `errorCode: SEARCH_RUN_IN_PROGRESS`
- **THEN** в журнал добавляется событие `run.start_rejected` с `operation: start_run`, `httpStatus: 409`, `errorCode: SEARCH_RUN_IN_PROGRESS` и `searchId` из пути

#### Scenario: Некорректный идентификатор
- **WHEN** в режиме `full` запрос к существующему маршруту изменения поиска отклонён из-за некорректного UUID со статусом `400`
- **THEN** в журнал добавляется событие `search.mutation_rejected` с `operation: update`, `httpStatus: 400`, `errorCode: null` и `searchId: null`

#### Scenario: Облегчённый режим
- **WHEN** в режиме `basic` запрос на изменение поиска или запуск отклонён
- **THEN** запись об отклонённом запросе не создаётся

### Requirement: Чтение журнала через API
Collector API SHALL предоставлять маршрут `GET /api/v1/logs`, защищённый общим ключом доступа, без параметров запроса. Успешный ответ SHALL содержать текущий режим в поле `mode`, лимит в поле `maxEntries` и массив `entries` с записями журнала от новых к старым; при одинаковом времени порядок SHALL определяться по убыванию `id`. Число записей MUST NOT превышать `maxEntries`. Каждая запись SHALL содержать `id` — положительный целый идентификатор, уникальный в пределах процесса, `occurredAt` — момент события в формате ISO 8601, `type`, `searchId` — UUID поиска или `null`, и `searchName` — название поиска или `null`. Для типа `search.updated` запись SHALL содержать `changedFields`, для `search.status_changed` — `enabledBefore` и `enabledAfter`, для `run.finished` — `trigger`, `status`, `fetchedCount`, `insertedCount`, `updatedCount`, `unchangedCount` и `error`, для отклонённых типов — `operation`, `httpStatus` и `errorCode`. Пагинация MUST NOT требоваться.

#### Scenario: Чтение журнала
- **WHEN** клиент с верным ключом запрашивает `GET /api/v1/logs`
- **THEN** API отвечает `200` с `mode`, `maxEntries` и `entries`, где новые записи идут первыми

#### Scenario: Пустой журнал
- **WHEN** клиент запрашивает журнал до записи событий
- **THEN** API отвечает `200` с пустым массивом `entries` и настроенными `mode` и `maxEntries`

#### Scenario: Маршрут защищён ключом
- **WHEN** клиент запрашивает `GET /api/v1/logs` без заголовка `Authorization`
- **THEN** API отвечает `401` с `errorCode: UNAUTHORIZED` и не возвращает журнал

### Requirement: Содержимое и безопасность записей
Записи журнала MUST NOT содержать значения фильтров поиска, тела запросов, заголовок или значение ключа доступа Collector API, API-ключ HH Connector и заголовок авторизации HH Connector. Интерактивный поиск, запросы на чтение и отказы авторизации MUST NOT создавать записи ни в одном режиме.

#### Scenario: Фильтры не раскрываются
- **WHEN** поиск изменён с новыми значениями фильтров
- **THEN** событие содержит в `changedFields` имя `filters`, но не содержит значений фильтров

#### Scenario: Интерактивный поиск и чтение
- **WHEN** клиент выполняет `POST /api/v1/search` или запрос `GET`
- **THEN** журнал не получает новых записей

#### Scenario: Ключи не попадают в журнал
- **WHEN** клиент читает журнал или событие записи, созданное при работе Collector API
- **THEN** в записях и ответе отсутствуют значения ключей доступа и заголовки авторизации

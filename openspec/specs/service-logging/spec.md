# service-logging Specification

## Purpose

Даёт Collector API структурированные stdout-логи о входящих HTTP-запросах, исходящих запросах в HH Connector, жизненном цикле сбора, постановке и публикации событий очереди, состоянии NATS и повторяющихся ошибках. In-memory журнал `/logs`, HTTP API и Collector Admin не меняются; логи внешних потребителей NATS остаются вне Collector.

## Requirements

### Requirement: Структурированный формат stdout-логов
Collector API SHALL выводить логи в stdout/stderr контейнера в виде однострочных JSON-записей. Каждая запись SHALL содержать `level`, `timestamp` и `message`. Записи, созданные кодом приложения, SHALL дополнительно содержать строковое поле `event` со стабильным именем события. Stacktrace ошибки MUST находиться в той же JSON-записи в поле `error.stack` и MUST NOT выводиться отдельными многострочными записями. Записи самого NestJS о старте и ошибках фреймворка MUST использовать тот же однострочный JSON-формат. Под stdout-логами понимаются оба потока контейнера, которые объединяет `docker logs`.

#### Scenario: Запись HTTP-запроса
- **WHEN** Collector API завершает обработку HTTP-запроса
- **THEN** в stdout появляется ровно одна JSON-строка с `level`, `timestamp`, `message`, `event: http.request.completed`, `requestId`, `method`, `path`, `statusCode` и `durationMs`

#### Scenario: Ошибка со stacktrace
- **WHEN** обработка запроса или фоновая операция завершается необработанной ошибкой
- **THEN** stacktrace располагается в поле `error.stack` той же JSON-записи, а не выводится отдельными строками

#### Scenario: Логи фреймворка
- **WHEN** Collector API запускается
- **THEN** записи NestJS о загрузке модулей и маршрутов выводятся однострочным JSON в том же формате

### Requirement: Уровень stdout-логов через окружение
Collector API SHALL читать уровень stdout-логов из переменной окружения `COLLECTOR_LOG_LEVEL`. Допустимые значения — `error`, `warn`, `info`, `debug`, `verbose`; при отсутствии переменной или пустом значении уровень SHALL быть `info`. Уровень `error` включает только `error`/`fatal`, `warn` добавляет `warn`, `info` добавляет `log`, `debug` добавляет `debug`, `verbose` добавляет `verbose`. Записи ниже выбранного уровня MUST NOT выводиться. При некорректном значении Collector API MUST не запускаться и сообщать об ошибке конфигурации.

#### Scenario: Значение по умолчанию
- **WHEN** Collector API запускается без `COLLECTOR_LOG_LEVEL` или с пустым значением
- **THEN** уровень логирования равен `info`: видны успешные изменяющие запросы, события сбора, очереди и ошибки, но не успешные GET-запросы

#### Scenario: Уровень debug
- **WHEN** Collector API запускается с `COLLECTOR_LOG_LEVEL=debug`
- **THEN** выводятся также успешные GET-запросы, включая опрос `/api/v1/logs`, `/api/v1/searches/:id/runs/:runId` и `/health`

#### Scenario: Уровень error
- **WHEN** Collector API запускается с `COLLECTOR_LOG_LEVEL=error`
- **THEN** записи уровней `warn`, `log`, `debug` и `verbose` не выводятся

#### Scenario: Некорректное значение
- **WHEN** `COLLECTOR_LOG_LEVEL` равен значению вне списка допустимых
- **THEN** Collector API не запускается и сообщает об ошибке конфигурации

### Requirement: Логирование входящих HTTP-запросов
Для каждого HTTP-запроса к `/api/v1/*` и `/health` Collector API SHALL после его завершения писать одну запись `http.request.completed` с `requestId`, `method`, `path` без query string, `statusCode` и `durationMs`. Успешный GET/HEAD SHALL писаться на уровне `debug`, успешный POST/PATCH/DELETE — на уровне `log`; ответ `4xx` — на уровне `warn`, `5xx` — на уровне `error`. Запись SHALL содержать безопасную сводку ответа: для массива — `itemsCount`; для объекта с массивом `items` — `itemsCount` и присутствующие `total`, `page`, `limit`, `hasNextPage`; для поиска — `searchId`; для запуска — `runId`, `searchId`, `runStatus`; для журнала — `mode` и `entriesCount`; для статистики — `windowsCount`; для диагностики — `summaryCount` и `historyCount`; для ответа с ошибкой — `errorCode`, если он присутствует. Тело ответа, заголовки и query string MUST NOT логироваться. Запросы статических файлов админки и Swagger MUST NOT логироваться как `http.request.completed`.

#### Scenario: Интерактивный поиск
- **WHEN** `POST /api/v1/search` успешно возвращает страницу с массивом `items`
- **THEN** запись `http.request.completed` содержит `method: POST`, `path: /api/v1/search`, `statusCode: 200`, `itemsCount`, `page` и `hasNextPage`, а её уровень равен `log`

#### Scenario: Каталог с пагинацией
- **WHEN** запрос `GET /api/v1/vacancies?page=2&limit=20` успешно возвращает страницу каталога
- **THEN** запись содержит путь без query, `itemsCount`, `total`, `page` и `limit`, а её уровень равен `debug`

#### Scenario: Отказ авторизации
- **WHEN** запрос к защищённому маршруту отклонён с ответом `401` и `errorCode: UNAUTHORIZED`
- **THEN** запись содержит `statusCode: 401`, `errorCode: UNAUTHORIZED` и уровень `warn`, но не содержит значения заголовка `Authorization`

#### Scenario: Ошибка коннектора
- **WHEN** `POST /api/v1/search` завершается ответом `502` с `errorCode` от HH Connector
- **THEN** запись содержит `statusCode: 502`, этот `errorCode` и уровень `error`

#### Scenario: Сводка ответа запуска
- **WHEN** запрос возвращает объект запуска сбора
- **THEN** запись `http.request.completed` содержит `runId`, `searchId` и `runStatus` и не содержит счётчиков и других полей тела ответа

#### Scenario: Статические файлы
- **WHEN** браузер запрашивает статический файл Collector Admin или Swagger
- **THEN** запись `http.request.completed` для этого запроса не создаётся

### Requirement: Корреляция записей
Collector API SHALL назначать каждому HTTP-запросу к `/api/v1/*` и `/health` новый UUID `requestId`. Все записи приложения, созданные при обработке этого запроса, включая запись о завершении запроса, исходящие запросы в HH Connector и запись о постановке событий в outbox, SHALL содержать один и тот же `requestId`. Записи запуска сбора SHALL содержать `runId` и `searchId`; для ручного запуска к ним SHALL добавляться `requestId` запроса-инициатора. Плановый запуск MUST NOT содержать `requestId`.

#### Scenario: Один requestId на запрос
- **WHEN** два разных HTTP-запроса выполняются последовательно
- **THEN** их `requestId` различаются, а все записи, созданные обработкой одного запроса, содержат его `requestId`

#### Scenario: Интерактивный поиск и очередь
- **WHEN** `POST /api/v1/search` обращается к HH Connector и добавляет события в outbox
- **THEN** записи `http.request.completed`, `hh_connector.request.completed` и `outbox.events_queued` содержат одинаковый `requestId`

#### Scenario: Ручной запуск сбора
- **WHEN** `POST /api/v1/searches/:id/runs` создаёт запуск, который затем выполняется в фоне
- **THEN** записи `collection.run.started`, `collection.run.finished` и исходящих запросов этого запуска содержат его `runId` и `searchId`, а также `requestId` запроса-инициатора

#### Scenario: Плановый запуск сбора
- **WHEN** запуск сбора инициирован планировщиком без HTTP-запроса
- **THEN** его записи содержат `runId` и `searchId` и не содержат `requestId`

### Requirement: Логирование исходящих запросов в HH Connector
Collector API SHALL писать по одной записи на каждый исходящий запрос к HH Connector: `hh_connector.request.completed` при успехе и `hh_connector.request.failed` при ошибке. Запись SHALL содержать `endpoint` (`vacancies` или `upstream-diagnostics`), `durationMs`, для запроса выдачи — номер страницы `page`, а также результат: для успешной выдачи — `itemsCount`, `hasNextPage`, `issuesCount`, для успешной диагностики — `summaryCount`, `historyCount`, для ошибки — `errorCode`. Успешный запрос SHALL писаться на уровне `log`, `HhConnectorError` — на уровне `warn`, неожиданная ошибка — на уровне `error` со stacktrace. URL, query-параметры, текст поиска, фильтры и API-ключ MUST NOT логироваться. Запись SHALL содержать `requestId` или `runId` из контекста, если он есть.

#### Scenario: Успешная страница выдачи
- **WHEN** Collector API получает от HH Connector страницу выдачи
- **THEN** запись `hh_connector.request.completed` содержит `endpoint: vacancies`, `page`, `durationMs`, `itemsCount`, `hasNextPage` и `issuesCount`, но не содержит URL, текста поиска и фильтров

#### Scenario: Ошибка коннектора
- **WHEN** запрос в HH Connector завершается таймаутом
- **THEN** запись `hh_connector.request.failed` содержит `errorCode: HH_CONNECTOR_TIMEOUT` и уровень `warn`, но не содержит URL с query-параметрами

#### Scenario: Проблемы в ответе коннектора
- **WHEN** HH Connector возвращает проблемы в `issues`
- **THEN** запись содержит только их количество `issuesCount`, а содержимое проблем, включая `pageUrl`, в неё не попадает

### Requirement: Логирование запусков сбора
Collector API SHALL писать `collection.run.started` после создания запуска и `collection.run.finished` после его перехода в терминальный статус. Запись о старте SHALL содержать `runId`, `searchId` и `trigger`. Запись о завершении SHALL содержать `runId`, `searchId`, `trigger`, `status`, `fetchedCount`, `insertedCount`, `updatedCount`, `unchangedCount`, `pagesFetched`, `durationMs` и `errorCode`. Успешный запуск SHALL писаться на уровне `log`, `partial` — на уровне `warn`, `failed` — на уровне `error`. При `partial`/`failed` с `HhConnectorError` код ошибки MUST присутствовать в `errorCode` записи о завершении. Записи `collection.issue` о проблемах коннектора SHALL содержать `code`, `severity`, `field` и номер страницы `page`, но MUST NOT содержать `pageUrl` с поисковым запросом.

#### Scenario: Успешный запуск
- **WHEN** ручной запуск сбора завершается со статусом `success`
- **THEN** в stdout есть `collection.run.started` с `runId`, `searchId`, `trigger`, а затем `collection.run.finished` с итоговыми счётчиками, `pagesFetched`, `durationMs` и уровнем `log`

#### Scenario: Ошибка HH Connector
- **WHEN** запуск сбора завершается `partial` или `failed` из-за `HhConnectorError`
- **THEN** `collection.run.finished` содержит его код в `errorCode` и пишется на уровне `warn` или `error`

#### Scenario: Проблема коннектора без URL
- **WHEN** коннектор вернул проблему с `pageUrl`, содержащим поисковый запрос
- **THEN** запись `collection.issue` содержит `code`, `severity`, `field` и номер страницы, но не содержит `pageUrl`, URL и текст поиска

### Requirement: Логирование постановки событий в outbox
После успешного коммита транзакции, создавшей строки `vacancy_outbox`, Collector API SHALL писать `outbox.events_queued` с количествами `discovered`, `updated` и общим `queued`. Запись SHALL создаваться только при `queued > 0` и MUST NOT создаваться для транзакции, которая откатилась, а также когда у вакансий не было нормализованных изменений. Запись SHALL содержать контекст: `requestId` для интерактивного поиска, `runId` и `searchId` для сбора, а для сбора также `page`. Payload событий и снимок вакансии MUST NOT логироваться.

#### Scenario: Интерактивный поиск добавил и обновил вакансии
- **WHEN** `POST /api/v1/search` в одной транзакции создаёт две новые вакансии и обновляет одну существующую
- **THEN** после коммита пишется `outbox.events_queued` с `discovered: 2`, `updated: 1`, `queued: 3` и `requestId` запроса

#### Scenario: Все вакансии без изменений
- **WHEN** повторный запрос находит только вакансии без изменений нормализованных полей карточки
- **THEN** запись `outbox.events_queued` не создаётся

#### Scenario: Откат транзакции
- **WHEN** вставка события в `vacancy_outbox` завершается ошибкой и транзакция откатывается
- **THEN** запись `outbox.events_queued` не создаётся

#### Scenario: Страница сбора
- **WHEN** при обходе страницы сбора транзакция создаёт события outbox
- **THEN** запись содержит `runId`, `searchId`, `page`, `discovered`, `updated` и `queued`

### Requirement: Логирование публикации событий и состояния outbox
Для каждого непустого прохода публикации Collector API SHALL писать `outbox.events_published` с `published`, `discovered`, `updated`, `durationMs`, `outboxDepth` и `oldestOutboxAgeMs` — размером и возрастом старейшей строки `vacancy_outbox` после удаления опубликованных строк. Пустой проход MUST NOT создавать запись. При ошибке публикации или подключения к NATS Collector API SHALL писать `outbox.publish.failed` с ошибкой и текущими `outboxDepth` и `oldestOutboxAgeMs`. Payload и снимок вакансии из записей публикатора MUST NOT логироваться.

#### Scenario: Успешная публикация
- **WHEN** публикатор отправил в NATS события и удалил опубликованные строки outbox
- **THEN** запись `outbox.events_published` содержит число опубликованных событий по типам, `durationMs`, оставшийся размер outbox и возраст старейшей строки

#### Scenario: Пустой проход
- **WHEN** публикатор проверяет outbox, но событий для публикации нет
- **THEN** запись `outbox.events_published` не создаётся

#### Scenario: Ошибка публикации
- **WHEN** NATS недоступен во время публикации
- **THEN** запись `outbox.publish.failed` содержит ошибку, текущий `outboxDepth` и `oldestOutboxAgeMs`, но не содержит payload событий

### Requirement: Логирование жизненного цикла NATS
Collector API SHALL логировать подключение и состояние соединения с NATS. После успешного подключения и проверки stream `VACANCIES` SHALL писаться `nats.connected`; события `disconnect`, `reconnecting`, `reconnect`, `closed` клиента NATS SHALL превращаться в записи `nats.disconnected`, `nats.reconnecting`, `nats.reconnected` и `nats.closed`; события ошибок сервера и slow consumer SHALL писаться на уровне `warn`. События пингов, обновлений кластера и прочие внутренние статусы клиента MUST NOT создавать записи. Успешная публикация MUST NOT создавать запись NATS на каждое сообщение — только запись `outbox.events_published` на проход.

#### Scenario: Первое подключение
- **WHEN** Collector API успешно подключается к NATS и создаёт или проверяет stream
- **THEN** в stdout есть запись `nats.connected`

#### Scenario: Потеря и восстановление соединения
- **WHEN** соединение с NATS теряется, а затем восстанавливается
- **THEN** в stdout есть записи `nats.disconnected`, `nats.reconnecting` и `nats.reconnected`

#### Scenario: Внутренние статусы клиента
- **WHEN** клиент NATS сообщает о пинге или обновлении кластера
- **THEN** новая запись о статусе NATS не создаётся

#### Scenario: Закрытие соединения
- **WHEN** Collector API закрывает соединение с NATS при остановке
- **THEN** в stdout есть запись `nats.closed`

### Requirement: Подавление повторяющихся ошибок
Для повторяющихся сбоев периодических операций — прохода публикатора, тика планировщика и старта планового запуска конкретного поиска — Collector API SHALL логировать первый сбой сразу. Повторные сбои той же операции в течение 5 минут MUST NOT создавать отдельные записи; при следующем выводе после окна запись SHALL содержать `suppressedCount` — число подавленных сбоев с прошлой записи. После успешного выполнения операции Collector API SHALL один раз писать восстановление (`outbox.publish.recovered` или `collection.scheduler.recovered`) с суммарным числом подавленных сбоев и сбрасывать состояние. Ключ подавления SHALL различать операции и `searchId`, включая старт планового запуска конкретного поиска. Записи `collection.run.finished` MUST NOT подавляться — каждый завершённый запуск пишется один раз.

#### Scenario: Первый сбой
- **WHEN** публикатор впервые не смог опубликовать события
- **THEN** запись `outbox.publish.failed` создаётся сразу

#### Scenario: Повторные сбои
- **WHEN** публикатор продолжает падать с той же ошибкой в пределах 5 минут
- **THEN** отдельные записи не создаются, а следующая запись после окна содержит `suppressedCount` с числом подавленных попыток

#### Scenario: Восстановление
- **WHEN** после серии сбоев публикатор успешно публикует события
- **THEN** создаётся одна запись `outbox.publish.recovered` с числом подавленных сбоев

#### Scenario: Планировщик
- **WHEN** тик планировщика или старт планового запуска поиска повторяет ошибку
- **THEN** записи подавляются по тому же правилу, а успешный тик или старт создаёт `collection.scheduler.recovered`

#### Scenario: Завершение запуска не подавляется
- **WHEN** несколько запусков сбора подряд завершаются с ошибкой
- **THEN** для каждого запуска создаётся отдельная запись `collection.run.finished`

### Requirement: Защита секретов и приватность логов
Stdout-логи Collector API MUST NOT содержать значения заголовка `Authorization`, API-ключи, cookies, пароли, токены, тела запросов и ответов, содержимое фильтров и текст поиска, `sourceData`, payload событий и карточки вакансий. Логи SHALL содержать только идентификаторы, счётчики, статусы, коды ошибок, имена полей и stacktrace ошибок. Логгер SHALL быть настроен на редактирование типовых ключей (`authorization`, `apiKey`, `api_key`, `password`, `secret`, `token`, `cookie`) как дополнительную защиту. URL HH Connector и `pageUrl` проблем MUST NOT попадать в логи.

#### Scenario: Запрос без ключа доступа
- **WHEN** запрос отклонён с `401` из-за отсутствующего или неверного API-ключа
- **THEN** запись о запросе содержит статус и `errorCode`, но не содержит переданный токен и заголовок `Authorization`

#### Scenario: Фильтры поиска
- **WHEN** создаётся или изменяется поиск с фильтрами, либо выполняется интерактивный поиск с текстом и фильтрами
- **THEN** значения фильтров и текст поиска не попадают ни в одну запись stdout

#### Scenario: События очереди
- **WHEN** события добавляются в outbox или публикуются в NATS
- **THEN** записи содержат только количества и метаданные, но не payload события, не снимок вакансии и не `sourceData`

#### Scenario: Проблемы коннектора
- **WHEN** HH Connector вернул проблему со ссылкой на страницу выдачи
- **THEN** в лог попадают код, поле и номер страницы, но не `pageUrl` и не query-параметры

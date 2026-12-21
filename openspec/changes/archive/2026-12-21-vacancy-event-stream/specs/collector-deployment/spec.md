## ADDED Requirements

### Requirement: NATS JetStream в production-стеке
Production Compose SHALL запускать сервис `nats` с включённым JetStream и постоянным томом для данных. Сервис NATS MUST NOT публиковать порт на хосте. NATS SHALL быть подключён к внутренней сети Compose и к существующей сети приложений (`APP_NETWORK`, для этого проекта — `timeweeb`), чтобы будущие сервисы-потребители могли обращаться к потоку. Collector SHALL обращаться к NATS по адресу из `NATS_URL`; production-стек SHALL использовать `nats://nats:4222`, если `NATS_URL` не задан. Deploy SHALL запускать NATS до запуска Collector API. Автоматический откат API MUST NOT удалять том NATS. Данные NATS SHALL сохраняться при пересоздании контейнера без удаления тома.

#### Scenario: Запуск NATS с JetStream
- **WHEN** production-стек запускается через `compose.prod.yaml`
- **THEN** сервис `nats` работает с включённым JetStream и постоянным томом

#### Scenario: Отсутствие публичного порта NATS
- **WHEN** проверяются сети и опубликованные порты production-стека
- **THEN** NATS не имеет порта на хосте и доступен только через Docker-сети

#### Scenario: Доступ из сети приложений
- **WHEN** сервис в сети `APP_NETWORK` обращается к `nats:4222`
- **THEN** имя `nats` резолвится и соединение принимается

#### Scenario: Подключение Collector к NATS
- **WHEN** сервис Collector запускается в production-стеке
- **THEN** он получает адрес NATS через `NATS_URL` и использует `nats://nats:4222`, если переменная не задана

#### Scenario: Сохранность данных NATS
- **WHEN** контейнер NATS пересоздаётся без удаления постоянного тома
- **THEN** сохранённые в JetStream данные остаются доступными

#### Scenario: Запуск NATS до API
- **WHEN** deploy выпускает новую версию
- **THEN** сервис NATS запускается до запуска Collector API

#### Scenario: Откат API не затрагивает NATS
- **WHEN** deploy откатывает Collector API на предыдущий образ
- **THEN** том NATS и его данные остаются на месте

## MODIFIED Requirements

### Requirement: Развёртывание и конфигурация на VPS
Workflow SHALL разворачивать production-стек на VPS из опубликованных образов через Docker Compose. Runtime-окружение SHALL формироваться из переменных и секретов GitHub и передаваться на VPS; секреты MUST NOT попадать в репозиторий, образы или журналы. Сервис Collector SHALL сохранять имя `job-collector`. Runtime-окружение SHALL включать период тика планировщика из переменной выпуска `COLLECTOR_SCHEDULER_TICK_SECONDS`; при её отсутствии SHALL использоваться значение 60 секунд. Runtime-окружение SHALL включать режим журнала из переменной выпуска `COLLECTOR_LOG_MODE`; при её отсутствии SHALL использоваться значение `basic`. Runtime-окружение SHALL включать лимит журнала из переменной выпуска `COLLECTOR_LOG_MAX_ENTRIES`; при её отсутствии SHALL использоваться значение `500`. Runtime-окружение SHALL включать адрес NATS из переменной выпуска `NATS_URL`. Workflow SHALL проверять, что заданное значение периода тика — целое положительное число, `COLLECTOR_LOG_MODE` — `basic` или `full`, `COLLECTOR_LOG_MAX_ENTRIES` — целое положительное число, а `NATS_URL` задан и является адресом с схемой `nats://` или `tls://`, до развёртывания.

#### Scenario: Развёртывание нового SHA
- **WHEN** workflow разворачивает успешно опубликованный SHA
- **THEN** VPS загружает нужные образы и пересоздаёт сервис Collector через Compose, не собирая образ локально

#### Scenario: Передача окружения
- **WHEN** workflow формирует production-окружение
- **THEN** значения из переменных и секретов GitHub, включая `NATS_URL`, записываются в файл на VPS с ограниченным доступом и не выводятся в журнал

#### Scenario: Обязательные настройки приложения
- **WHEN** сервис Collector запускается на VPS
- **THEN** он получает адрес и ключ HH Connector, ключ доступа Collector API, строку подключения к БД, лимит страниц, период тика планировщика, режим и лимит журнала, а также адрес NATS из настроек выпуска

#### Scenario: Период тика не задан
- **WHEN** переменная `COLLECTOR_SCHEDULER_TICK_SECONDS` не задана в настройках выпуска
- **THEN** API получает значение по умолчанию 60 секунд

#### Scenario: Некорректный период тика
- **WHEN** заданная переменная `COLLECTOR_SCHEDULER_TICK_SECONDS` не является целым положительным числом
- **THEN** workflow завершается ошибкой до развёртывания

#### Scenario: Настройки журнала не заданы
- **WHEN** переменные `COLLECTOR_LOG_MODE` и `COLLECTOR_LOG_MAX_ENTRIES` не заданы в настройках выпуска
- **THEN** API получает режим журнала `basic` и лимит 500 записей

#### Scenario: Некорректный режим журнала
- **WHEN** заданная переменная `COLLECTOR_LOG_MODE` не равна `basic` или `full`
- **THEN** workflow завершается ошибкой до развёртывания

#### Scenario: Некорректный лимит журнала
- **WHEN** заданная переменная `COLLECTOR_LOG_MAX_ENTRIES` не является целым положительным числом
- **THEN** workflow завершается ошибкой до развёртывания

#### Scenario: NATS_URL не задан
- **WHEN** переменная `NATS_URL` отсутствует в настройках выпуска
- **THEN** workflow завершается ошибкой до развёртывания

#### Scenario: Некорректный NATS_URL
- **WHEN** значение `NATS_URL` не является адресом с схемой `nats://` или `tls://`
- **THEN** workflow завершается ошибкой до развёртывания

#### Scenario: Откат на окружение без NATS_URL
- **WHEN** deploy откатывает API на предыдущий образ с прежним окружением, в котором `NATS_URL` ещё не было
- **THEN** production-Compose подставляет `nats://nats:4222` и не завершается ошибкой из-за отсутствующей переменной

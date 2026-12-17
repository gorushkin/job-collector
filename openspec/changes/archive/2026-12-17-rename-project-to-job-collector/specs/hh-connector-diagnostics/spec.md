## MODIFIED Requirements

### Requirement: Прокси диагностики HH Connector
Система SHALL предоставлять в Collector API маршрут `GET /api/v1/hh-connector/diagnostics`. При запросе система SHALL обращаться к `GET /api/v1/upstream-diagnostics` HH Connector по настроенному `HH_CONNECTOR_BASE_URL` с заголовком `Authorization: Bearer` и настроенным `HH_CONNECTOR_API_KEY`. Успешный ответ SHALL иметь статус `200` и содержать снимок `startedAt`, `summary` и `history`, прошедший проверку схемы; известные поля снимка SHALL сохраняться, неизвестные MUST игнорироваться. Collector API MUST выполнять обращение к коннектору на сервере; ответ MUST NOT содержать API-ключ HH Connector, заголовок авторизации или базовый адрес коннектора. Снимок MUST NOT сохраняться в базе и MUST NOT связываться с запусками или поисками; каждый запрос Collector API SHALL получать новое состояние коннектора. При сетевой ошибке, таймауте, не-2xx ответе, некорректном JSON или несоответствии схеме Collector API SHALL отвечать `502` со стандартным телом ошибки и `errorCode`: `HH_CONNECTOR_UNAVAILABLE` для сетевой ошибки, `HH_CONNECTOR_TIMEOUT` для таймаута, `HH_CONNECTOR_HTTP_<status>` для не-2xx ответа и `HH_CONNECTOR_INVALID_RESPONSE` для некорректного ответа; тело ошибки MUST NOT содержать диагностические данные.

#### Scenario: Успешный прокси-запрос
- **WHEN** клиент запрашивает `GET /api/v1/hh-connector/diagnostics`, а HH Connector отвечает снимком
- **THEN** Collector API отвечает `200` с тем же `startedAt`, `summary` и `history`, а запрос к коннектору содержит Bearer-ключ из конфигурации API

#### Scenario: Ключ остаётся на сервере
- **WHEN** браузер открывает попап диагностики или запрашивает маршрут Collector API
- **THEN** API-ключ HH Connector не присутствует в запросах браузера и ответах Collector API

#### Scenario: Коннектор недоступен
- **WHEN** обращение к HH Connector завершается сетевой ошибкой или таймаутом
- **THEN** Collector API отвечает `502` с `errorCode` `HH_CONNECTOR_UNAVAILABLE` или `HH_CONNECTOR_TIMEOUT` и без диагностических данных

#### Scenario: Коннектор вернул ошибку
- **WHEN** HH Connector отвечает статусом, отличным от `2xx`
- **THEN** Collector API отвечает `502` с `errorCode` `HH_CONNECTOR_HTTP_<status>` и без диагностических данных

#### Scenario: Некорректный ответ коннектора
- **WHEN** HH Connector возвращает некорректный JSON или снимок не соответствует схеме
- **THEN** Collector API отвечает `502` с `errorCode` `HH_CONNECTOR_INVALID_RESPONSE` и без диагностических данных

#### Scenario: Диагностика не сохраняется
- **WHEN** клиент дважды запрашивает маршрут диагностики
- **THEN** оба запроса обращаются к HH Connector, а в базе Job Collector не появляется записей диагностики

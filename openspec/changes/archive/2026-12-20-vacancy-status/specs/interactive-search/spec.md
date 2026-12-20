## MODIFIED Requirements

### Requirement: Маршрут интерактивного поиска
Collector API SHALL предоставлять маршрут `POST /api/v1/search`, принимающий тело `{ filters, page }`. `filters` SHALL соответствовать контракту фильтров сохранённого поиска: обязательный непустой `text` и необязательные `excluded_text`, `area`, `professional_role`, `search_field`, `experience`, `work_format`, `search_period`, `order_by`, без `page` и `all`. `page` SHALL быть целым числом не меньше 1 и по умолчанию равен 1. Неизвестные поля и недопустимые значения MUST давать `400` с `errorCode: INVALID_SEARCH_QUERY`, списком `issues` и без обращения к HH Connector. Для валидного запроса Collector API SHALL запросить у HH Connector ровно одну страницу выдачи с этими фильтрами, `all=false` и номером страницы коннектора, равным `page - 1`; он MUST NOT запрашивать следующую страницу, запускать фоновый сбор или создавать запуск. Успешный ответ SHALL иметь статус `200` и содержать `items`, `page` с применённым номером страницы, нумеруемым с 1, и `hasNextPage` со значением `true`, `false` или `null` из ответа коннектора. `items` SHALL содержать вакансии этой страницы в порядке ответа коннектора без повторов `externalId` внутри страницы, в том же наборе полей, что и вакансия каталога, включая вычисляемое поле `status`, и MUST NOT содержать `sourceData`. Поле `status` SHALL присутствовать в каждом элементе `items`, MUST NOT быть `null` и SHALL вычисляться из `sourceCreatedAt` и `lastChangedAt` относительно времени запроса по тем же правилам, что и статус вакансии каталога. Наличие `issues` или `diagnostics` в ответе коннектора, а также `hasNextPage: null` MUST NOT приводить к ошибке. При ошибке обращения к HH Connector Collector API SHALL отвечать `502` с `errorCode` `HH_CONNECTOR_UNAVAILABLE`, `HH_CONNECTOR_TIMEOUT`, `HH_CONNECTOR_INVALID_RESPONSE` или `HH_CONNECTOR_HTTP_<status>` и без `items`.

#### Scenario: Одна страница выдачи
- **WHEN** клиент отправляет валидный запрос с фильтрами и `page: 2`, а HH Connector возвращает вторую страницу
- **THEN** Collector API делает один запрос к коннектору с `page=1` и `all=false`, отвечает `200` с `items`, `page: 2` и `hasNextPage` из ответа и не запрашивает следующую страницу

#### Scenario: Некорректный запрос
- **WHEN** в `filters` отсутствует `text`, указано неизвестное поле или `page` меньше 1
- **THEN** Collector API отвечает `400` с `INVALID_SEARCH_QUERY` и не обращается к HH Connector

#### Scenario: Пустая страница коннектора
- **WHEN** HH Connector возвращает пустой `items` и `hasNextPage: false`
- **THEN** Collector API отвечает `200` с пустым `items`, `page` из запроса и `hasNextPage: false`

#### Scenario: Неизвестное продолжение
- **WHEN** HH Connector возвращает `hasNextPage: null`
- **THEN** Collector API отвечает `200` с полученными `items` и `hasNextPage: null`

#### Scenario: Замечания коннектора
- **WHEN** HH Connector возвращает страницу с `issues` или `diagnostics`, но с валидными `items`, `page` и `hasNextPage`
- **THEN** Collector API отвечает `200` и не считает это ошибкой

#### Scenario: Ошибка коннектора
- **WHEN** обращение к HH Connector завершается сетевой ошибкой, таймаутом, не-2xx ответом или некорректным ответом
- **THEN** Collector API отвечает `502` с соответствующим кодом ошибки и без `items`

#### Scenario: Порядок и форма элементов
- **WHEN** HH Connector возвращает страницу с вакансиями
- **THEN** `items` содержит их в порядке коннектора без дублей `externalId` и в полях каталога, включая `status`, без `sourceData`

#### Scenario: Вычисляемый статус присутствует
- **WHEN** Collector API отвечает на запрос интерактивного поиска
- **THEN** каждый элемент `items` содержит `status` со значением из `c5min`, `c1h`, `c24h`, `u5min`, `u1h`, `u24h`, `old`, `unknown`

#### Scenario: Статус свежей вакансии в выдаче поиска
- **WHEN** HH Connector возвращает карточку, у которой `createdAt` моложе 5 минут
- **THEN** элемент `items` для этой вакансии содержит `status: c5min`

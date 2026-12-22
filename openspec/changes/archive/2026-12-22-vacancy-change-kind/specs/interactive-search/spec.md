## MODIFIED Requirements

### Requirement: Маршрут интерактивного поиска
Collector API SHALL предоставлять маршрут `POST /api/v1/search`, принимающий тело `{ filters, page }`. `filters` SHALL соответствовать контракту фильтров сохранённого поиска: обязательный непустой `text` и необязательные `excluded_text`, `area`, `professional_role`, `search_field`, `experience`, `work_format`, `search_period`, `order_by`, без `page` и `all`. `page` SHALL быть целым числом не меньше 1 и по умолчанию равен 1. Неизвестные поля и недопустимые значения MUST давать `400` с `errorCode: INVALID_SEARCH_QUERY`, списком `issues` и без обращения к HH Connector. Для валидного запроса Collector API SHALL запросить у HH Connector ровно одну страницу выдачи с этими фильтрами, `all=false` и номером страницы коннектора, равным `page - 1`; он MUST NOT запрашивать следующую страницу, запускать фоновый сбор или создавать запуск. Успешный ответ SHALL иметь статус `200` и содержать `items`, `page` с применённым номером страницы, нумеруемым с 1, и `hasNextPage` со значением `true`, `false` или `null` из ответа коннектора. `items` SHALL содержать вакансии этой страницы в порядке ответа коннектора без повторов `externalId` внутри страницы, в том же наборе полей, что и вакансия каталога, включая сохранённое поле `workFormats` и вычисляемые поля `status` и `novelty`, и MUST NOT содержать `sourceData`. Поле `workFormats` SHALL присутствовать в каждом элементе, быть массивом строк или `null` и сохранять неизвестные строковые коды без изменений. Поле `status` SHALL присутствовать в каждом элементе, MUST NOT быть `null` и SHALL вычисляться из `sourceCreatedAt` и `lastChangedAt` относительно времени запроса по тем же правилам, что и статус вакансии каталога. Поле `novelty` SHALL присутствовать в каждом элементе, SHALL принимать `H`, `D`, `W`, `M` или `null` и SHALL вычисляться из `publishedAt` и `lastChangedAt` по тем же правилам, что и новизна вакансии каталога. Каждый элемент `items` SHALL содержать поле `changeKind` со значением `discovered`, `updated` или `unchanged`. `changeKind` SHALL вычисляться при обработке этого запроса по наличию вакансии в каталоге до обработки и трём датам карточки: `discovered` — вакансии не было в каталоге, `updated` — вакансия была и хотя бы одна из дат `publishedAt`, `sourceCreatedAt` или `lastChangedAt` отличается, `unchanged` — вакансия была и все три даты совпали. Поле `changeKind` MUST присутствовать в каждом элементе, MUST NOT быть `null`, MUST NOT храниться в БД и MUST NOT зависеть от остальных полей карточки. `changeKind` MUST NOT менять порядок `items`: он остаётся порядком ответа коннектора. Наличие `issues` или `diagnostics` в ответе коннектора, а также `hasNextPage: null` MUST NOT приводить к ошибке. При ошибке обращения к HH Connector Collector API SHALL отвечать `502` с `errorCode` `HH_CONNECTOR_UNAVAILABLE`, `HH_CONNECTOR_TIMEOUT`, `HH_CONNECTOR_INVALID_RESPONSE` или `HH_CONNECTOR_HTTP_<status>` и без `items`.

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
- **THEN** `items` содержит их в порядке коннектора без дублей `externalId` и в полях каталога, включая `status`, `workFormats`, `novelty` и `changeKind`, без `sourceData`

#### Scenario: Форматы работы присутствуют
- **WHEN** HH Connector возвращает карточку с `workFormats: ["REMOTE", "NEW_FORMAT"]`
- **THEN** элемент `items` содержит этот массив без изменений, включая неизвестный код

#### Scenario: Вычисляемый статус присутствует
- **WHEN** Collector API отвечает на запрос интерактивного поиска
- **THEN** каждый элемент `items` содержит `status` со значением из `c5min`, `c1h`, `c24h`, `u5min`, `u1h`, `u24h`, `old`, `unknown`

#### Scenario: Вычисляемая новизна присутствует
- **WHEN** Collector API отвечает на запрос интерактивного поиска
- **THEN** каждый элемент `items` содержит `novelty` со значением `H`, `D`, `W`, `M` или `null`

#### Scenario: Новизна считается по датам
- **WHEN** HH Connector возвращает карточку, у которой `lastChangedAt` позже `publishedAt` на 3 суток
- **THEN** элемент `items` для этой вакансии содержит `novelty: W`

#### Scenario: Статус свежей вакансии в выдаче поиска
- **WHEN** HH Connector возвращает карточку, у которой `createdAt` моложе 5 минут
- **THEN** элемент `items` для этой вакансии содержит `status: c5min`

#### Scenario: Новая вакансия получает discovered
- **WHEN** в выдаче интерактивного поиска есть вакансия, которой до запроса не было в каталоге
- **THEN** элемент `items` для неё содержит `changeKind: discovered`

#### Scenario: Изменившаяся дата даёт updated
- **WHEN** вакансия уже была в каталоге, а в карточке изменилась хотя бы одна из дат `publishedAt`, `sourceCreatedAt` или `lastChangedAt`
- **THEN** элемент `items` для неё содержит `changeKind: updated`

#### Scenario: Совпавшие даты дают unchanged
- **WHEN** вакансия уже была в каталоге, все три даты карточки совпали, но счётчики откликов отличаются
- **THEN** элемент `items` для неё содержит `changeKind: unchanged`, а новые счётчики сохранены

#### Scenario: changeKind не пересортировывает выдачу
- **WHEN** HH Connector возвращает страницу, где вакансии с разными значениями `changeKind` идут в произвольном порядке
- **THEN** `items` сохраняют порядок коннектора

### Requirement: Обновление общего каталога
Collector API SHALL сохранять каждую вакансию из `items` в таблице `vacancies` по правилам сбора: один экземпляр для пары `source = hh` и `externalId`, нормализованные поля карточки и `sourceData` сохраняются, `null` остаётся отсутствующим значением. Нормализованными полями SHALL считаться `title`, `externalUrl`, `employerName`, `salaryText`, `location`, `workFormats`, `publishedAt`, `sourceCreatedAt`, `lastChangedAt`, `responsesCount` и `totalResponsesCount`; изменение только `sourceData` MUST NOT считаться изменением карточки. Степень новизны `changeKind` SHALL вычисляться по правилам сбора: новая вакансия получает `discovered`; существующая вакансия с отличающейся хотя бы одной из трёх дат — `updated`; существующая вакансия с совпавшими тремя датами — `unchanged`, даже если при этом изменились счётчики или другие поля карточки. Новая вакансия SHALL получать поля карточки, `sourceData`, `firstSeenAt`, `lastSeenAt`, `createdAt` и `updatedAt`; существующая вакансия с `updated` SHALL обновляться вместе с `sourceData`, `lastSeenAt` и `updatedAt` без изменения `firstSeenAt`; существующая вакансия с `unchanged`, у которой при совпавших датах изменилось не-датовое нормализованное поле, SHALL сохранять новые значения полей и `sourceData` и обновлять `lastSeenAt` и `updatedAt` без изменения `firstSeenAt`; существующая вакансия, у которой при совпавших датах ни одно нормализованное поле не изменилось, SHALL обновлять только `lastSeenAt` и сохранять прежние `updatedAt` и `sourceData`. Вакансия, отсутствующая в выдаче, MUST NOT удаляться и MUST NOT помечаться закрытой. Интерактивный поиск MUST NOT создавать или изменять записи `searches`, `collection_runs` и `search_vacancies`, включая `lastRun`, и MUST NOT менять признак `enabled`. Сохранённые вакансии SHALL быть доступны через `GET /api/v1/vacancies`.

#### Scenario: Новая вакансия
- **WHEN** вакансия из выдачи интерактивного поиска отсутствовала в каталоге
- **THEN** она сохраняется со всеми полями карточки, включая `workFormats`, с `sourceData` и одинаковыми `firstSeenAt`, `lastSeenAt`, `createdAt` и `updatedAt`, получает `changeKind: discovered` и становится доступна в каталоге

#### Scenario: Изменившаяся дата
- **WHEN** вакансия уже есть, а хотя бы одна из трёх дат карточки отличается
- **THEN** API сохраняет новые поля и `sourceData`, обновляет `lastSeenAt` и `updatedAt`, не меняя `firstSeenAt`, и значение `changeKind` в ответе равно `updated`

#### Scenario: Изменились только счётчики при прежних датах
- **WHEN** вакансия уже есть, все три даты совпадают, а счётчики откликов отличаются
- **THEN** API сохраняет новые счётчики и `sourceData`, обновляет `lastSeenAt` и `updatedAt`, не меняя `firstSeenAt`, а значение `changeKind` в ответе равно `unchanged`

#### Scenario: Изменилось поле карточки при прежних датах
- **WHEN** вакансия уже есть, все три даты совпадают, а отличается поле карточки, например `title` или `workFormats`
- **THEN** API сохраняет новые значения и `sourceData`, обновляет `lastSeenAt` и `updatedAt`, не меняя `firstSeenAt`, а значение `changeKind` в ответе равно `unchanged`

#### Scenario: Неизменившаяся вакансия
- **WHEN** нормализованные поля карточки совпадают, в том числе когда при совпавших датах отличается только `sourceData`
- **THEN** API обновляет только `lastSeenAt`, не меняя `updatedAt` и сохранённый `sourceData`, а значение `changeKind` в ответе равно `unchanged`

#### Scenario: Нет связи с поиском и запуском
- **WHEN** интерактивный поиск сохранил вакансии
- **THEN** записи `searches`, `collection_runs` и `search_vacancies` не создаются и не изменяются, `lastRun` поисков не меняется

#### Scenario: Пропавшая из выдачи вакансия
- **WHEN** ранее сохранённая вакансия не встретилась в выдаче интерактивного поиска
- **THEN** она остаётся в каталоге без пометки о закрытии

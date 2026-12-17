# collector-hosting Specification

## Purpose

Поставляет Collector Admin и Collector API одним контейнером, раздаёт Admin из Collector API с SPA-fallback и публикует приложение под общим базовым путём `/job-collector/`.

## Requirements

### Requirement: Единый контейнер Collector Admin и Collector API
Docker-образ Collector SHALL собираться из репозитория без предварительной сборки приложений на хосте. Сборка образа MUST собирать Collector Admin и Collector API; runtime-образ SHALL содержать собранный Admin, production-зависимости и собранный API. Runtime MUST запускать один процесс Collector API, который обслуживает статику Admin и API, и MUST слушать порт `3000`. Runtime MUST NOT требовать зависимостей, нужных только для сборки или разработки Collector Admin. Production-сервис Collector SHALL иметь сетевое имя `job-collector`; `compose.prod.yaml` MUST запускать этот сервис и MUST NOT требовать отдельного контейнера для Admin.

#### Scenario: Сборка образа с нуля
- **WHEN** из чистого checkout без каталогов `dist` собирается runtime-образ Collector
- **THEN** в образе присутствуют собранные Collector Admin и Collector API, а процесс Collector API запускается и обслуживает оба приложения

#### Scenario: Запуск без сборки на хосте
- **WHEN** runtime-образ запускается на машине, где приложения не собирались через pnpm
- **THEN** Collector Admin и Collector API доступны из контейнера без дополнительной сборки

#### Scenario: Один сервис в production
- **WHEN** production-стек поднят через `compose.prod.yaml`
- **THEN** Collector Admin и Collector API работают в сервисе `job-collector`, а отдельный контейнер Admin не требуется; сервисы `postgres` и `migrate` продолжают выполнять свои функции

### Requirement: Публичный базовый путь `/job-collector/`
Collector Admin SHALL собираться с базовым путём `/job-collector/`. Статические ресурсы Admin, ссылки и редиректы его клиентской навигации, а также браузерные запросы к Collector API MUST включать этот префикс: ресурсы по `/job-collector/assets/...`, запросы API по `/job-collector/api/v1/...`. Внутренние маршруты Collector API MUST оставаться `/api/v1/...`: префикс снимает обратный прокси, который не входит в это изменение. Один и тот же базовый путь SHALL использоваться в разработке и в production-образе.

#### Scenario: Навигация по разделам
- **WHEN** пользователь открывает `/job-collector/searches` и переходит в раздел вакансий
- **THEN** браузер открывает `/job-collector/vacancies`, а не `/vacancies`, и ссылки других разделов также содержат префикс

#### Scenario: Запрос из интерфейса к API
- **WHEN** страница Collector Admin запрашивает список поисков
- **THEN** запрос отправляется на `/job-collector/api/v1/searches` с сохранённым префиксом

#### Scenario: Ресурсы сборки
- **WHEN** проект Collector Admin собирается для production
- **THEN** построенный `index.html` ссылается на ресурсы через `/job-collector/assets/`, а не через `/assets/`

#### Scenario: Внутренний контракт API
- **WHEN** к Collector API обращаются напрямую по пути `/api/v1/searches` без префикса
- **THEN** запрос обрабатывается Collector API как прежде: префикс не входит в маршрутизацию самого API

### Requirement: Раздача Collector Admin из Collector API
Collector API в production-образе SHALL раздавать собранный Collector Admin. Для `GET` и `HEAD`-запросов к существующему файлу Collector API MUST возвращать этот файл, а для клиентских маршрутов Admin без расширения — `index.html`. Неизвестный путь под `/api` MUST получать штатный JSON-ответ `404` Collector API, а запрос отсутствующего статического файла MUST получать `404`, а не `index.html`. Маршруты документации `/docs` и `/docs-json` вне production MUST сохраняться. Раздача статики MUST NOT требовать ключ доступа; запросы к защищённым маршрутам `/api/v1/*` MUST по-прежнему требовать ключ. Collector API MUST запускаться без раздачи статики, если она не настроена, и MUST завершаться ошибкой запуска, если раздача статики настроена, а `index.html` отсутствует.

#### Scenario: Главная страница и клиентские маршруты
- **WHEN** клиент запрашивает `/` или клиентский маршрут `/searches`, `/vacancies` или `/search`
- **THEN** Collector API возвращает `index.html` Collector Admin

#### Scenario: Статический ресурс
- **WHEN** клиент запрашивает существующий файл сборки Admin, например `/assets/app.js`
- **THEN** Collector API возвращает содержимое этого файла

#### Scenario: Неизвестный маршрут API
- **WHEN** клиент запрашивает несуществующий путь под `/api`, например `/api/v1/unknown`
- **THEN** Collector API возвращает штатный JSON-ответ `404` и не возвращает `index.html`

#### Scenario: Отсутствующий файл
- **WHEN** клиент запрашивает отсутствующий файл с расширением, например `/assets/missing.js`
- **THEN** Collector API возвращает `404` и не возвращает `index.html`

#### Scenario: Документация вне production
- **WHEN** в окружении не-production клиент открывает `/docs` или `/docs-json`
- **THEN** Collector API возвращает документацию, а не `index.html`

#### Scenario: Доступ к статике и API
- **WHEN** клиент запрашивает статический ресурс без заголовка `Authorization`, а затем защищённый маршрут `/api/v1/searches` без ключа
- **THEN** статический ресурс загружается, а API-маршрут отвечает `401` с `errorCode: UNAUTHORIZED`

#### Scenario: Запуск без Admin
- **WHEN** Collector API запускается в разработке без настроенной раздачи статики
- **THEN** API запускается и обслуживает свои маршруты, не требуя сборки Collector Admin

#### Scenario: Настроенная, но отсутствующая сборка
- **WHEN** раздача статики настроена, а файл `index.html` в указанном каталоге отсутствует
- **THEN** Collector API не запускается и сообщает об ошибке конфигурации

### Requirement: Базовый путь в локальной разработке
Vite dev server SHALL обслуживать Collector Admin по `/job-collector/` и проксировать запросы `/job-collector/api` в Collector API со снятием префикса. Локальный Collector API MUST оставаться доступным по внутренним путям `/api/v1/...` и MUST NOT требовать раздачи Admin. Команды разработки и сборки проекта MUST продолжать работать, а документация MUST указывать адрес Collector Admin с префиксом `/job-collector/`.

#### Scenario: Открытие Admin в разработке
- **WHEN** разработчик запускает приложения в dev-режиме
- **THEN** Collector Admin открывается по `http://localhost:5173/job-collector/`, его навигация сохраняет префикс, а запросы к API проксируются в Collector API

#### Scenario: Прямой доступ к API в разработке
- **WHEN** разработчик обращается к API по `http://localhost:3000/api/v1/searches` с ключом
- **THEN** запрос обрабатывается без необходимости префикса `/job-collector/` и без сборки Admin

### Requirement: Идентичность проекта и границы репозитория
Проект SHALL называться Job Collector. Корневой пакет MUST иметь имя `job-collector`, а workspace-пакеты — `api` и `admin` в каталогах `apps/api` и `apps/admin`. Репозиторий SHALL содержать только приложения Collector API и Collector Admin — серверную часть с базой данных и административный фронтенд для неё. Клиентские приложения `job-hunter` и их маршруты MUST NOT входить в этот репозиторий. Публичный базовый путь приложения MUST оставаться `/job-collector/`, внутренние маршруты Collector API — `/api/v1/...`, а префикс `/job-hunter` MUST NOT использоваться. Collector Admin SHALL показывать название `Job Collector` в заголовке окна и шапке. Текущая документация репозитория SHALL называть проект Job Collector и фиксировать, что оно заменило название Job Hunter, а `job-hunter` не входит в этот репозиторий; исторические документы, артефакты завершённых change и архив MUST NOT переписываться.

#### Scenario: Состав репозитория
- **WHEN** проверяется состав приложений репозитория
- **THEN** в нём есть только `apps/api` и `apps/admin`, а приложений `job-hunter` нет

#### Scenario: Отсутствие префикса `job-hunter`
- **WHEN** проверяются маршруты, ссылки и статические ресурсы Collector Admin и Collector API
- **THEN** в них нет префикса `/job-hunter`, а публичные пути используют `/job-collector/` и `/api/v1/...`

#### Scenario: Имена пакетов
- **WHEN** проверяются `package.json` корня и обоих приложений
- **THEN** корневой пакет называется `job-collector`, а пакеты приложений — `api` и `admin`

#### Scenario: Название в интерфейсе
- **WHEN** администратор открывает Collector Admin
- **THEN** заголовок окна и шапка показывают Job Collector, а не Job Hunter

#### Scenario: Фиксация переименования
- **WHEN** читатель открывает текущую документацию проекта
- **THEN** она называет проект Job Collector, сообщает о прежнем названии Job Hunter и отдельном репозитории `job-hunter`, при этом исторические документы, артефакты завершённых change и архив содержат исходные названия

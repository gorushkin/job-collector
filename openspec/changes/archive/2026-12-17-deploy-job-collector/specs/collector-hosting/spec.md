## ADDED Requirements

### Requirement: Публичный базовый путь на поддомене
Collector Admin SHALL собираться с base path `/` и публиковаться по адресу `https://job-collector.gorushkinlab.ru/`. Статические ресурсы Admin, ссылки и редиректы клиентской навигации, а также браузерные запросы к Collector API MUST использовать корневые пути: `/assets/...`, `/searches`, `/api/v1/...`. Обратный прокси MUST передавать путь запроса в Collector API без снятия префикса. Внутренние маршруты Collector API MUST оставаться `/api/v1/...`. Один и тот же корневой base path SHALL использоваться в разработке и в production-образе.

#### Scenario: Навигация по разделам
- **WHEN** пользователь открывает `/searches` и переходит в раздел вакансий
- **THEN** браузер открывает `/vacancies`, а ссылки других разделов не содержат префикса приложения

#### Scenario: Запрос из интерфейса к API
- **WHEN** страница Collector Admin запрашивает список поисков
- **THEN** запрос отправляется на `/api/v1/searches`

#### Scenario: Ресурсы сборки
- **WHEN** проект Collector Admin собирается для production
- **THEN** построенный `index.html` ссылается на ресурсы через `/assets/`, а не через `/job-collector/assets/`

#### Scenario: Внутренний контракт API
- **WHEN** к Collector API обращаются напрямую по пути `/api/v1/searches`
- **THEN** запрос обрабатывается Collector API без необходимости снятия или добавления префикса

#### Scenario: Публичный адрес в production
- **WHEN** пользователь открывает `https://job-collector.gorushkinlab.ru/`
- **THEN** Collector API отдаёт Collector Admin, а запросы `/api/v1/...` направляются в Collector API

## MODIFIED Requirements

### Requirement: Базовый путь в локальной разработке
Vite dev server SHALL обслуживать Collector Admin по корню `/` и проксировать запросы `/api` в Collector API без изменения пути. Локальный Collector API MUST оставаться доступным по внутренним путям `/api/v1/...` и MUST NOT требовать раздачи Admin. Команды разработки и сборки проекта MUST продолжать работать, а документация MUST указывать адрес Collector Admin без префикса.

#### Scenario: Открытие Admin в разработке
- **WHEN** разработчик запускает приложения в dev-режиме
- **THEN** Collector Admin открывается по `http://localhost:5173/`, его навигация сохраняет корневой путь, а запросы к `/api/...` проксируются в Collector API

#### Scenario: Прямой доступ к API в разработке
- **WHEN** разработчик обращается к API по `http://localhost:3000/api/v1/searches` с ключом
- **THEN** запрос обрабатывается без необходимости префикса `/job-collector/` и без сборки Admin

### Requirement: Идентичность проекта и границы репозитория
Проект SHALL называться Job Collector. Корневой пакет MUST иметь имя `job-collector`, а workspace-пакеты — `api` и `admin` в каталогах `apps/api` и `apps/admin`. Репозиторий SHALL содержать только приложения Collector API и Collector Admin — серверную часть с базой данных и административный фронтенд для неё. Публичный базовый путь приложения MUST быть корнем `/`, внутренние маршруты Collector API MUST оставаться `/api/v1/...`, а префиксы `/job-hunter` и `/job-collector` MUST NOT использоваться в публичных путях. Collector Admin SHALL показывать название `Job Collector` в заголовке окна и шапке. Текущая документация репозитория SHALL называть проект Job Collector и фиксировать, что оно заменило название Job Hunter; исторические документы, артефакты завершённых change и архив MUST NOT переписываться.

#### Scenario: Состав репозитория
- **WHEN** проверяется состав приложений репозитория
- **THEN** в нём есть только `apps/api` и `apps/admin`

#### Scenario: Отсутствие устаревших префиксов
- **WHEN** проверяются маршруты, ссылки и статические ресурсы Collector Admin и Collector API
- **THEN** в них нет префиксов `/job-hunter` и `/job-collector`, а маршруты Collector API начинаются с `/api/v1/`

#### Scenario: Имена пакетов
- **WHEN** проверяются `package.json` корня и обоих приложений
- **THEN** корневой пакет называется `job-collector`, а пакеты приложений — `api` и `admin`

#### Scenario: Название в интерфейсе
- **WHEN** администратор открывает Collector Admin
- **THEN** заголовок окна и шапка показывают Job Collector, а не Job Hunter

#### Scenario: Фиксация переименования
- **WHEN** читатель открывает текущую документацию проекта
- **THEN** она называет проект Job Collector и сообщает о прежнем названии Job Hunter, при этом исторические документы, артефакты завершённых change и архив содержат исходные названия

## REMOVED Requirements

### Requirement: Публичный базовый путь `/job-collector/`
**Reason**: Приложение публикуется на отдельном поддомене с корневым base path; общий префикс больше не используется.

**Migration**: Публичные адреса описаны требованием «Публичный базовый путь на поддомене». Пути с префиксом `/job-collector/` не поддерживаются.

## Why

Проект сейчас называется Job Hunter, хотя в репозитории будут только Collector API и Collector Admin для него; имя `job-hunter` закреплено за отдельным репозиторием. После переименования продукт, репозиторий и его инфраструктура будут называться `job-collector`, чтобы название отражало фактическую область проекта и не путало два репозитория.

## What Changes

- Переименовать проект в Job Collector: корневой пакет `job-collector`, приложения в `apps/api` (пакет `api`) и `apps/admin` (пакет `admin`), обновить все ссылки на старые имена в скриптах, фильтрах pnpm, Dockerfile и lockfile.
- **BREAKING**: переименовать идентификаторы окружения и compose-проектов: PostgreSQL-пользователь и БД `job_collector` / `job_collector_prod`, compose-проекты `job-collector-dev` / `job-collector-prod`. Существующий локальный volume со старой БД не подхватится и должен быть пересоздан; production ещё не развёрнут.
- Оставить сервис `job-collector` и публичный базовый путь `/job-collector/` без изменений; внутренние маршруты API остаются `/api/v1/...`.
- Заменить название Job Hunter на Job Collector в интерфейсе Collector Admin, текущей документации и живых спецификациях; в текущих документах зафиксировать факт переименования.
- Зафиксировать границу репозитория: здесь только Collector API и Collector Admin, без приложений, маршрутов и префикса `/job-hunter`; репозиторий `job-hunter` находится вне scope.
- Не изменять API-контракты, схему БД и поведение приложений, кроме их названий и имён окружения.

## Capabilities

### New Capabilities

Нет.

### Modified Capabilities

- `collector-hosting`: добавить требование о границе репозитория и названии проекта: репозиторий содержит только Collector API и Collector Admin, не публикует приложения `job-hunter` и не использует их префикс.
- `vacancy-catalog`: заменить «Job Hunter» на «Job Collector» в требованиях и сценариях о времени записи вакансии.
- `vacancy-collection`: заменить «Job Hunter» на «Job Collector» в требовании о времени записи вакансии.
- `hh-connector-diagnostics`: заменить «Job Hunter» на «Job Collector» в сценарии о базе данных.

## Impact

Затрагиваются `package.json`, `package.json` обоих приложений, каталоги `apps/collector-api` и `apps/collector-admin`, `pnpm-lock.yaml`, `apps/collector-api/Dockerfile`, `Makefile`, `compose.dev.yaml`, `compose.prod.yaml`, `.env.dev.example`, `.env.prod.example`, `README.md`, `docs/roadmap.md`, заголовки и тесты Collector Admin, а также живые спецификации из раздела Capabilities. Локальный `.env.dev` и локальный volume PostgreSQL требуют пересоздания.

Вне scope: репозиторий `job-hunter`, настройка nginx, переименование локальной папки и GitHub-remote, исторические `docs/drafts` и `openspec/changes/archive` (включая `interactive-search-page`).

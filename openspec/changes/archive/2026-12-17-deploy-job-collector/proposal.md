## Why

Collector уже собирается в один образ и запускается в Docker Compose, но production-выпуск выполняется вручную на хосте, а приложение публикуется под общим путём `/job-collector/`. Нужен автоматический выпуск готовых образов в GHCR и развёртывание на VPS с проверкой и откатом, а также выделенный поддомен `job-collector.gorushkinlab.ru`, где интерфейс открывается с корня.

## What Changes

- Публикация Collector Admin и Collector API на `https://job-collector.gorushkinlab.ru/` с корневым base path; запросы API остаются на `/api/v1/...`.
- Новый публичный `GET /health` без ключа доступа для проверки выпуска.
- Push в `master` запускает проверки, публикацию двух образов с SHA коммита и деплой на VPS: runtime-образ с API и Admin и отдельный одноразовый образ для миграций. На VPS образы не собираются.
- Деплой применяет миграции до запуска нового API, проверяет `/health` и при ошибке возвращает предыдущий образ API. База и уже применённые миграции не откатываются.
- Миграции должны быть обратно совместимы с предыдущим релизом приложения.
- Production Compose подключает сервис `job-collector` к существующей сети `timeweeb` и внутренней сети БД; PostgreSQL не публикует порт на хосте.
- Обновляются документация, Makefile, примеры окружения и деплой-скрипт; маршрут поддомена добавляется в proxy отдельным change.
- **BREAKING**: публичные пути приложения меняются с `/job-collector/...` на `/...`; префикс `/job-collector/` больше не используется.

## Capabilities

### New Capabilities

- `collector-deployment`: автоматическая сборка и публикация образов, развёртывание на VPS через Docker Compose, публичная health-проверка, миграции и откат.

### Modified Capabilities

- `collector-hosting`: публичный base path переносится с `/job-collector/` на корень поддомена; dev-сервер и статика используют корень; внутренние маршруты Collector API остаются `/api/v1/...`.

## Impact

- `apps/admin/vite.config.ts`, тесты Collector Admin, README и примеры окружения.
- `apps/api`: публичный `/health` и доступ к нему без ключа доступа.
- `apps/api/Dockerfile`, `compose.prod.yaml`, `Makefile`, `.github/workflows/deploy.yml` и деплой-скрипт.
- Репозиторий proxy: серверный блок `job-collector.gorushkinlab.ru`.
- Настройки GitHub репозитория: переменные и секреты SSH, GHCR и runtime-окружения.

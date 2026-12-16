# Proposal: контейнер job-collector с Collector Admin и Collector API

## Why

Сейчас production-образ Collector API не содержит Collector Admin: фронтенд собирается и запускается отдельно на хосте, а API публикуется без интерфейса. Для развёртывания на VPS за общим nginx нужен один контейнер, который собирает и раздаёт Admin и при этом продолжает отвечать на API-запросы. Публичный путь `job-collector` уже выбран, поскольку в репозитории появятся клиентские приложения под префиксом `job-hunter`.

## What Changes

- Собирать Collector Admin и Collector API в одном multi-stage Docker-образе. Runtime-образ содержит собранный Admin, production-зависимости и собранный API и запускает один процесс NestJS, который отдаёт статику Admin, отвечает на API-запросы и не требует сборки Admin на хосте.
- Научить Collector API раздавать собранный Collector Admin: `index.html`, статические ресурсы и SPA-fallback для клиентских маршрутов `/searches`, `/vacancies` и `/search`. Неизвестные API-маршруты и запросы к отсутствующим файлам должны оставаться 404 в формате API, а документация вне production — сохранять свой маршрут.
- Перевести Collector Admin на базовый путь `/job-collector/`: ресурсы Vite, ссылки и редиректы роутера и запросы к API должны формироваться с этим префиксом. Префикс снимает обратный прокси; внутри приложения маршруты API остаются `/api/v1/...`.
- В dev-режиме Vite должен обслуживать приложение по тому же базовому пути и проксировать `/job-collector/api` в Collector API, чтобы локальные адреса совпадали с production.
- В `compose.prod.yaml` заменить сервис `api` на сервис `job-collector`, использующий тот же образ с Admin и API. Сервисы `postgres` и `migrate` остаются без изменения контракта.
- Обновить README и команды запуска: как собирается образ, по какому адресу открывается Admin и как вызывается API.

В этот change не входят: правка `proxy/nginx.conf` (выполняется отдельно), GitHub Actions и деплой на VPS, публичный `/health`, изменение контрактов API, схемы БД и миграций, перенос dev-окружения в контейнеры, защита статики Admin ключом и изменения входа в интерфейс.

## Capabilities

### New Capabilities

- `collector-hosting`: сборка и запуск Collector Admin и Collector API как одного контейнера, раздача Admin из Collector API с SPA-fallback и публикация приложения под общим базовым путём `/job-collector/`.

### Modified Capabilities

Нет. Контракт API, ключ доступа и правило загрузки ресурсов Admin без ключа сохраняются; меняется способ доставки интерфейса и упаковки приложений.

## Impact

Затрагиваются `apps/collector-admin` (базовый путь Vite, `basepath` роутера, построение API-URL, dev-proxy и тесты), `apps/collector-api` (раздача статики и SPA-fallback, проверки маршрутов и статики), `apps/collector-api/Dockerfile` (сборка Admin и API в одном образе), `compose.prod.yaml`, `Makefile`, `README.md` и `.dockerignore` при необходимости. Контракты `/api/v1/*`, схема БД, миграции, `ApiKeyGuard` и production-настройки PostgreSQL не меняются. Вне репозитория остаётся настройка nginx, которая должна проксировать `/job-collector/` в контейнер `job-collector:3000` со снятием префикса.

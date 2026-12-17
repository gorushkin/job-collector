## 1. Имена пакетов и приложений

- [x] 1.1 Переместить каталоги `apps/collector-api` и `apps/collector-admin` в `apps/api` и `apps/admin` через `git mv`, сохранив историю Git.
- [x] 1.2 В корневом `package.json` задать `name: "job-collector"`, а в скриптах заменить фильтры `@job-hunter/collector-api` и `@job-hunter/collector-admin` на `api` и `admin`.
- [x] 1.3 В `apps/api/package.json` и `apps/admin/package.json` задать имена `api` и `admin`, сохранив `private: true`; убедиться, что workspace-зависимостей между приложениями нет.
- [x] 1.4 Обновить `Makefile`: заменить фильтр `@job-hunter/collector-api` в задаче миграций на `api`.
- [x] 1.5 Обновить `apps/api/Dockerfile`: пути `apps/api` и `apps/admin`, фильтры `api` и `admin`, `ADMIN_DIST_PATH`, копирование `dist` и `CMD`; в цели `migrate` использовать пакет `api`.
- [x] 1.6 Пересоздать `pnpm-lock.yaml` установкой зависимостей и убедиться, что имена `@job-hunter/*` из него ушли.

## 2. Инфраструктура и база данных

- [x] 2.1 В `compose.dev.yaml` и `compose.prod.yaml` задать имена проектов `job-collector-dev` и `job-collector-prod`; в production-файле исправить пути к Dockerfile на `apps/api/Dockerfile`, не меняя сервис `job-collector`, `postgres`, `migrate`, сети и переменные окружения.
- [x] 2.2 В `.env.dev.example` и `.env.prod.example` переименовать `POSTGRES_USER`, `POSTGRES_DB` и части `DATABASE_URL` в `job_collector` и `job_collector_prod`, сохранив пометки-заглушки для паролей.
- [x] 2.3 Обновить локальный `.env.dev` под новые идентификаторы, удалить volume старого compose-проекта `job-hunter-dev_postgres_data` и пересоздать dev-базу; эти локальные файлы и данные не коммитить.

## 3. Интерфейс и тесты

- [x] 3.1 Заменить название в `apps/admin/index.html` на «Job Collector — Collector Admin», в шапке `apps/admin/src/App.tsx` и на экране входа `apps/admin/src/auth/ApiKeyGate.tsx` — на «Job Collector».
- [x] 3.2 Обновить тесты Collector Admin: в `apps/admin/src/vacancies/VacanciesPage.spec.tsx` заменить упоминания Job Hunter на Job Collector; добавить или скорректировать проверки отображения «Job Collector» в шапке и на экране входа.
- [x] 3.3 Убедиться, что тесты маршрутизации и запросов к API по-прежнему проверяют базовый путь `/job-collector/` и внутренние пути `/api/v1/...` без префикса `/job-hunter`.

## 4. Документация и спецификации

- [x] 4.1 Обновить `README.md`: название проекта, структуру и пути `apps/api`/`apps/admin`, имена пакетов, команды и фильтры pnpm, идентификаторы БД и все смысловые упоминания Job Hunter; добавить заметку о переименовании и о том, что `job-hunter` находится в отдельном репозитории и не входит в этот проект.
- [x] 4.2 Обновить `docs/roadmap.md`: заголовок и упоминания приложений в этапе инициализации, добавить заметку о переименовании и границе репозитория; `docs/drafts` не менять.
- [x] 4.3 Перед архивацией синхронизировать дельты change с `openspec/specs/`, чтобы живые `collector-hosting`, `vacancy-catalog`, `vacancy-collection` и `hh-connector-diagnostics` использовали Job Collector и новую границу репозитория.

## 5. Проверка

- [x] 5.1 Выполнить `pnpm --filter api test`, `pnpm --filter admin test` и `pnpm build`; убедиться, что приложения собираются под новыми именами.
- [x] 5.2 После пересоздания базы применить миграции и выполнить `pnpm --filter api test:db` и проверить ручной сценарий работы Collector Admin с API.
- [x] 5.3 Проверить production-образ: Dockerfile собирается из новых путей, сервис по-прежнему называется `job-collector`, `/job-collector/` отдаёт Admin, а `/api/v1/...` — API.
- [x] 5.4 Найти в живых файлах `job-hunter`, `@job-hunter`, `Job Hunter` и убедиться, что оставшиеся упоминания относятся только к заметке о переименовании, границе с отдельным репозиторием или историческим материалам (`docs/drafts`, архив и артефакты завершённых change).

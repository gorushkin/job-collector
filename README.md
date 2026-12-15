# Job Hunter

Job Hunter разрабатывается поэтапно. Collector API уже хранит конфигурации поисков; сбор вакансий и планировщик появятся позже. Общий [план развития](docs/roadmap.md) и [исходный черновик](docs/drafts/project-brief-2026-12-15.md) хранятся в `docs/`.

## Требования

- Node.js 22.12 или новее.
- pnpm 10.19.0 (версия указана в `package.json`).

## Структура

- `apps/collector-api` — NestJS API, пакет `@job-hunter/collector-api`.
- `apps/collector-admin` — React и Vite, пакет `@job-hunter/collector-admin`.
- `docs/` — описание проекта и план.
- `openspec/` — предложения изменений и спецификации по мере развития.

Зависимости устанавливаются из корня репозитория и фиксируются в одном `pnpm-lock.yaml`:

```bash
pnpm install --frozen-lockfile
```

## База данных

В корне есть два шаблона окружения: `.env.dev.example` для локального API с адресом БД `localhost` и `.env.prod.example` для контейнерного API с адресом БД `postgres`. Их копии `.env.dev` и `.env.prod` содержат реальные пароли, игнорируются Git и используются соответствующими Compose- и Make-командами.

Для Collector API нужен PostgreSQL. Dev-база запускается в Docker, а API — через pnpm на хосте. Скопируйте пример и замените `POSTGRES_PASSWORD` и пароль в `DATABASE_URL` на одинаковое локальное значение:

```bash
cp .env.dev.example .env.dev
docker compose --env-file .env.dev -f compose.dev.yaml up -d --wait postgres
```

Порт БД доступен только на `127.0.0.1` (по умолчанию `5432`). `POSTGRES_PORT` и порт в `DATABASE_URL` должны совпадать. Файл `.env.dev` игнорируется Git. Для остановки без удаления данных:

```bash
docker compose --env-file .env.dev -f compose.dev.yaml down
```

Для применения миграций и подключения API загрузите переменные в терминал. `DATABASE_URL` должен указывать на `localhost`. В dev команда Drizzle запускается через pnpm на хосте и подключается к PostgreSQL в контейнере:

```bash
set -a
. ./.env.dev
set +a
pnpm --filter @job-hunter/collector-api db:migrate
pnpm dev:api
```

Миграции хранятся в `apps/collector-api/drizzle/`. После изменения схемы новую миграцию создают командой `pnpm --filter @job-hunter/collector-api db:generate`; перед каждым запуском API сначала применяют ожидающие миграции командой выше. `drizzle-kit push` для production-схемы не используется. При специальных символах в пароле его часть в `DATABASE_URL` нужно URL-кодировать. Изменение `POSTGRES_PASSWORD` на уже инициализированном томе не меняет пароль в самой БД.

### Production в Docker Compose

Скопируйте пример и задайте собственный пароль в `POSTGRES_PASSWORD` и `DATABASE_URL`. Адрес БД в production-URL — `postgres`, имя сервиса внутри закрытой Docker-сети. Файл `.env.prod` игнорируется Git.

```bash
cp .env.prod.example .env.prod
docker compose --env-file .env.prod -f compose.prod.yaml build api migrate
docker compose --env-file .env.prod -f compose.prod.yaml up -d --wait postgres
docker compose --env-file .env.prod -f compose.prod.yaml run --rm migrate
docker compose --env-file .env.prod -f compose.prod.yaml up -d --wait --no-deps api
docker compose --env-file .env.prod -f compose.prod.yaml ps
```

Запускайте API только после успешного завершения команды миграции; она повторяемая и применяет лишь ожидающие версии. API доступен на `http://127.0.0.1:3000/api/v1/searches` (порт хоста задаётся `API_PORT`). Порт PostgreSQL на хосте не опубликован. Для остановки с сохранением данных:

```bash
docker compose --env-file .env.prod -f compose.prod.yaml down
```

Команды `down` здесь сохраняют именованные тома. Не используйте `down -v`, если нужны сохранённые поиски. Для обновления образа повторите сборку, поднимите БД, примените новые миграции и лишь затем пересоздайте API.

### Короткие команды Make

После создания `.env.dev` и `.env.prod` можно использовать [Makefile](Makefile). Он выполняет те же команды Compose и pnpm в нужном порядке:

```bash
make dev             # dev-база → миграция → API и frontend через pnpm
make dev-db-down     # остановить dev-базу, сохранив том
make prod-up         # остановить API → сборка → БД → миграция → API
make prod-status
make prod-down       # остановить prod-стек, сохранив том
```

Отдельные шаги доступны как `make dev-db-up`, `make dev-migrate`, `make dev-api`, `make prod-build`, `make prod-db-up` и `make prod-migrate`. `make help` выводит все цели. Команды проверяют наличие файла окружения и не запускаются с паролем-заглушкой из примера.

## Локальный запуск

Оба приложения одной командой:

```bash
pnpm dev
```

Для раздельного запуска используйте отдельные терминалы:

```bash
pnpm dev:api
pnpm dev:admin
```

Самый короткий путь для совместного запуска с dev-базой — `make dev`: команда поднимает PostgreSQL, применяет миграции и запускает API и admin. Для ручного запуска сначала выполните команды раздела «База данных», затем загрузите `.env.dev` в терминале с API и запустите `pnpm dev`. API по умолчанию слушает порт `3000`; изменить его можно переменной `PORT`. Frontend доступен по адресу, который напечатает Vite (обычно `http://localhost:5173`).

Admin обращается к API через относительный путь `/api`. Dev-сервер Vite читает `API_PROXY_TARGET` из корневого `.env.dev` и проксирует запросы к этому адресу; по умолчанию используется `http://localhost:3000`. Если API запущен на другом порту, укажите, например, `API_PROXY_TARGET='http://localhost:3100'` в `.env.dev` и перезапустите Vite. Отдельный файл окружения в `apps/collector-admin` не требуется.

## Collector Admin

Откройте адрес Vite после `make dev` или раздельного запуска приложений. Раздел «Поиски» показывает сохранённые конфигурации и позволяет создать поиск, изменить его название, описание, интервал в секундах и фильтры HH Connector, включить или выключить существующий поиск и удалить его с подтверждением. Дополнительные фильтры раскрываются в форме; при редактировании в ней уже стоят сохранённые значения. Ошибку загрузки списка можно повторить кнопкой «Повторить», а при ошибке сохранения введённые значения остаются в форме.

Новый поиск всегда создаётся выключенным. Переключатель «Включён» сейчас лишь сохраняет признак для будущего планировщика: он не запускает сбор вакансий. Ручной запуск, история и каталог появятся в следующих изменениях. Административный интерфейс пока предназначен для локальной разработки и не публикуется без защиты доступа.

## API поисков

Все запросы относятся к `http://localhost:3000/api/v1/searches`:

В локальной разработке и тестовом окружении интерактивная документация доступна по [Swagger UI](http://localhost:3000/docs), а машинно-читаемая схема — по [OpenAPI JSON](http://localhost:3000/docs-json). При другом `PORT` замените `3000` на нужный порт. В production (`NODE_ENV=production`) оба адреса возвращают `404`.

| Метод | Путь | Результат |
| --- | --- | --- |
| `POST` | `/api/v1/searches` | Создать выключенный поиск, `201` |
| `GET` | `/api/v1/searches` | Список, `200` |
| `GET` | `/api/v1/searches/:id` | Поиск по ID, `200` или `404` |
| `PATCH` | `/api/v1/searches/:id` | Изменить переданные поля, `200` или `404` |
| `DELETE` | `/api/v1/searches/:id` | Удалить настройки, `204` или `404` |

Пример создания:

```bash
curl -X POST http://localhost:3000/api/v1/searches \
  -H 'Content-Type: application/json' \
  -d '{"name":"Frontend","intervalSeconds":900,"filters":{"text":"TypeScript","area":"26","work_format":["REMOTE","HYBRID"]}}'
```

Ответ содержит `id`, `name`, `description`, `enabled: false`, `intervalSeconds`, `filters`, `createdAt` и `updatedAt`. Для редактирования подставьте полученный `id`:

```bash
curl -X PATCH http://localhost:3000/api/v1/searches/ID \
  -H 'Content-Type: application/json' \
  -d '{"enabled":true,"intervalSeconds":1800}'
```

`PATCH` сохраняет неуказанные поля. Если передать `filters`, объект фильтров заменяется целиком. В нём обязателен непустой `text`; допустимы `excluded_text`, `area`, `professional_role`, массивы `search_field` (`name`, `company_name`, `description`), `experience` (`noExperience`, `between1And3`, `between3And6`, `moreThan6`), `work_format` (`ON_SITE`, `REMOTE`, `HYBRID`, `FIELD_WORK`), а также `search_period` (`0`, `1`, `3`, `7`) и `order_by` (`publication_time`). Параметры `page` и `all` не сохраняются. Неверные данные дают `400`.

При удалении поиска исчезают его настройки и интервал; уже собранные вакансии останутся в общем каталоге после появления сборщика. Сейчас API не запускает сбор по расписанию.

При добавлении маршрута или изменении тела запроса, ответа либо статуса обновляйте описание OpenAPI в контроллере и контрактные проверки. Схемы входа для `POST` и `PATCH` формируются из Zod-схем `search.validation.ts`; изменения этих правил проверяйте командой `pnpm --filter @job-hunter/collector-api test`. Сверку реальных HTTP-ответов с документацией выполняйте командой `pnpm --filter @job-hunter/collector-api test:db` после запуска dev-базы и задания `DATABASE_URL` (или после загрузки `.env.dev`).

## Сборка

```bash
pnpm build
```

Отдельные сборки:

```bash
pnpm build:api
pnpm build:admin
```

Интеграция с HH Connector и функции сбора вакансий появятся в следующих изменениях.

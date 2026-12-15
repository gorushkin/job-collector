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

Для Collector API нужен PostgreSQL. Создайте пустую базу и задайте `DATABASE_URL` по образцу [`.env.example`](apps/collector-api/.env.example). Например, для локальной базы с пользователем и базой `job_hunter`:

```bash
export DATABASE_URL=postgres://job_hunter:job_hunter@localhost:5432/job_hunter
pnpm --filter @job-hunter/collector-api db:migrate
```

Миграции хранятся в `apps/collector-api/drizzle/`. После изменения схемы новую миграцию создают командой `pnpm --filter @job-hunter/collector-api db:generate`; перед запуском API её применяют командой выше. `DATABASE_URL` должен быть доступен процессу API и команде миграции.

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

API по умолчанию слушает порт `3000`; изменить его можно переменной `PORT`. Перед запуском API задайте `DATABASE_URL` и примените миграции. Frontend по умолчанию доступен по адресу, который напечатает Vite (обычно `http://localhost:5173`). Стартовая страница пока статическая.

## API поисков

Все запросы относятся к `http://localhost:3000/api/v1/searches`:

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

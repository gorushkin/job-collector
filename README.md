# Job Hunter

Job Hunter разрабатывается поэтапно. Сейчас репозиторий содержит только каркасы двух приложений Vacancy Collector. Общий [план развития](docs/roadmap.md) и [исходный черновик](docs/drafts/project-brief-2026-12-15.md) хранятся в `docs/`.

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

API по умолчанию слушает порт `3000`; изменить его можно переменной `PORT`. При запросе `/` сейчас ожидается `404`: прикладных маршрутов пока нет. Frontend по умолчанию доступен по адресу, который напечатает Vite (обычно `http://localhost:5173`). Стартовая страница пока статическая.

## Сборка

```bash
pnpm build
```

Отдельные сборки:

```bash
pnpm build:api
pnpm build:admin
```

PostgreSQL, интеграция с HH Connector и функции сбора вакансий появятся в следующих изменениях.

## 1. Collector Admin: колонки таблицы вакансий

- [x] 1.1 В `apps/collector-admin/src/vacancies/VacanciesPage.tsx` заменить колонки «Впервые найдена» и «Последний раз найдена» колонками «Создана в Job Hunter» (`createdAt`) и «Изменена у hh» (`lastChangedAt`); `firstSeenAt` и `lastSeenAt` в таблице больше не выводить.
- [x] 1.2 Обновить `apps/collector-admin/src/vacancies/VacanciesPage.spec.tsx`: проверять новые заголовки и отформатированные значения, отсутствие старых колонок, а также что остальные колонки и состояния страницы не изменились. Сделать тестовые даты `createdAt`, `lastChangedAt`, `firstSeenAt` и `lastSeenAt` различимыми.
- [x] 1.3 Обновить README: перечислить новые колонки таблицы каталога и убрать утверждение о выводе времени первого и последнего обнаружения; описание полей API оставить прежним.

## 2. Проверка

- [x] 2.1 Запустить тесты и сборки: `pnpm --filter @job-hunter/collector-admin test`, `pnpm --filter @job-hunter/collector-api test`, `pnpm build`.
- [x] 2.2 Проверить на dev-стенде: `/vacancies` показывает колонки «Создана в Job Hunter» и «Изменена у hh» с данными вакансий, колонок «Впервые найдена» и «Последний раз найдена» нет, остальные колонки и пагинация работают.

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '../api/http';
import { listVacancies, VACANCIES_PAGE_SIZE, type VacancySort } from './api';
import {
  readVacancySort,
  VACANCY_SORT_OPTIONS,
  writeVacancySort,
} from './sort';
import { VacancyTable } from './VacancyTable';

export const VACANCIES_POLL_INTERVAL_MS = 60_000;

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return 'Проверьте параметры страницы.';
    }
    return `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }
  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
}

function formatRefreshTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

type PageItem = { type: 'page'; page: number } | { type: 'gap'; key: string };

function paginationItems(current: number, totalPages: number): PageItem[] {
  const wanted = new Set([1, totalPages, current - 1, current, current + 1]);
  const pages = [...wanted]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);
  const items: PageItem[] = [];
  let previous = 0;
  for (const value of pages) {
    if (value - previous > 1) {
      items.push({ type: 'gap', key: `gap-${previous}` });
    }
    items.push({ type: 'page', page: value });
    previous = value;
  }
  return items;
}

export function VacanciesPage() {
  const { page: urlPage } = useSearch({ from: '/vacancies' });
  const navigate = useNavigate({ from: '/vacancies' });
  const [sort, setSort] = useState<VacancySort>(() => readVacancySort());
  // Сброс страницы и смена сортировки должны попасть в один рендер,
  // иначе уйдёт лишний запрос текущей страницы с новой сортировкой.
  const [pageReset, setPageReset] = useState<number | null>(null);
  const page = pageReset ?? urlPage;
  const isFirstPage = page === 1;

  useEffect(() => {
    if (pageReset !== null && urlPage === pageReset) {
      setPageReset(null);
    }
  }, [pageReset, urlPage]);

  const catalogQuery = useQuery({
    queryKey: ['vacancies', page, sort],
    queryFn: () => listVacancies({ page, limit: VACANCIES_PAGE_SIZE, sort }),
    refetchInterval: isFirstPage ? VACANCIES_POLL_INTERVAL_MS : false,
  });
  const lastUpdatedAt = catalogQuery.dataUpdatedAt;
  const hasLastUpdate = lastUpdatedAt > 0;
  const statusLabel = catalogQuery.isError
    ? hasLastUpdate
      ? `Ошибка · обновлено ${formatRefreshTime(lastUpdatedAt)}`
      : 'Ошибка'
    : hasLastUpdate
      ? `Обновлено: ${formatRefreshTime(lastUpdatedAt)}`
      : 'Загрузка…';

  function goToPage(nextPage: number) {
    setPageReset(null);
    void navigate({ search: { page: nextPage } });
  }

  function changeSort(nextSort: VacancySort) {
    if (nextSort === sort) {
      return;
    }
    writeVacancySort(nextSort);
    if (page !== 1) {
      setPageReset(1);
      void navigate({ search: { page: 1 } });
    }
    setSort(nextSort);
  }

  let content;
  if (catalogQuery.isPending) {
    content = (
      <div
        role="status"
        className="rounded-xl border bg-background p-8 text-sm text-muted-foreground"
      >
        Загрузка вакансий…
      </div>
    );
  } else if (catalogQuery.data === undefined) {
    content = (
      <Alert variant="destructive" role="alert">
        <AlertTitle>Не удалось загрузить вакансии</AlertTitle>
        <AlertDescription className="mt-2 flex flex-wrap items-center gap-3">
          <span>{getErrorMessage(catalogQuery.error)}</span>
          <Button variant="outline" size="sm" onClick={() => void catalogQuery.refetch()}>
            Повторить
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else {
    const { items, total, limit } = catalogQuery.data;
    const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

    if (total === 0) {
      content = (
        <div className="rounded-xl border bg-background p-10 text-center">
          <h2 className="font-heading text-lg font-medium">Каталог вакансий пуст</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Запустите поиск, чтобы собрать вакансии.
          </p>
        </div>
      );
    } else if (items.length === 0) {
      content = (
        <div className="rounded-xl border bg-background p-10 text-center">
          <h2 className="font-heading text-lg font-medium">На этой странице вакансий нет</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            В каталоге {total} вакансий, но запрошенная страница пуста.
          </p>
          <Button className="mt-5" onClick={() => goToPage(1)}>
            На первую страницу
          </Button>
        </div>
      );
    } else {
      content = (
        <>
          <VacancyTable items={items} showSections sectionField={sort} />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">Всего вакансий: {total}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                Назад
              </Button>
              {paginationItems(page, totalPages).map((item) => (
                item.type === 'page' ? (
                  <Button
                    key={`page-${item.page}`}
                    size="sm"
                    variant={item.page === page ? 'default' : 'outline'}
                    aria-current={item.page === page ? 'page' : undefined}
                    onClick={() => goToPage(item.page)}
                  >
                    {item.page}
                  </Button>
                ) : (
                  <span key={item.key} className="px-1 text-muted-foreground" aria-hidden="true">
                    …
                  </span>
                )
              ))}
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                Вперёд
              </Button>
              <span className="ml-2 text-sm text-muted-foreground">
                Страница {page} из {totalPages}
              </span>
            </div>
          </div>
        </>
      );
    }
  }

  return (
    <>
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Вакансии</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Общий каталог собранных вакансий. Порядок зависит от выбранной сортировки.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {VACANCY_SORT_OPTIONS.filter((option) => option.value !== sort).map((option) => (
          <Button
            key={option.value}
            variant="outline"
            size="sm"
            onClick={() => changeSort(option.value)}
          >
            {option.label}
          </Button>
        ))}
        {isFirstPage ? (
          <Button
            variant="outline"
            size="sm"
            disabled={catalogQuery.isFetching}
            onClick={() => void catalogQuery.refetch()}
          >
            {statusLabel}
          </Button>
        ) : null}
      </div>
      {content}
    </>
  );
}

import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDateTime } from '@/lib/date';
import { ApiError } from '../api/http';
import { searchVacancies } from './api';
import { filtersFromSearch } from './pageSearch';

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return 'Проверьте параметры поиска.';
    }
    if (error.status === 502) {
      return 'Не удалось получить результаты из HH Connector. Попробуйте ещё раз.';
    }
    return `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }
  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
}

export function SearchPage() {
  const search = useSearch({ from: '/search' });
  const navigate = useNavigate({ from: '/search' });
  const filters = filtersFromSearch(search);
  const hasText = search.text.trim().length > 0;
  const resultsQuery = useQuery({
    queryKey: ['search', filters, search.page],
    queryFn: () => searchVacancies({ filters, page: search.page }),
    enabled: hasText,
    gcTime: 0,
  });

  function goToPage(nextPage: number) {
    void navigate({ search: { ...search, page: nextPage } });
  }

  let content;
  if (!hasText) {
    content = (
      <div className="rounded-xl border bg-background p-10 text-center">
        <h2 className="font-heading text-lg font-medium">Параметры поиска не заданы</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Откройте поиск из списка или добавьте параметры в адресную строку.
        </p>
      </div>
    );
  } else if (resultsQuery.isPending) {
    content = (
      <div
        role="status"
        className="rounded-xl border bg-background p-8 text-sm text-muted-foreground"
      >
        Загрузка результатов…
      </div>
    );
  } else if (resultsQuery.isError) {
    content = (
      <Alert variant="destructive" role="alert">
        <AlertTitle>Не удалось получить результаты поиска</AlertTitle>
        <AlertDescription className="mt-2 flex flex-wrap items-center gap-3">
          <span>{getErrorMessage(resultsQuery.error)}</span>
          <Button variant="outline" size="sm" onClick={() => void resultsQuery.refetch()}>
            Повторить
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else {
    const { items } = resultsQuery.data;
    const { hasNextPage } = resultsQuery.data;

    if (items.length === 0) {
      content = search.page > 1 ? (
        <div className="rounded-xl border bg-background p-10 text-center">
          <h2 className="font-heading text-lg font-medium">На этой странице вакансий нет</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Запрошенная страница выходит за пределы выдачи этого поиска.
          </p>
          <Button className="mt-5" onClick={() => goToPage(1)}>
            На первую
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border bg-background p-10 text-center">
          <h2 className="font-heading text-lg font-medium">По этому запросу ничего не найдено</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Измените параметры в адресной строке или откройте другой поиск.
          </p>
        </div>
      );
    } else {
      content = (
        <>
          <div className="overflow-x-auto rounded-xl border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Название</TableHead>
                  <TableHead>Работодатель</TableHead>
                  <TableHead>Зарплата</TableHead>
                  <TableHead>Локация</TableHead>
                  <TableHead>Отклики</TableHead>
                  <TableHead>Всего откликов</TableHead>
                  <TableHead>Опубликовано</TableHead>
                  <TableHead>Создано</TableHead>
                  <TableHead>Изменено</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((vacancy) => (
                  <TableRow key={vacancy.id}>
                    <TableCell className="font-medium">
                      <a
                        href={vacancy.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline-offset-4 hover:underline"
                      >
                        {vacancy.title ?? 'Без названия'}
                      </a>
                    </TableCell>
                    <TableCell>{vacancy.employerName ?? '—'}</TableCell>
                    <TableCell>{vacancy.salaryText ?? '—'}</TableCell>
                    <TableCell>{vacancy.location ?? '—'}</TableCell>
                    <TableCell>{vacancy.responsesCount ?? '—'}</TableCell>
                    <TableCell>{vacancy.totalResponsesCount ?? '—'}</TableCell>
                    <TableCell>{formatDateTime(vacancy.publishedAt) ?? '—'}</TableCell>
                    <TableCell>{formatDateTime(vacancy.sourceCreatedAt) ?? '—'}</TableCell>
                    <TableCell>{formatDateTime(vacancy.lastChangedAt) ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">Страница {search.page}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={search.page <= 1}
                onClick={() => goToPage(search.page - 1)}
              >
                Назад
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={hasNextPage !== true}
                onClick={() => goToPage(search.page + 1)}
              >
                Вперёд
              </Button>
            </div>
          </div>
        </>
      );
    }
  }

  const unknownPagination = resultsQuery.data?.hasNextPage === null;

  return (
    <>
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Поиск вакансий</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Результаты поиска по параметрам из адресной строки.
        </p>
      </div>
      {unknownPagination ? (
        <Alert role="status">
          <AlertDescription>
            Продолжение выдачи неизвестно: показаны результаты только этой страницы.
          </AlertDescription>
        </Alert>
      ) : null}
      {content}
    </>
  );
}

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
import { ApiError } from '../api/http';
import { formatDateTime } from '@/lib/date';
import { listVacancies, VACANCIES_PAGE_SIZE } from './api';
import { formatVacancyStatus } from './status';

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return 'Проверьте параметры страницы.';
    }
    return `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }
  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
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
  const { page } = useSearch({ from: '/vacancies' });
  const navigate = useNavigate({ from: '/vacancies' });
  const catalogQuery = useQuery({
    queryKey: ['vacancies', page],
    queryFn: () => listVacancies({ page, limit: VACANCIES_PAGE_SIZE }),
  });

  function goToPage(nextPage: number) {
    void navigate({ search: { page: nextPage } });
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
  } else if (catalogQuery.isError) {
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
                  <TableHead>Статус</TableHead>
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
                    <TableCell>{formatVacancyStatus(vacancy.status)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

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
          Общий каталог собранных вакансий. Новые сверху.
        </p>
      </div>
      {content}
    </>
  );
}

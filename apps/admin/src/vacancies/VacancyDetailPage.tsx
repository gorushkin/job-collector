import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ApiError } from '../api/http';
import { getVacancy, type Vacancy } from './api';
import { formatVacancyDateTime } from './date';
import { getVacancyWorkFormat } from './workFormats';

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }
  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 400 || error.status === 404);
}

function DetailItem({ label, value }: { label: string; value: string | number | null }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words">{value === null ? '—' : value}</dd>
    </div>
  );
}

function VacancyCard({ vacancy }: { vacancy: Vacancy }) {
  return (
    <article className="rounded-xl border bg-background p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="min-w-0 break-words font-heading text-2xl font-semibold tracking-tight">
          {vacancy.title ?? 'Без названия'}
        </h1>
        <a
          href={vacancy.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          Открыть на hh.ru
        </a>
      </div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <DetailItem label="Работодатель" value={vacancy.employerName} />
        <DetailItem label="Зарплата" value={vacancy.salaryText} />
        <DetailItem label="Локация" value={vacancy.location} />
        <DetailItem label="Формат" value={getVacancyWorkFormat(vacancy.workFormats)} />
        <DetailItem label="Опубликована" value={formatVacancyDateTime(vacancy.publishedAt)} />
        <DetailItem label="Создана у hh" value={formatVacancyDateTime(vacancy.sourceCreatedAt)} />
        <DetailItem label="Изменена у hh" value={formatVacancyDateTime(vacancy.lastChangedAt)} />
        <DetailItem label="Отклики" value={vacancy.responsesCount} />
        <DetailItem label="Всего откликов" value={vacancy.totalResponsesCount} />
      </dl>
    </article>
  );
}

export function VacancyDetailPage() {
  const { vacancyId } = useParams({ from: '/vacancies/$vacancyId' });
  const vacancyQuery = useQuery({
    queryKey: ['vacancy', vacancyId],
    queryFn: () => getVacancy(vacancyId),
  });

  let content;
  if (vacancyQuery.isPending) {
    content = (
      <div
        role="status"
        className="rounded-xl border bg-background p-8 text-sm text-muted-foreground"
      >
        Загрузка вакансии…
      </div>
    );
  } else if (vacancyQuery.isError) {
    if (isNotFound(vacancyQuery.error)) {
      content = (
        <div className="rounded-xl border bg-background p-10 text-center">
          <h2 className="font-heading text-lg font-medium">Вакансия не найдена</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Возможно, ссылка устарела или вакансия удалена из каталога.
          </p>
        </div>
      );
    } else {
      content = (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Не удалось загрузить вакансию</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center gap-3">
            <span>{getErrorMessage(vacancyQuery.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void vacancyQuery.refetch()}>
              Повторить
            </Button>
          </AlertDescription>
        </Alert>
      );
    }
  } else if (vacancyQuery.data !== undefined) {
    content = <VacancyCard vacancy={vacancyQuery.data} />;
  }

  return (
    <>
      <div>
        <Link
          to="/vacancies"
          search={{ page: 1 }}
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'sm' }),
            'px-0 text-muted-foreground hover:text-foreground',
          )}
        >
          <span aria-hidden="true">←</span> К каталогу
        </Link>
      </div>
      {content}
    </>
  );
}

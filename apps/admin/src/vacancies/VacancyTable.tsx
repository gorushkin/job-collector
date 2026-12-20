import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Vacancy } from './api';
import { formatVacancyDate, formatVacancyElapsed } from './date';
import { formatVacancyStatus, getVacancyRowTone } from './status';

interface VacancyTableProps {
  items: Vacancy[];
  now?: Date;
}

const hiddenOnMobile = 'hidden lg:table-cell';
const titleMobileLayout = 'max-lg:order-first max-lg:basis-full max-lg:min-w-0';
const compactMobileLayout = 'max-lg:flex-1 max-lg:basis-0 max-lg:min-w-0';

export function VacancyTable({ items, now }: VacancyTableProps) {
  const currentTime = now ?? new Date();

  return (
    <div className="overflow-x-auto rounded-xl border bg-background">
      <Table role="table" className="max-lg:block">
        <TableHeader role="rowgroup" className="max-lg:block">
          <TableRow role="row" className="max-lg:flex max-lg:flex-wrap">
            <TableHead
              role="columnheader"
              className={`${compactMobileLayout} max-lg:whitespace-normal max-lg:px-1.5 max-lg:text-xs`}
            >
              Опубликовано
            </TableHead>
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Статус
            </TableHead>
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Прошло
            </TableHead>
            <TableHead
              role="columnheader"
              className={`${titleMobileLayout} max-lg:whitespace-normal max-lg:px-1.5`}
            >
              Название
            </TableHead>
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Работодатель
            </TableHead>
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Локация
            </TableHead>
            <TableHead
              role="columnheader"
              className={`${compactMobileLayout} max-lg:whitespace-normal max-lg:px-1.5 max-lg:text-xs`}
            >
              Отклики
            </TableHead>
            <TableHead
              role="columnheader"
              className={`${compactMobileLayout} max-lg:whitespace-normal max-lg:px-1.5 max-lg:text-xs`}
            >
              Всего откликов
            </TableHead>
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Создано
            </TableHead>
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Изменено
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody role="rowgroup" className="max-lg:block">
          {items.map((vacancy) => {
            const tone = getVacancyRowTone(vacancy.status);
            return (
              <TableRow
                key={vacancy.id}
                role="row"
                className="max-lg:flex max-lg:flex-wrap"
                data-vacancy-tone={tone ?? undefined}
              >
                <TableCell
                  role="cell"
                  className={`${compactMobileLayout} max-lg:px-1.5 max-lg:text-xs`}
                >
                  {formatVacancyDate(vacancy.publishedAt, currentTime) ?? '—'}
                </TableCell>
                <TableCell role="cell" className={hiddenOnMobile}>
                  {formatVacancyStatus(vacancy.status)}
                </TableCell>
                <TableCell role="cell" className={hiddenOnMobile}>
                  {formatVacancyElapsed(vacancy.status, vacancy, currentTime) ?? '—'}
                </TableCell>
                <TableCell
                  role="cell"
                  className={`${titleMobileLayout} font-medium max-lg:whitespace-normal max-lg:break-words max-lg:px-1.5`}
                >
                  <a
                    href={vacancy.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline-offset-4 hover:underline"
                  >
                    {vacancy.title ?? 'Без названия'}
                  </a>
                </TableCell>
                <TableCell role="cell" className={hiddenOnMobile}>
                  {vacancy.employerName ?? '—'}
                </TableCell>
                <TableCell role="cell" className={hiddenOnMobile}>
                  {vacancy.location ?? '—'}
                </TableCell>
                <TableCell
                  role="cell"
                  className={`${compactMobileLayout} max-lg:px-1.5 max-lg:text-xs`}
                >
                  {vacancy.responsesCount ?? '—'}
                </TableCell>
                <TableCell
                  role="cell"
                  className={`${compactMobileLayout} max-lg:px-1.5 max-lg:text-xs`}
                >
                  {vacancy.totalResponsesCount ?? '—'}
                </TableCell>
                <TableCell role="cell" className={hiddenOnMobile}>
                  {formatVacancyDate(vacancy.sourceCreatedAt, currentTime) ?? '—'}
                </TableCell>
                <TableCell role="cell" className={hiddenOnMobile}>
                  {formatVacancyDate(vacancy.lastChangedAt, currentTime) ?? '—'}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

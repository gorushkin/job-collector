import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Link } from '@tanstack/react-router';
import type { Vacancy, VacancySort } from './api';
import { formatVacancyDate, formatVacancyElapsed } from './date';
import {
  getVacancySection,
  VACANCY_SECTION_LABELS,
  type VacancySection,
} from './sections';
import { getVacancyRowTone } from './status';
import { getVacancyWorkFormat } from './workFormats';

interface VacancyTableProps {
  items: Vacancy[];
  now?: Date;
  showSections?: boolean;
  sectionField?: VacancySort;
}

const hiddenOnMobile = 'hidden lg:table-cell';
const titleMobileLayout = 'max-lg:order-first max-lg:basis-full max-lg:min-w-0';
const compactMobileLayout = 'max-lg:flex-1 max-lg:basis-0 max-lg:min-w-0';
const COLUMN_COUNT = 11;

interface VacancySectionRun {
  section: VacancySection;
  items: Vacancy[];
}

function buildSectionRuns(
  items: Vacancy[],
  now: Date,
  sectionField: VacancySort,
): VacancySectionRun[] {
  const runs: VacancySectionRun[] = [];
  for (const vacancy of items) {
    const section = getVacancySection(vacancy[sectionField], now);
    const current = runs[runs.length - 1];
    if (current?.section === section) {
      current.items.push(vacancy);
    } else {
      runs.push({ section, items: [vacancy] });
    }
  }
  return runs;
}

export function VacancyTable({
  items,
  now,
  showSections = false,
  sectionField = 'publishedAt',
}: VacancyTableProps) {
  const currentTime = now ?? new Date();

  function renderRow(vacancy: Vacancy) {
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
          {vacancy.novelty ?? ''}
        </TableCell>
        <TableCell role="cell" className={hiddenOnMobile}>
          {formatVacancyElapsed(vacancy.status, vacancy, currentTime) ?? '—'}
        </TableCell>
        <TableCell
          role="cell"
          className={`${titleMobileLayout} font-medium max-lg:whitespace-normal max-lg:break-words max-lg:px-1.5`}
        >
          <div className="flex min-w-0 items-start gap-2">
            <Link
              to="/vacancies/$vacancyId"
              params={{ vacancyId: vacancy.id }}
              className="min-w-0 break-words underline-offset-4 hover:underline"
            >
              {vacancy.title ?? 'Без названия'}
            </Link>
            <a
              href={vacancy.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Открыть на hh.ru"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'xs' }),
                'shrink-0',
              )}
            >
              hh.ru
            </a>
          </div>
        </TableCell>
        <TableCell role="cell" className={hiddenOnMobile}>
          {vacancy.employerName ?? '—'}
        </TableCell>
        <TableCell role="cell" className={hiddenOnMobile}>
          {vacancy.location ?? '—'}
        </TableCell>
        <TableCell role="cell" className={hiddenOnMobile}>
          {getVacancyWorkFormat(vacancy.workFormats) ?? '—'}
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
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-background">
      <Table role="table" className="max-lg:block">
        <TableHeader role="rowgroup" className="max-lg:block">
          <TableRow role="row" className="max-lg:flex max-lg:flex-wrap">
            <TableHead
              role="columnheader"
              className={`${compactMobileLayout} max-lg:whitespace-normal max-lg:px-1.5 max-lg:text-xs`}
            >
              Дата
            </TableHead>
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Новизна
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
            <TableHead role="columnheader" className={hiddenOnMobile}>
              Формат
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
        {showSections ? (
          buildSectionRuns(items, currentTime, sectionField).map((run, index) => (
            <TableBody
              key={`${run.section}-${index}`}
              role="rowgroup"
              className="max-lg:block"
            >
              <TableRow
                role="row"
                className="max-lg:flex max-lg:flex-wrap hover:bg-transparent"
                data-vacancy-section={run.section}
              >
                <TableHead
                  role="rowheader"
                  scope="rowgroup"
                  colSpan={COLUMN_COUNT}
                  className="h-auto bg-muted/40 px-2 py-2 text-sm font-medium text-muted-foreground max-lg:basis-full max-lg:min-w-0 max-lg:whitespace-normal max-lg:px-1.5"
                >
                  {VACANCY_SECTION_LABELS[run.section]}
                </TableHead>
              </TableRow>
              {run.items.map(renderRow)}
            </TableBody>
          ))
        ) : (
          <TableBody role="rowgroup" className="max-lg:block">
            {items.map(renderRow)}
          </TableBody>
        )}
      </Table>
    </div>
  );
}

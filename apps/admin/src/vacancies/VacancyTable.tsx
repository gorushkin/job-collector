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

export function VacancyTable({ items, now }: VacancyTableProps) {
  const currentTime = now ?? new Date();

  return (
    <div className="overflow-x-auto rounded-xl border bg-background">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Опубликовано</TableHead>
            <TableHead>Статус</TableHead>
            <TableHead>Прошло</TableHead>
            <TableHead>Название</TableHead>
            <TableHead>Работодатель</TableHead>
            <TableHead>Локация</TableHead>
            <TableHead>Отклики</TableHead>
            <TableHead>Всего откликов</TableHead>
            <TableHead>Создано</TableHead>
            <TableHead>Изменено</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((vacancy) => {
            const tone = getVacancyRowTone(vacancy.status);
            return (
              <TableRow key={vacancy.id} data-vacancy-tone={tone ?? undefined}>
                <TableCell>{formatVacancyDate(vacancy.publishedAt, currentTime) ?? '—'}</TableCell>
                <TableCell>{formatVacancyStatus(vacancy.status)}</TableCell>
                <TableCell>{formatVacancyElapsed(vacancy.status, vacancy, currentTime) ?? '—'}</TableCell>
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
                <TableCell>{vacancy.location ?? '—'}</TableCell>
                <TableCell>{vacancy.responsesCount ?? '—'}</TableCell>
                <TableCell>{vacancy.totalResponsesCount ?? '—'}</TableCell>
                <TableCell>{formatVacancyDate(vacancy.sourceCreatedAt, currentTime) ?? '—'}</TableCell>
                <TableCell>{formatVacancyDate(vacancy.lastChangedAt, currentTime) ?? '—'}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

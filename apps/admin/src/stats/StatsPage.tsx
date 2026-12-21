import { useQuery } from '@tanstack/react-query';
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
import { getVacancyStats, type VacancyStatsWindowKey } from './api';

const WINDOW_LABELS: Record<VacancyStatsWindowKey, string> = {
  '1h': '1 ч',
  '6h': '6 ч',
  '24h': '24 ч',
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }
  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
}

export function StatsPage() {
  const statsQuery = useQuery({
    queryKey: ['vacancy-stats'],
    queryFn: getVacancyStats,
  });

  let content;
  if (statsQuery.isPending) {
    content = (
      <div
        role="status"
        className="rounded-xl border bg-background p-8 text-sm text-muted-foreground"
      >
        Загрузка статусов…
      </div>
    );
  } else if (statsQuery.isError) {
    content = (
      <Alert variant="destructive" role="alert">
        <AlertTitle>Не удалось загрузить статусы</AlertTitle>
        <AlertDescription className="mt-2 flex flex-wrap items-center gap-3">
          <span>{getErrorMessage(statsQuery.error)}</span>
          <Button variant="outline" size="sm" onClick={() => void statsQuery.refetch()}>
            Повторить
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else {
    content = (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Окно</TableHead>
            <TableHead>Добавлено</TableHead>
            <TableHead>Из них remote</TableHead>
            <TableHead>Из них не remote</TableHead>
            <TableHead>Обновлено</TableHead>
            <TableHead>Из них remote</TableHead>
            <TableHead>Из них не remote</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {statsQuery.data.windows.map((window) => (
            <TableRow key={window.window}>
              <TableCell>{WINDOW_LABELS[window.window]}</TableCell>
              <TableCell>{window.added.total}</TableCell>
              <TableCell>{window.added.remote}</TableCell>
              <TableCell>{window.added.nonRemote}</TableCell>
              <TableCell>{window.updated.total}</TableCell>
              <TableCell>{window.updated.remote}</TableCell>
              <TableCell>{window.updated.nonRemote}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <>
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Статусы</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Сколько вакансий добавилось и обновилось за последние 1, 6 и 24 часа.
        </p>
      </div>
      {content}
    </>
  );
}

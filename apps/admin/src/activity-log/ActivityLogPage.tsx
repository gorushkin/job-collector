import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../api/http';
import { formatDateTime } from '../lib/date';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getActivityLog,
  type ActivityLogEntry,
  type ActivityLogOperation,
  type RunTrigger,
  type SearchChangedField,
  type TerminalRunStatus,
} from './api';

export const ACTIVITY_LOG_QUERY_KEY = ['activity-log'] as const;
export const ACTIVITY_LOG_POLL_INTERVAL_MS = 2000;

const eventLabels: Record<ActivityLogEntry['type'], string> = {
  'search.created': 'Поиск создан',
  'search.updated': 'Поиск изменён',
  'search.status_changed': 'Статус поиска изменён',
  'search.deleted': 'Поиск удалён',
  'run.finished': 'Запуск завершён',
  'search.mutation_rejected': 'Изменение поиска отклонено',
  'run.start_rejected': 'Запуск отклонён',
};

const changedFieldLabels: Record<SearchChangedField, string> = {
  name: 'Название',
  description: 'Описание',
  intervalSeconds: 'Интервал',
  filters: 'Фильтры',
};

const triggerLabels: Record<RunTrigger, string> = {
  manual: 'Ручной',
  scheduled: 'Плановый',
};

const runStatusLabels: Record<TerminalRunStatus, string> = {
  success: 'Успешно',
  partial: 'Частично',
  failed: 'Ошибка',
};

const operationLabels: Record<ActivityLogOperation, string> = {
  create: 'Создание',
  update: 'Изменение',
  delete: 'Удаление',
  start_run: 'Запуск',
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }
  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
}

function enabledLabel(value: boolean): string {
  return value ? 'Включён' : 'Выключен';
}

function EntryDetails({ entry }: { entry: ActivityLogEntry }) {
  switch (entry.type) {
    case 'search.updated':
      return (
        <span>
          Изменены поля: {entry.changedFields.map((field) => changedFieldLabels[field]).join(', ')}
        </span>
      );
    case 'search.status_changed':
      return (
        <span>
          Статус: {enabledLabel(entry.enabledBefore)} → {enabledLabel(entry.enabledAfter)}
        </span>
      );
    case 'run.finished':
      return (
        <div className="space-y-1">
          <div>
            Триггер: {triggerLabels[entry.trigger]} · Статус: {runStatusLabels[entry.status]}
          </div>
          <div>
            Обработано: {entry.fetchedCount} · Добавлено: {entry.insertedCount} · Обновлено:{' '}
            {entry.updatedCount} · Без изменений: {entry.unchangedCount}
          </div>
          {entry.error ? (
            <div className="text-destructive">Ошибка: {entry.error}</div>
          ) : null}
        </div>
      );
    case 'search.mutation_rejected':
    case 'run.start_rejected':
      return (
        <span>
          Операция: {operationLabels[entry.operation]} · HTTP {entry.httpStatus} · Код ошибки:{' '}
          {entry.errorCode ?? '—'}
        </span>
      );
    default:
      return <span>—</span>;
  }
}

export function ActivityLogPage() {
  const logQuery = useQuery({
    queryKey: ACTIVITY_LOG_QUERY_KEY,
    queryFn: getActivityLog,
    refetchInterval: ACTIVITY_LOG_POLL_INTERVAL_MS,
  });
  const data = logQuery.data;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Журнал</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Последние события изменения поисков и запусков сбора. Журнал хранится в памяти API и
            очищается при его перезапуске.
          </p>
        </div>
        <Button variant="outline" onClick={() => void logQuery.refetch()}>
          Обновить
        </Button>
      </div>

      {data ? (
        <>
          <div className="text-sm text-muted-foreground">
            Режим: {data.mode === 'full' ? 'Полный' : 'Облегчённый'} · Лимит: {data.maxEntries} записей
          </div>
          {logQuery.isError ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription className="flex flex-wrap items-center gap-3">
                <span>Не удалось обновить журнал. Показаны последние полученные записи.</span>
                <Button variant="outline" size="sm" onClick={() => void logQuery.refetch()}>
                  Повторить
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}
          {data.entries.length === 0 ? (
            <div className="rounded-xl border bg-background p-10 text-center">
              <h2 className="font-heading text-lg font-medium">Журнал пуст</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                События появятся после изменения поиска или завершения запуска сбора.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-background">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Время</TableHead>
                    <TableHead>Событие</TableHead>
                    <TableHead>Поиск</TableHead>
                    <TableHead>Детали</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.entries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap">
                        {formatDateTime(entry.occurredAt) ?? '—'}
                      </TableCell>
                      <TableCell>{eventLabels[entry.type]}</TableCell>
                      <TableCell>{entry.searchName ?? entry.searchId ?? '—'}</TableCell>
                      <TableCell>
                        <EntryDetails entry={entry} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      ) : logQuery.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Не удалось загрузить журнал</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center gap-3">
            <span>{getErrorMessage(logQuery.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void logQuery.refetch()}>
              Повторить
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div
          role="status"
          className="rounded-xl border bg-background p-8 text-sm text-muted-foreground"
        >
          Загрузка журнала…
        </div>
      )}
    </>
  );
}

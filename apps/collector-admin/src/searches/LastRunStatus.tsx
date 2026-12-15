import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRun, type Run, type Search } from './api';

const RUN_POLL_INTERVAL_MS = 2000;

const statusLabels: Record<Run['status'], string> = {
  running: 'Выполняется',
  success: 'Успешно',
  partial: 'Частично',
  failed: 'Ошибка',
};

function formatDateTime(value: string | null): string | null {
  if (!value) {
    return null;
  }
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function LastRunStatus({ search }: { search: Search }) {
  const queryClient = useQueryClient();
  const lastRun = search.lastRun;
  const activeRunId = lastRun?.status === 'running' ? lastRun.id : null;
  const runQuery = useQuery({
    queryKey: ['runs', search.id, activeRunId],
    queryFn: () => {
      if (!activeRunId) {
        throw new Error('No active run');
      }
      return getRun(search.id, activeRunId);
    },
    enabled: activeRunId !== null,
    refetchInterval: (query) => (
      query.state.data?.status === 'running' ? RUN_POLL_INTERVAL_MS : false
    ),
  });

  useEffect(() => {
    if (runQuery.data && runQuery.data.status !== 'running') {
      void queryClient.invalidateQueries({ queryKey: ['searches'] });
    }
  }, [runQuery.data, queryClient]);

  const run = runQuery.data ?? lastRun;

  if (!run) {
    return <span className="text-sm text-muted-foreground">Запусков не было</span>;
  }

  const startedAt = formatDateTime(run.startedAt);
  const finishedAt = formatDateTime(run.finishedAt);

  return (
    <div className="space-y-1 text-sm">
      <div className="font-medium">{statusLabels[run.status]}</div>
      <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span>Начало: {startedAt}</span>
        {finishedAt ? <span>Завершение: {finishedAt}</span> : null}
      </div>
      <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span>Обработано: {run.fetchedCount}</span>
        <span>Добавлено: {run.insertedCount}</span>
        <span>Обновлено: {run.updatedCount}</span>
        <span>Без изменений: {run.unchangedCount}</span>
      </div>
      {run.error ? <div className="text-xs text-destructive">{run.error}</div> : null}
      {runQuery.isError ? (
        <div className="text-xs text-destructive">Не удалось обновить статус запуска.</div>
      ) : null}
    </div>
  );
}

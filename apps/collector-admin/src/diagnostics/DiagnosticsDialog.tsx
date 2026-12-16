import { useState, type ReactNode } from 'react';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getHhConnectorDiagnostics,
  type DiagnosticHistoryEntry,
  type DiagnosticSeverity,
  type DiagnosticSnapshot,
  type DiagnosticSummaryEntry,
} from './api';

const DIAGNOSTICS_QUERY_KEY = ['hh-connector-diagnostics'] as const;

const severityLabels: Record<DiagnosticSeverity, string> = {
  warning: 'Предупреждение',
  error: 'Ошибка',
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const code = error.details.errorCode;
    return code
      ? `Не удалось получить диагностику (${error.status}, ${code}).`
      : `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }
  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function UrlValue({ value }: { value: string }) {
  if (!isHttpUrl(value)) {
    return <span className="break-all">{value}</span>;
  }
  return (
    <a
      href={value}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all underline-offset-4 hover:underline"
    >
      {value}
    </a>
  );
}

function formatFilters(filters: Record<string, string | string[]>): string {
  const entries = Object.entries(filters);
  if (entries.length === 0) {
    return '—';
  }
  return entries
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`)
    .join('; ');
}

function SummaryTable({ entries }: { entries: DiagnosticSummaryEntry[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Важность</TableHead>
            <TableHead>Код</TableHead>
            <TableHead>Поле и путь</TableHead>
            <TableHead>Наблюдений</TableHead>
            <TableHead>Первое</TableHead>
            <TableHead>Последнее</TableHead>
            <TableHead>Пример</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry, index) => (
            <TableRow key={`${entry.code}-${entry.field}-${entry.sourcePath ?? ''}-${index}`}>
              <TableCell>{severityLabels[entry.severity]}</TableCell>
              <TableCell className="font-mono text-xs">{entry.code}</TableCell>
              <TableCell>
                <div>{entry.field}</div>
                <div className="text-xs text-muted-foreground">{entry.sourcePath ?? '—'}</div>
              </TableCell>
              <TableCell>{entry.occurrences}</TableCell>
              <TableCell>{formatDateTime(entry.firstSeenAt) ?? '—'}</TableCell>
              <TableCell>{formatDateTime(entry.lastSeenAt) ?? '—'}</TableCell>
              <TableCell>
                <UrlValue value={entry.lastExampleUrl} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function HistoryItem({ entry }: { entry: DiagnosticHistoryEntry }) {
  const { issue } = entry;
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-medium">{severityLabels[issue.severity]}</span>
        <span className="font-mono text-xs">{issue.code}</span>
        <span className="text-xs text-muted-foreground">
          {entry.occurrences} набл.
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          {formatDateTime(entry.observedAt) ?? '—'}
        </span>
      </div>
      <dl className="grid gap-x-2 gap-y-1 text-xs sm:grid-cols-[8rem_1fr]">
        <dt className="text-muted-foreground">Поле</dt>
        <dd>{issue.field}</dd>
        <dt className="text-muted-foreground">Путь разбора</dt>
        <dd className="break-all">{issue.sourcePath ?? '—'}</dd>
        <dt className="text-muted-foreground">Страница поиска</dt>
        <dd>{issue.page ?? '—'}</dd>
        <dt className="text-muted-foreground">URL страницы</dt>
        <dd><UrlValue value={issue.pageUrl} /></dd>
        <dt className="text-muted-foreground">URL запроса</dt>
        <dd><UrlValue value={entry.requestedUrl} /></dd>
        <dt className="text-muted-foreground">Вакансия</dt>
        <dd className="break-all">{issue.vacancyId ?? '—'}</dd>
        <dt className="text-muted-foreground">Карточка</dt>
        <dd>{issue.cardIndex ?? '—'}</dd>
        <dt className="text-muted-foreground">Поиск</dt>
        <dd>
          {entry.search
            ? `${entry.search.text} · стр. ${entry.search.page} · ${formatFilters(entry.search.filters)}`
            : '—'}
        </dd>
      </dl>
    </div>
  );
}

function DiagnosticsContent({ snapshot }: { snapshot: DiagnosticSnapshot }) {
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <h3 className="font-heading text-base font-medium">Сводка</h3>
        {snapshot.summary.length === 0
          ? <p className="text-sm text-muted-foreground">Сводка пуста.</p>
          : <SummaryTable entries={snapshot.summary} />}
      </section>
      <section className="space-y-2">
        <h3 className="font-heading text-base font-medium">История</h3>
        {snapshot.history.length === 0
          ? <p className="text-sm text-muted-foreground">История пуста.</p>
          : (
            <div className="space-y-2">
              {snapshot.history.map((entry, index) => (
                <HistoryItem
                  key={`${entry.observedAt}-${entry.issue.code}-${index}`}
                  entry={entry}
                />
              ))}
            </div>
          )}
      </section>
    </div>
  );
}

export function DiagnosticsDialog() {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const diagnosticsQuery = useQuery({
    queryKey: [...DIAGNOSTICS_QUERY_KEY, session],
    queryFn: getHhConnectorDiagnostics,
    enabled: open,
    retry: false,
  });

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setSession((value) => value + 1);
    }
    setOpen(nextOpen);
  }

  const { data, error, isError, isFetching, isPending, refetch } = diagnosticsQuery;
  let content: ReactNode = null;

  if (isPending || (isFetching && !data)) {
    content = (
      <div
        role="status"
        className="rounded-lg border p-6 text-sm text-muted-foreground"
      >
        Загрузка диагностики…
      </div>
    );
  } else if (isError) {
    content = (
      <Alert variant="destructive" role="alert">
        <AlertTitle>Не удалось получить диагностику</AlertTitle>
        <AlertDescription className="mt-2 flex flex-wrap items-center gap-3">
          <span>{getErrorMessage(error)}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? 'Повтор…' : 'Повторить'}
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (data) {
    const isEmpty = data.summary.length === 0 && data.history.length === 0;
    content = (
      <>
        <p className="text-sm text-muted-foreground">
          Наблюдение с {formatDateTime(data.startedAt) ?? '—'}
        </p>
        {isEmpty
          ? (
            <div className="rounded-lg border p-6 text-sm text-muted-foreground">
              Проблем не обнаружено.
            </div>
          )
          : <DiagnosticsContent snapshot={data} />}
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? 'Обновление…' : 'Обновить'}
          </Button>
        </div>
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        Диагностика
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Диагностика HH Connector</DialogTitle>
          <DialogDescription>
            Данные накоплены процессом HH Connector, общие для всех его клиентов
            и сбрасываются при перезапуске коннектора.
          </DialogDescription>
        </DialogHeader>
        {content}
      </DialogContent>
    </Dialog>
  );
}

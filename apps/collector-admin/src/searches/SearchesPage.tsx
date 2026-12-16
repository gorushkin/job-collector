import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ApiError } from '../api/http';
import { searchParamsFromFilters } from '../search/pageSearch';
import {
  createSearch,
  startRun,
  listSearches,
  removeSearch,
  updateSearch,
  type Search,
  type SearchInput,
} from './api';
import { LastRunStatus } from './LastRunStatus';
import { SearchForm } from './SearchForm';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const SEARCHES_QUERY_KEY = ['searches'] as const;

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404) {
      return 'Поиск не найден. Обновите список и попробуйте снова.';
    }
    if (error.status === 400) {
      const paths = error.details.issues
        ?.map((issue) => issue.path)
        .filter(Boolean)
        .join(', ');
      return paths ? `Проверьте поля: ${paths}.` : 'Проверьте настройки поиска.';
    }
    if (error.status === 409) {
      return 'Запуск этого поиска уже выполняется.';
    }
    return `Ошибка API (${error.status}). Попробуйте ещё раз.`;
  }

  return 'Не удалось связаться с API. Проверьте подключение и попробуйте ещё раз.';
}

function formatInterval(seconds: number): string {
  return seconds % 60 === 0 ? `${seconds / 60} мин` : `${seconds} с`;
}

export function SearchesPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const searchesQuery = useQuery({ queryKey: SEARCHES_QUERY_KEY, queryFn: listSearches });
  const [formTarget, setFormTarget] = useState<'new' | Search | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Search | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const invalidateSearches = () =>
    queryClient.invalidateQueries({ queryKey: SEARCHES_QUERY_KEY }, { throwOnError: true });

  const saveMutation = useMutation({
    mutationFn: ({ search, input }: { search?: Search; input: SearchInput }) =>
      search ? updateSearch(search.id, input) : createSearch(input),
    onSuccess: invalidateSearches,
  });

  const toggleMutation = useMutation({
    mutationFn: (search: Search) => updateSearch(search.id, { enabled: !search.enabled }),
    onSuccess: invalidateSearches,
  });

  const startRunMutation = useMutation({
    mutationFn: (search: Search) => startRun(search.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SEARCHES_QUERY_KEY }),
  });

  const deleteMutation = useMutation({
    mutationFn: (search: Search) => removeSearch(search.id),
    onSuccess: invalidateSearches,
  });

  function openCreate() {
    setFormError(null);
    setNotice(null);
    setFormTarget('new');
  }

  function openEdit(search: Search) {
    setFormError(null);
    setNotice(null);
    setFormTarget(search);
  }

  async function handleSave(input: SearchInput) {
    setFormError(null);
    try {
      await saveMutation.mutateAsync({
        search: formTarget === 'new' ? undefined : formTarget ?? undefined,
        input,
      });
      setFormTarget(null);
      setNotice('Поиск сохранён.');
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  }

  async function handleToggle(search: Search) {
    setActionError(null);
    setNotice(null);
    try {
      await toggleMutation.mutateAsync(search);
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  }

  async function handleStart(search: Search) {
    setActionError(null);
    setNotice(null);
    try {
      await startRunMutation.mutateAsync(search);
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync(deleteTarget);
      setDeleteTarget(null);
      setNotice('Поиск удалён.');
    } catch (error) {
      setDeleteError(getErrorMessage(error));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Поиски</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Настройте поисковые запросы и запускайте ручной сбор вакансий.
          </p>
        </div>
        <Button onClick={openCreate}>Новый поиск</Button>
      </div>

      {notice ? (
        <Alert role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      {searchesQuery.isPending ? (
        <div
          role="status"
          className="rounded-xl border bg-background p-8 text-sm text-muted-foreground"
        >
          Загрузка поисков…
        </div>
      ) : searchesQuery.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Не удалось загрузить поиски</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center gap-3">
            <span>{getErrorMessage(searchesQuery.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void searchesQuery.refetch()}>
              Повторить
            </Button>
          </AlertDescription>
        </Alert>
      ) : searchesQuery.data.length === 0 ? (
        <div className="rounded-xl border bg-background p-10 text-center">
          <h2 className="font-heading text-lg font-medium">Поисков пока нет</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Создайте первый поиск и задайте его фильтры.
          </p>
          <Button className="mt-5" onClick={openCreate}>
            Создать поиск
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Название</TableHead>
                <TableHead>Интервал</TableHead>
                <TableHead>Состояние</TableHead>
                <TableHead>Последний запуск</TableHead>
                <TableHead className="text-right">Действия</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {searchesQuery.data.map((search) => (
                <TableRow key={search.id}>
                  <TableCell className="font-medium">
                    <Link
                      to="/search"
                      search={searchParamsFromFilters(search.filters)}
                      className="underline-offset-4 hover:underline"
                    >
                      {search.name}
                    </Link>
                  </TableCell>
                  <TableCell>{formatInterval(search.intervalSeconds)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={search.enabled}
                        disabled={toggleMutation.isPending}
                        onCheckedChange={() => void handleToggle(search)}
                        aria-label={`${search.enabled ? 'Выключить' : 'Включить'} поиск ${
                          search.name
                        }`}
                      />
                      <span className="text-sm">{search.enabled ? 'Включён' : 'Выключен'}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <LastRunStatus search={search} />
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button
                      size="sm"
                      disabled={
                        search.lastRun?.status === 'running'
                        || (startRunMutation.isPending && startRunMutation.variables?.id === search.id)
                      }
                      onClick={() => void handleStart(search)}
                    >
                      Искать
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void navigate({
                        to: '/search',
                        search: searchParamsFromFilters(search.filters),
                      })}
                    >
                      Перейти
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEdit(search)}>
                      Изменить
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(search);
                      }}
                    >
                      Удалить
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Включение сохраняет настройку для будущего сбора по расписанию. Кнопка «Искать» запускает ручной сбор сейчас.
      </p>

      <Dialog
        open={formTarget !== null}
        onOpenChange={(open) => {
          if (!open && !saveMutation.isPending) {
            setFormTarget(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{formTarget === 'new' ? 'Новый поиск' : 'Изменить поиск'}</DialogTitle>
            <DialogDescription>
              Настройки сохраняются в Collector API. Новый поиск создаётся выключенным.
            </DialogDescription>
          </DialogHeader>
          {formTarget ? (
            <SearchForm
              key={formTarget === 'new' ? 'new' : formTarget.id}
              search={formTarget === 'new' ? undefined : formTarget}
              saving={saveMutation.isPending}
              serverError={formError}
              onSave={handleSave}
              onCancel={() => setFormTarget(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить поиск?</AlertDialogTitle>
            <AlertDialogDescription>
              Настройки поиска «{deleteTarget?.name}» будут удалены.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Отмена</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => void handleDelete()}
            >
              {deleteMutation.isPending ? 'Удаление…' : 'Удалить'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

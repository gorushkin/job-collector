import { useEffect } from 'react';
import { Link, Outlet } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ApiKeyGate } from './auth/ApiKeyGate';
import { clearApiKey, useStoredApiKey } from './auth/apiKey';
import { Button } from './components/ui/button';
import { DiagnosticsDialog } from './diagnostics/DiagnosticsDialog';

const navLinkClass = 'rounded-md px-3 py-1.5 text-sm transition-colors';

export function App() {
  const apiKey = useStoredApiKey();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (apiKey === null) {
      queryClient.clear();
    }
  }, [apiKey, queryClient]);

  if (apiKey === null) {
    return <ApiKeyGate />;
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-[1920px] items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-baseline gap-3">
            <span className="font-heading text-lg font-semibold">Job Collector</span>
            <span className="text-sm text-muted-foreground">Collector Admin</span>
          </div>
          <div className="flex items-center gap-2">
            <nav className="flex items-center gap-1" aria-label="Основная навигация">
              <Link
                to="/searches"
                inactiveProps={{ className: `${navLinkClass} text-muted-foreground hover:text-foreground` }}
                activeProps={{ className: `${navLinkClass} bg-muted font-medium text-foreground` }}
              >
                Поиски
              </Link>
              <Link
                to="/vacancies"
                search={{ page: 1 }}
                inactiveProps={{ className: `${navLinkClass} text-muted-foreground hover:text-foreground` }}
                activeProps={{ className: `${navLinkClass} bg-muted font-medium text-foreground` }}
              >
                Вакансии
              </Link>
              <Link
                to="/statuses"
                inactiveProps={{ className: `${navLinkClass} text-muted-foreground hover:text-foreground` }}
                activeProps={{ className: `${navLinkClass} bg-muted font-medium text-foreground` }}
              >
                Статусы
              </Link>
              <Link
                to="/logs"
                inactiveProps={{ className: `${navLinkClass} text-muted-foreground hover:text-foreground` }}
                activeProps={{ className: `${navLinkClass} bg-muted font-medium text-foreground` }}
              >
                Журнал
              </Link>
            </nav>
            <DiagnosticsDialog />
            <Button variant="ghost" size="sm" onClick={() => clearApiKey()}>
              Выйти
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

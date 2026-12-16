import { Link, Outlet } from '@tanstack/react-router';
import { DiagnosticsDialog } from './diagnostics/DiagnosticsDialog';

const navLinkClass = 'rounded-md px-3 py-1.5 text-sm transition-colors';

export function App() {
  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-[1920px] items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-baseline gap-3">
            <span className="font-heading text-lg font-semibold">Job Hunter</span>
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
            </nav>
            <DiagnosticsDialog />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

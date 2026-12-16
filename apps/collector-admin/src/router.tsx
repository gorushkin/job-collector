import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { App } from './App';
import { SearchesPage } from './searches/SearchesPage';
import { VacanciesPage } from './vacancies/VacanciesPage';
import { validateVacanciesSearch } from './vacancies/pageSearch';

const rootRoute = createRootRoute({ component: App });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/searches' });
  },
});

const searchesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/searches',
  component: SearchesPage,
});

const vacanciesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/vacancies',
  validateSearch: validateVacanciesSearch,
  component: VacanciesPage,
});

export const routeTree = rootRoute.addChildren([indexRoute, searchesRoute, vacanciesRoute]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

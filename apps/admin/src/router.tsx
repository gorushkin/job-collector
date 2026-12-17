import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { App } from './App';
import { normalizeBasePath } from './lib/basePath';
import { parseSearchParams, stringifySearchParams } from './lib/searchParams';
import { SearchPage } from './search/SearchPage';
import { validateSearchPage } from './search/pageSearch';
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

const searchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/search',
  validateSearch: validateSearchPage,
  component: SearchPage,
});

export const routeTree = rootRoute.addChildren([
  indexRoute,
  searchesRoute,
  vacanciesRoute,
  searchRoute,
]);

export const router = createRouter({
  routeTree,
  basepath: normalizeBasePath(import.meta.env.BASE_URL),
  parseSearch: parseSearchParams,
  stringifySearch: stringifySearchParams,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { parseSearchParams, stringifySearchParams } from '../lib/searchParams';
import { routeTree } from '../router';

export function renderApp(initialEntries: string[] = ['/searches'], basepath?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const history = createMemoryHistory({ initialEntries });
  const router = createRouter({
    routeTree,
    history,
    ...(basepath === undefined ? {} : { basepath }),
    parseSearch: parseSearchParams,
    stringifySearch: stringifySearchParams,
  });

  return {
    ...render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
    router,
    client,
  };
}

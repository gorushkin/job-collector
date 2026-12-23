import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import type { Vacancy, VacancyStatus } from './api';
import { VacancyTable } from './VacancyTable';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const now = new Date(2026, 11, 20, 12, 0);

function iso(
  year: number,
  monthIndex: number,
  day: number,
  hours = 0,
  minutes = 0,
): string {
  return new Date(year, monthIndex, day, hours, minutes).toISOString();
}

function ago(milliseconds: number): string {
  return new Date(now.getTime() - milliseconds).toISOString();
}

const baseVacancy: Vacancy = {
  id: '11111111-1111-4111-8111-111111111111',
  source: 'hh',
  externalId: 'external-1',
  title: 'Frontend developer',
  externalUrl: 'https://hh.ru/vacancy/1',
  employerName: 'Acme',
  salaryText: '100 000 ₽',
  location: 'Москва',
  workFormats: ['ON_SITE', 'REMOTE'],
  publishedAt: iso(2026, 11, 20, 10, 5),
  sourceCreatedAt: iso(2020, 0, 2, 15, 4),
  lastChangedAt: iso(2026, 11, 19, 9, 30),
  responsesCount: 14,
  totalResponsesCount: 302,
  firstSeenAt: iso(2026, 11, 19, 10, 0),
  lastSeenAt: iso(2026, 11, 20, 11, 0),
  createdAt: iso(2026, 11, 19, 10, 30),
  updatedAt: iso(2026, 11, 19, 10, 0),
  status: 'old',
  novelty: null,
};

function vacancy(overrides: Partial<Vacancy> = {}): Vacancy {
  return { ...baseVacancy, ...overrides };
}

function rowFor(title: string): HTMLTableRowElement {
  const link = screen.getByRole('link', { name: title });
  const row = link.closest('tr');
  if (!row) {
    throw new Error(`row not found for ${title}`);
  }
  return row;
}

async function renderTable(ui: ReactElement) {
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => ui,
  });
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/vacancies/$vacancyId',
    component: () => null,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, detailRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  return { ...render(<RouterProvider router={router} />), router };
}

function titleLinksIn(root: HTMLElement): Array<string | null> {
  return within(root).getAllByRole('link')
    .filter((link) => link.getAttribute('aria-label') !== 'Открыть на hh.ru')
    .map((link) => link.textContent);
}

describe('VacancyTable', () => {
  it('renders the shared columns and does not render salary', async () => {
    await renderTable(<VacancyTable items={[vacancy()]} now={now} />);

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Дата',
      'Новизна',
      'Прошло',
      'Название',
      'Работодатель',
      'Локация',
      'Формат',
      'Отклики',
      'Всего откликов',
      'Создано',
      'Изменено',
    ]);
    expect(screen.queryByRole('columnheader', { name: 'Статус' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Зарплата' })).not.toBeInTheDocument();
    expect(screen.queryByText('100 000 ₽')).not.toBeInTheDocument();
  });

  it('formats dates and elapsed time for every status', async () => {
    const items = [
      vacancy({
        title: 'New vacancy',
        status: 'c5min',
        publishedAt: iso(2026, 11, 20, 10, 5),
        sourceCreatedAt: ago(5 * MINUTE_MS),
        lastChangedAt: ago(MINUTE_MS),
      }),
      vacancy({
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Updated vacancy',
        status: 'u1h',
        publishedAt: iso(2020, 0, 2, 15, 4),
        sourceCreatedAt: iso(2020, 0, 1, 15, 4),
        lastChangedAt: ago(60 * MINUTE_MS),
      }),
      vacancy({
        id: '33333333-3333-4333-8333-333333333333',
        title: 'Old vacancy',
        status: 'old',
        sourceCreatedAt: ago(5 * DAY_MS),
        lastChangedAt: ago(2 * DAY_MS),
      }),
      vacancy({
        id: '44444444-4444-4444-8444-444444444444',
        title: 'Unknown vacancy',
        status: 'unknown',
        publishedAt: null,
        sourceCreatedAt: null,
        lastChangedAt: null,
      }),
    ];

    await renderTable(<VacancyTable items={items} now={now} />);

    const newRow = within(rowFor('New vacancy'));
    expect(newRow.getByText('10:05')).toBeInTheDocument();
    expect(newRow.getByText('11:59')).toBeInTheDocument();
    expect(newRow.getByText('5 мин')).toBeInTheDocument();

    const updatedRow = within(rowFor('Updated vacancy'));
    expect(updatedRow.getByText('02/01/20')).toBeInTheDocument();
    expect(updatedRow.getByText('01/01/20')).toBeInTheDocument();
    expect(updatedRow.getByText('11:00')).toBeInTheDocument();
    expect(updatedRow.getByText('1 ч')).toBeInTheDocument();

    const oldRow = within(rowFor('Old vacancy'));
    expect(oldRow.getByText('2 д')).toBeInTheDocument();

    const unknownRow = within(rowFor('Unknown vacancy'));
    expect(unknownRow.getAllByText('—')).toHaveLength(4);
  });

  it('uses status only for row tone and does not render a status column', async () => {
    const cases: Array<{ status: VacancyStatus; tone: string | null }> = [
      { status: 'c5min', tone: 'new-strong' },
      { status: 'c1h', tone: 'new-medium' },
      { status: 'c24h', tone: 'new-light' },
      { status: 'u5min', tone: 'updated-strong' },
      { status: 'u1h', tone: 'updated-medium' },
      { status: 'u24h', tone: 'updated-light' },
      { status: 'old', tone: null },
      { status: 'unknown', tone: null },
    ];
    const items = cases.map(({ status }, index) => vacancy({
      id: `00000000-0000-4000-8000-00000000000${index}`,
      externalId: `external-${index}`,
      title: `Vacancy ${index}`,
      status,
    }));

    await renderTable(<VacancyTable items={items} now={now} />);

    expect(screen.queryByRole('columnheader', { name: 'Статус' })).not.toBeInTheDocument();
    expect(screen.queryByText('Новая')).not.toBeInTheDocument();
    expect(screen.queryByText('Обновлённая')).not.toBeInTheDocument();

    for (const [index, { tone }] of cases.entries()) {
      const row = rowFor(`Vacancy ${index}`);
      if (tone === null) {
        expect(row).not.toHaveAttribute('data-vacancy-tone');
      } else {
        expect(row).toHaveAttribute('data-vacancy-tone', tone);
      }
    }
  });

  it('renders novelty from the API and leaves a null novelty empty', async () => {
    const items = [
      vacancy({ title: 'Novelty H', novelty: 'H' }),
      vacancy({
        id: '22222222-2222-4222-8222-222222222222',
        externalId: 'external-2',
        title: 'Novelty empty',
        novelty: null,
      }),
    ];

    await renderTable(<VacancyTable items={items} now={now} />);

    expect(within(rowFor('Novelty H')).getAllByRole('cell')[1]).toHaveTextContent('H');
    expect(within(rowFor('Novelty empty')).getAllByRole('cell')[1].textContent).toBe('');
  });

  it('selects the highest-priority format and ignores unknown codes', async () => {
    const items = [
      vacancy({ title: 'Remote wins', workFormats: ['HYBRID', 'ON_SITE', 'REMOTE'] }),
      vacancy({
        id: '22222222-2222-4222-8222-222222222222',
        externalId: 'external-2',
        title: 'Hybrid wins',
        workFormats: ['ON_SITE', 'HYBRID'],
      }),
      vacancy({
        id: '33333333-3333-4333-8333-333333333333',
        externalId: 'external-3',
        title: 'Unknown only',
        workFormats: ['NEW_FORMAT'],
      }),
      vacancy({
        id: '44444444-4444-4444-8444-444444444444',
        externalId: 'external-4',
        title: 'No formats',
        workFormats: null,
      }),
    ];

    await renderTable(<VacancyTable items={items} now={now} />);

    expect(within(rowFor('Remote wins')).getAllByRole('cell')[6]).toHaveTextContent('REMOTE');
    expect(within(rowFor('Hybrid wins')).getAllByRole('cell')[6]).toHaveTextContent('HYBRID');
    expect(within(rowFor('Unknown only')).getAllByRole('cell')[6]).toHaveTextContent('—');
    expect(within(rowFor('No formats')).getAllByRole('cell')[6]).toHaveTextContent('—');
  });

  it('links the title to the card and provides a separate original link', async () => {
    await renderTable(<VacancyTable items={[vacancy()]} now={now} />);

    const titleLink = screen.getByRole('link', { name: 'Frontend developer' });
    expect(titleLink).toHaveAttribute('href', `/vacancies/${baseVacancy.id}`);
    expect(titleLink).not.toHaveAttribute('target');

    const original = screen.getByRole('link', { name: 'Открыть на hh.ru' });
    expect(original).toHaveAttribute('href', baseVacancy.externalUrl);
    expect(original).toHaveAttribute('target', '_blank');
    expect(original).toHaveAttribute('rel', 'noopener noreferrer');
    expect(titleLink.contains(original)).toBe(false);
    expect(original.contains(titleLink)).toBe(false);
    expect(within(rowFor('Frontend developer')).getAllByRole('link')).toHaveLength(2);
  });

  it('falls back to a placeholder title and keeps the separate original link', async () => {
    await renderTable(<VacancyTable items={[vacancy({ title: null })]} now={now} />);

    const titleLink = screen.getByRole('link', { name: 'Без названия' });
    expect(titleLink).toHaveAttribute('href', `/vacancies/${baseVacancy.id}`);
    expect(titleLink).not.toHaveAttribute('target');

    const original = screen.getByRole('link', { name: 'Открыть на hh.ru' });
    expect(original).toHaveAttribute('href', baseVacancy.externalUrl);
    expect(original).toHaveAttribute('target', '_blank');
  });

  it('hides secondary columns below lg and gives the title its own mobile line', async () => {
    await renderTable(<VacancyTable items={[vacancy()]} now={now} />);

    const headers = screen.getAllByRole('columnheader');
    const hiddenHeaders = new Set([
      'Новизна',
      'Прошло',
      'Работодатель',
      'Локация',
      'Формат',
      'Создано',
      'Изменено',
    ]);
    for (const header of headers) {
      if (hiddenHeaders.has(header.textContent ?? '')) {
        expect(header).toHaveClass('hidden', 'lg:table-cell');
      } else {
        expect(header).not.toHaveClass('hidden');
      }
    }

    expect(headers[3]).toHaveClass('max-lg:order-first', 'max-lg:basis-full');
    expect(screen.getByRole('table')).toHaveClass('max-lg:block');

    const row = rowFor('Frontend developer');
    expect(row).toHaveClass('max-lg:flex', 'max-lg:flex-wrap');
    const cells = within(row).getAllByRole('cell');
    for (const index of [1, 2, 4, 5, 6, 9, 10]) {
      expect(cells[index]).toHaveClass('hidden', 'lg:table-cell');
    }
    for (const index of [0, 3, 7, 8]) {
      expect(cells[index]).not.toHaveClass('hidden');
    }
    expect(cells[3]).toHaveClass(
      'max-lg:order-first',
      'max-lg:basis-full',
      'max-lg:whitespace-normal',
      'max-lg:break-words',
    );
    const original = within(cells[3]).getByRole('link', { name: 'Открыть на hh.ru' });
    expect(original).toHaveAttribute('href', baseVacancy.externalUrl);
    expect(within(cells[3]).getByRole('link', { name: 'Frontend developer' }))
      .toHaveAttribute('href', `/vacancies/${baseVacancy.id}`);
  });

  it('keeps the desktop columns in the DOM without duplicating mobile content', async () => {
    await renderTable(<VacancyTable items={[vacancy()]} now={now} />);

    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Москва')).toBeInTheDocument();
    expect(screen.getAllByText('10:05')).toHaveLength(1);
    expect(screen.getAllByText('14')).toHaveLength(1);
    expect(screen.getAllByText('302')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Frontend developer' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Открыть на hh.ru' })).toHaveLength(1);
  });
});

describe('VacancyTable sections', () => {
  const HOUR_MS = 60 * MINUTE_MS;

  function sectionVacancy(
    title: string,
    publishedAt: string | null,
    overrides: Partial<Vacancy> = {},
  ): Vacancy {
    return vacancy({
      id: `id-${title}`,
      externalId: `external-${title}`,
      title,
      publishedAt,
      ...overrides,
    });
  }

  function linksInSection(label: string): Array<string | null> {
    const header = screen.getByRole('rowheader', { name: label });
    const body = header.closest('tbody');
    if (!(body instanceof HTMLElement)) {
      throw new Error(`tbody not found for section ${label}`);
    }
    return titleLinksIn(body);
  }

  it('renders non-empty sections in order and keeps one table with eleven columns', async () => {
    const items = [
      sectionVacancy('Last hour', ago(30 * MINUTE_MS), { status: 'c5min' }),
      sectionVacancy('Today', iso(2026, 11, 20, 9, 0)),
      sectionVacancy('Yesterday', iso(2026, 11, 19, 23, 0)),
      sectionVacancy('Undated', null),
    ];

    await renderTable(<VacancyTable items={items} now={now} showSections />);

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За последний час',
      'За сегодня',
      'Все остальные',
    ]);
    expect(linksInSection('За последний час')).toEqual(['Last hour']);
    expect(linksInSection('За сегодня')).toEqual(['Today']);
    expect(linksInSection('Все остальные')).toEqual(['Yesterday', 'Undated']);

    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getAllByRole('columnheader')).toHaveLength(11);
    const sectionHeader = screen.getByRole('rowheader', { name: 'За последний час' });
    expect(sectionHeader).toHaveAttribute('colspan', '11');
    expect(rowFor('Last hour')).toHaveAttribute('data-vacancy-tone', 'new-strong');
    expect(within(rowFor('Last hour')).getAllByRole('cell')).toHaveLength(11);
  });

  it('applies the 60-minute boundary and puts future dates into the last hour', async () => {
    const items = [
      sectionVacancy('Future', ago(-5 * MINUTE_MS)),
      sectionVacancy('Just under an hour', ago(HOUR_MS - 1)),
      sectionVacancy('Exactly an hour', ago(HOUR_MS)),
    ];

    await renderTable(<VacancyTable items={items} now={now} showSections />);

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За последний час',
      'За сегодня',
    ]);
    expect(linksInSection('За последний час')).toEqual(['Future', 'Just under an hour']);
    expect(linksInSection('За сегодня')).toEqual(['Exactly an hour']);
  });

  it('hides empty sections', async () => {
    await renderTable(
      <VacancyTable
        items={[sectionVacancy('Today only', iso(2026, 11, 20, 9, 0))]}
        now={now}
        showSections
      />,
    );

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За сегодня',
    ]);
    expect(screen.queryByRole('rowheader', { name: 'За последний час' })).not.toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'Все остальные' })).not.toBeInTheDocument();
  });

  it('keeps API order and repeats a header when sections alternate', async () => {
    const items = [
      sectionVacancy('First', ago(30 * MINUTE_MS)),
      sectionVacancy('Second', iso(2026, 11, 20, 9, 0)),
      sectionVacancy('Third', ago(10 * MINUTE_MS)),
    ];

    await renderTable(<VacancyTable items={items} now={now} showSections />);

    expect(
      titleLinksIn(screen.getByRole('table')),
    ).toEqual(['First', 'Second', 'Third']);
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За последний час',
      'За сегодня',
      'За последний час',
    ]);
  });

  it('starts a section on a page that continues the same section', async () => {
    const items = [
      sectionVacancy('Later today', iso(2026, 11, 20, 9, 30)),
      sectionVacancy('Earlier today', iso(2026, 11, 20, 8, 0)),
    ];

    await renderTable(<VacancyTable items={items} now={now} showSections />);

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За сегодня',
    ]);
    expect(linksInSection('За сегодня')).toEqual(['Later today', 'Earlier today']);
  });

  it('groups only by publishedAt and ignores other dates and status', async () => {
    const publishedAt = iso(2026, 11, 20, 9, 0);
    const items = [
      sectionVacancy('Older other dates', publishedAt, {
        sourceCreatedAt: null,
        lastChangedAt: null,
        createdAt: iso(2026, 11, 1, 0, 0),
        status: 'old',
      }),
      sectionVacancy('Fresh other dates', publishedAt, {
        sourceCreatedAt: ago(5 * MINUTE_MS),
        lastChangedAt: ago(MINUTE_MS),
        createdAt: ago(MINUTE_MS),
        status: 'c5min',
      }),
    ];

    await renderTable(<VacancyTable items={items} now={now} showSections />);

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За сегодня',
    ]);
    expect(linksInSection('За сегодня')).toEqual(['Older other dates', 'Fresh other dates']);
  });

  it('groups by lastChangedAt when Update is active', async () => {
    const items = [
      sectionVacancy('Changed now', iso(2026, 11, 19, 9, 0), {
        publishedAt: iso(2026, 11, 20, 9, 0),
        lastChangedAt: ago(30 * MINUTE_MS),
        sourceCreatedAt: iso(2026, 11, 1, 0, 0),
      }),
      sectionVacancy('Changed today', iso(2026, 11, 20, 9, 0), {
        publishedAt: ago(5 * MINUTE_MS),
        lastChangedAt: iso(2026, 11, 20, 9, 0),
        sourceCreatedAt: iso(2026, 11, 1, 0, 0),
      }),
      sectionVacancy('Changed earlier', iso(2026, 11, 20, 9, 0), {
        publishedAt: ago(5 * MINUTE_MS),
        lastChangedAt: iso(2026, 11, 19, 23, 0),
        sourceCreatedAt: ago(5 * MINUTE_MS),
      }),
    ];

    await renderTable(
      <VacancyTable items={items} now={now} showSections sectionField="lastChangedAt" />,
    );

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За последний час',
      'За сегодня',
      'Все остальные',
    ]);
    expect(linksInSection('За последний час')).toEqual(['Changed now']);
    expect(linksInSection('За сегодня')).toEqual(['Changed today']);
    expect(linksInSection('Все остальные')).toEqual(['Changed earlier']);
  });

  it('groups by sourceCreatedAt when Create is active', async () => {
    const items = [
      sectionVacancy('Created now', iso(2026, 11, 19, 9, 0), {
        publishedAt: iso(2026, 11, 20, 9, 0),
        lastChangedAt: ago(5 * MINUTE_MS),
        sourceCreatedAt: ago(30 * MINUTE_MS),
      }),
      sectionVacancy('Created today', iso(2026, 11, 20, 9, 0), {
        publishedAt: ago(5 * MINUTE_MS),
        lastChangedAt: ago(5 * MINUTE_MS),
        sourceCreatedAt: iso(2026, 11, 20, 9, 0),
      }),
      sectionVacancy('Created earlier', iso(2026, 11, 20, 9, 0), {
        publishedAt: ago(5 * MINUTE_MS),
        lastChangedAt: ago(5 * MINUTE_MS),
        sourceCreatedAt: iso(2026, 11, 19, 23, 0),
      }),
    ];

    await renderTable(
      <VacancyTable items={items} now={now} showSections sectionField="sourceCreatedAt" />,
    );

    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'За последний час',
      'За сегодня',
      'Все остальные',
    ]);
    expect(linksInSection('За последний час')).toEqual(['Created now']);
    expect(linksInSection('За сегодня')).toEqual(['Created today']);
    expect(linksInSection('Все остальные')).toEqual(['Created earlier']);
  });

  it('spans section headers on mobile without changing the compact rows', async () => {
    await renderTable(
      <VacancyTable
        items={[sectionVacancy('Fresh', ago(30 * MINUTE_MS))]}
        now={now}
        showSections
      />,
    );

    const header = screen.getByRole('rowheader', { name: 'За последний час' });
    expect(header).toHaveClass(
      'max-lg:basis-full',
      'max-lg:min-w-0',
      'max-lg:whitespace-normal',
      'max-lg:px-1.5',
    );
    expect(header).not.toHaveClass('hidden');
    expect(header.closest('tr')).toHaveClass('max-lg:flex', 'max-lg:flex-wrap');
    expect(screen.getByRole('table')).toHaveClass('max-lg:block');
    expect(rowFor('Fresh')).toHaveClass('max-lg:flex', 'max-lg:flex-wrap');
  });

  it('does not render sections unless enabled', async () => {
    await renderTable(
      <VacancyTable
        items={[
          sectionVacancy('Fresh', ago(30 * MINUTE_MS)),
          sectionVacancy('Old', iso(2026, 11, 19, 10, 0)),
        ]}
        now={now}
      />,
    );

    expect(screen.queryByRole('rowheader')).not.toBeInTheDocument();
    expect(screen.queryByText('За последний час')).not.toBeInTheDocument();
    expect(screen.queryByText('Все остальные')).not.toBeInTheDocument();
    expect(screen.getByRole('table').querySelectorAll('tbody')).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import type { Vacancy } from '../db/schema.js';
import { vacancyEventSchema } from './vacancy-event.js';
import { buildVacancyEventOutboxRows } from './vacancy-event-outbox.js';

const occurredAt = new Date('2026-12-21T18:00:00.000Z');
const firstSeenAt = new Date('2026-12-20T10:00:00.000Z');
const eventId = '00000000-0000-4000-8000-000000000001';

function vacancy(overrides: Partial<Vacancy> = {}): Vacancy {
  return {
    id: '0f6a1e4a-8c5f-4ef1-9f0e-0d1e7a2b3c4d',
    source: 'hh',
    externalId: '123456789',
    title: 'Backend developer',
    externalUrl: 'https://hh.ru/vacancy/123456789',
    employerName: 'Example',
    salaryText: 'от 200 000 ₽',
    location: 'Москва',
    workFormats: ['REMOTE'],
    publishedAt: new Date('2026-12-20T10:00:00.000Z'),
    sourceCreatedAt: new Date('2026-12-20T10:00:00.000Z'),
    lastChangedAt: new Date('2026-12-20T10:00:00.000Z'),
    responsesCount: 3,
    totalResponsesCount: 10,
    sourceData: { private: true },
    firstSeenAt,
    lastSeenAt: occurredAt,
    createdAt: firstSeenAt,
    updatedAt: occurredAt,
    ...overrides,
  };
}

describe('vacancy events', () => {
  it('builds a discovered event with the public vacancy snapshot', () => {
    const saved = vacancy();
    const rows = buildVacancyEventOutboxRows(
      [{ vacancy: saved, change: 'discovered' }],
      occurredAt,
      () => eventId,
    );

    expect(rows).toEqual([{
      eventId,
      type: 'vacancy.discovered',
      vacancyId: saved.id,
      createdAt: occurredAt,
      payload: {
        eventId,
        type: 'vacancy.discovered',
        schemaVersion: 1,
        occurredAt: occurredAt.toISOString(),
        vacancy: {
          id: saved.id,
          source: saved.source,
          externalId: saved.externalId,
          title: saved.title,
          externalUrl: saved.externalUrl,
          employerName: saved.employerName,
          salaryText: saved.salaryText,
          location: saved.location,
          workFormats: ['REMOTE'],
          publishedAt: '2026-12-20T10:00:00.000Z',
          sourceCreatedAt: '2026-12-20T10:00:00.000Z',
          lastChangedAt: '2026-12-20T10:00:00.000Z',
          responsesCount: 3,
          totalResponsesCount: 10,
          firstSeenAt: firstSeenAt.toISOString(),
          lastSeenAt: occurredAt.toISOString(),
          createdAt: firstSeenAt.toISOString(),
          updatedAt: occurredAt.toISOString(),
        },
      },
    }]);
    expect(vacancyEventSchema.safeParse(rows[0].payload).success).toBe(true);
    expect(rows[0].payload.vacancy).not.toHaveProperty('sourceData');
    expect(rows[0].payload.vacancy).not.toHaveProperty('status');
    expect(rows[0].payload.vacancy).not.toHaveProperty('novelty');
  });

  it('builds an updated event', () => {
    const rows = buildVacancyEventOutboxRows(
      [{ vacancy: vacancy({ title: 'Senior backend developer' }), change: 'updated' }],
      occurredAt,
      () => eventId,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].type).toBe('vacancy.updated');
    expect(rows[0].payload.type).toBe('vacancy.updated');
    expect(rows[0].payload.vacancy.title).toBe('Senior backend developer');
  });

  it('does not emit events for unchanged vacancies or sourceData-only changes', () => {
    const rows = buildVacancyEventOutboxRows([
      { vacancy: vacancy(), change: 'unchanged' },
      { vacancy: vacancy({ sourceData: { private: false } }), change: 'unchanged' },
    ], occurredAt, () => eventId);

    expect(rows).toEqual([]);
  });

  it('keeps missing optional fields as null', () => {
    const rows = buildVacancyEventOutboxRows(
      [{
        vacancy: vacancy({
          title: null,
          employerName: null,
          salaryText: null,
          location: null,
          workFormats: null,
          publishedAt: null,
          sourceCreatedAt: null,
          lastChangedAt: null,
          responsesCount: null,
          totalResponsesCount: null,
        }),
        change: 'discovered',
      }],
      occurredAt,
      () => eventId,
    );

    expect(rows[0].payload.vacancy).toMatchObject({
      title: null,
      employerName: null,
      salaryText: null,
      location: null,
      workFormats: null,
      publishedAt: null,
      sourceCreatedAt: null,
      lastChangedAt: null,
      responsesCount: null,
      totalResponsesCount: null,
    });
  });
});

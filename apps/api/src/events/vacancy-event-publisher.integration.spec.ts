import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { like } from 'drizzle-orm';
import { connect, type NatsConnection } from '@nats-io/transport-node';
import {
  AckPolicy,
  DeliverPolicy,
  jetstream,
  jetstreamManager,
  type JetStreamClient,
  type JetStreamManager,
  type JsMsg,
} from '@nats-io/jetstream';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { DatabaseService } from '../db/database.service.js';
import { vacancies, vacancyOutbox, type Vacancy } from '../db/schema.js';
import { buildVacancyEventOutboxRows } from './vacancy-event-outbox.js';
import type { VacancyEvent, VacancyEventType } from './vacancy-event.js';
import {
  VacancyEventBroker,
  VACANCY_EVENT_STREAM_MAX_AGE,
  VACANCY_EVENT_STREAM_MAX_BYTES,
  VACANCY_EVENT_STREAM_NAME,
} from './vacancy-event-broker.service.js';
import { VacancyEventPublisher } from './vacancy-event-publisher.service.js';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for NATS integration tests');
}

process.env.HH_CONNECTOR_BASE_URL ??= 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY ??= 'event-stream-integration-key';
process.env.ADMIN_API_KEY ??= 'event-stream-integration-admin-key';
process.env.NATS_URL ??= 'nats://127.0.0.1:4222';

const NATS_URL = process.env.NATS_URL;
const TEST_VACANCY_PREFIX = 'event-stream-it-';
const TEST_CONSUMER_PREFIX = 'event-stream-it-';

const database = new DatabaseService();
const config = new CollectorConfigService();
const broker = new VacancyEventBroker(config);
const publisher = new VacancyEventPublisher(database, broker);

let connection: NatsConnection;
let manager: JetStreamManager;
let js: JetStreamClient;

function newExternalId(): string {
  return `${TEST_VACANCY_PREFIX}${randomUUID()}`;
}

async function insertVacancy(overrides: Partial<Vacancy> = {}): Promise<Vacancy> {
  const now = new Date();
  const [vacancy] = await database.db.insert(vacancies).values({
    source: 'hh',
    externalId: newExternalId(),
    title: 'Event stream test',
    externalUrl: 'https://hh.ru/vacancy/event-stream-test',
    firstSeenAt: now,
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }).returning();
  return vacancy;
}

async function queueEvent(
  vacancy: Vacancy,
  type: VacancyEventType,
  occurredAt = new Date(),
): Promise<VacancyEvent> {
  const change = type === 'vacancy.discovered' ? 'discovered' : 'updated';
  const rows = buildVacancyEventOutboxRows([{ vacancy, change }], occurredAt);
  await database.db.insert(vacancyOutbox).values(rows);
  return rows[0].payload;
}

async function insertEventRow(vacancy: Vacancy, event: VacancyEvent): Promise<void> {
  await database.db.insert(vacancyOutbox).values({
    eventId: event.eventId,
    type: event.type,
    vacancyId: vacancy.id,
    payload: event,
    createdAt: new Date(event.occurredAt),
  });
}

async function readMessages(count: number): Promise<JsMsg[]> {
  const consumerName = `${TEST_CONSUMER_PREFIX}${randomUUID()}`;
  await manager.consumers.add(VACANCY_EVENT_STREAM_NAME, {
    durable_name: consumerName,
    ack_policy: AckPolicy.Explicit,
    deliver_policy: DeliverPolicy.All,
    filter_subject: 'vacancy.>',
  });
  try {
    const consumer = await js.consumers.get(VACANCY_EVENT_STREAM_NAME, consumerName);
    const messages = await consumer.fetch({ max_messages: count, expires: 1000 });
    const received: JsMsg[] = [];
    for await (const message of messages) {
      received.push(message);
      message.ack();
    }
    return received;
  } finally {
    await manager.consumers.delete(VACANCY_EVENT_STREAM_NAME, consumerName);
  }
}

async function currentOutboxCount(): Promise<number> {
  const rows = await database.db.select().from(vacancyOutbox);
  return rows.length;
}

beforeAll(async () => {
  await database.db.delete(vacancies)
    .where(like(vacancies.externalId, `${TEST_VACANCY_PREFIX}%`));
  await broker.ensureReady();
  connection = await connect({ servers: NATS_URL });
  manager = await jetstreamManager(connection);
  js = jetstream(connection);
});

beforeEach(async () => {
  await manager.streams.purge(VACANCY_EVENT_STREAM_NAME);
});

afterEach(async () => {
  await database.db.delete(vacancies)
    .where(like(vacancies.externalId, `${TEST_VACANCY_PREFIX}%`));
  const consumers = manager.consumers.list(VACANCY_EVENT_STREAM_NAME);
  for await (const consumer of consumers) {
    if (consumer.name.startsWith(TEST_CONSUMER_PREFIX)) {
      await manager.consumers.delete(VACANCY_EVENT_STREAM_NAME, consumer.name);
    }
  }
});

afterAll(async () => {
  await connection.close();
  await publisher.onApplicationShutdown();
  await database.onModuleDestroy();
});

describe('vacancy event stream with NATS JetStream', () => {
  it('provisions the stream with the expected subjects and retention', async () => {
    const info = await manager.streams.info(VACANCY_EVENT_STREAM_NAME);

    expect(info.config.subjects.sort()).toEqual([
      'vacancy.discovered',
      'vacancy.updated',
    ]);
    expect(info.config.retention).toBe('limits');
    expect(info.config.storage).toBe('file');
    expect(info.config.max_age).toBe(VACANCY_EVENT_STREAM_MAX_AGE);
    expect(info.config.max_bytes).toBe(VACANCY_EVENT_STREAM_MAX_BYTES);
  });

  it('logs the NATS connection lifecycle', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const lifecycleBroker = new VacancyEventBroker(config);

    try {
      await lifecycleBroker.ensureReady();
      await lifecycleBroker.close();

      const events = log.mock.calls
        .map((call) => call[1] as Record<string, unknown>)
        .filter((params) => typeof params?.event === 'string'
          && params.event.startsWith('nats.'));
      expect(events).toEqual(expect.arrayContaining([
        expect.objectContaining({ event: 'nats.connected' }),
        expect.objectContaining({ event: 'nats.closed' }),
      ]));
    } finally {
      log.mockRestore();
    }
  });

  it('publishes an outbox event with its eventId as Nats-Msg-Id and deletes the row', async () => {
    const vacancy = await insertVacancy();
    const event = await queueEvent(vacancy, 'vacancy.discovered');

    await expect(publisher.publishPending()).resolves.toBe(1);

    expect(await currentOutboxCount()).toBe(0);
    const messages = await readMessages(1);
    expect(messages).toHaveLength(1);
    expect(messages[0].subject).toBe('vacancy.discovered');
    expect(messages[0].headers?.get('Nats-Msg-Id')).toBe(event.eventId);
    expect(messages[0].json()).toEqual(event);
  });

  it('logs a published pass with counts and the remaining outbox state', async () => {
    const vacancy = await insertVacancy();
    await queueEvent(vacancy, 'vacancy.discovered');
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    try {
      await expect(publisher.publishPending()).resolves.toBe(1);

      const publishedLogs = log.mock.calls
        .map((call) => call[1] as Record<string, unknown>)
        .filter((params) => params?.event === 'outbox.events_published');
      expect(publishedLogs).toEqual([expect.objectContaining({
        published: 1,
        discovered: 1,
        updated: 0,
        durationMs: expect.any(Number),
        outboxDepth: 0,
        oldestOutboxAgeMs: null,
      })]);
      expect(JSON.stringify(log.mock.calls)).not.toContain(`"title":"${vacancy.title}"`);
    } finally {
      log.mockRestore();
    }
  });

  it('logs a publish failure with the current outbox state and no event payload', async () => {
    const vacancy = await insertVacancy();
    await queueEvent(vacancy, 'vacancy.discovered');
    const unavailableBroker = {
      ensureReady: vi.fn().mockRejectedValue(new Error('NATS unavailable')),
      publish: vi.fn(),
      close: vi.fn(),
    } as unknown as VacancyEventBroker;
    const retryingPublisher = new VacancyEventPublisher(database, unavailableBroker);
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    try {
      await expect(retryingPublisher.publishPending()).rejects.toThrow('NATS unavailable');

      const failedLogs = logError.mock.calls
        .map((call) => call[2] as Record<string, unknown>)
        .filter((params) => params?.event === 'outbox.publish.failed');
      expect(failedLogs).toEqual([expect.objectContaining({
        outboxDepth: 1,
        oldestOutboxAgeMs: expect.any(Number),
      })]);
      expect(JSON.stringify(logError.mock.calls)).not.toContain(`"title":"${vacancy.title}"`);
    } finally {
      logError.mockRestore();
    }
  });

  it('keeps the row when publishing fails and publishes it after retry', async () => {
    const vacancy = await insertVacancy();
    const event = await queueEvent(vacancy, 'vacancy.discovered');
    const unavailableBroker = {
      ensureReady: vi.fn().mockRejectedValue(new Error('NATS unavailable')),
      publish: vi.fn(),
      close: vi.fn(),
    } as unknown as VacancyEventBroker;
    const retryingPublisher = new VacancyEventPublisher(database, unavailableBroker);

    await expect(retryingPublisher.publishPending()).rejects.toThrow('NATS unavailable');
    expect(await currentOutboxCount()).toBe(1);

    await expect(publisher.publishPending()).resolves.toBe(1);
    expect(await currentOutboxCount()).toBe(0);
    const messages = await readMessages(1);
    expect(messages).toHaveLength(1);
    expect(messages[0].json()).toEqual(event);
  });

  it('resumes pending events after a restart', async () => {
    const vacancy = await insertVacancy();
    const event = await queueEvent(vacancy, 'vacancy.updated');
    const restartedBroker = new VacancyEventBroker(config);
    const restartedPublisher = new VacancyEventPublisher(database, restartedBroker);

    try {
      await expect(restartedPublisher.publishPending()).resolves.toBe(1);
      const messages = await readMessages(1);
      expect(messages[0].json()).toEqual(event);
    } finally {
      await restartedPublisher.onApplicationShutdown();
    }
  });

  it('publishes discovered before updated for the same vacancy', async () => {
    const vacancy = await insertVacancy();
    const discovered = await queueEvent(vacancy, 'vacancy.discovered');
    const updated = await queueEvent(
      { ...vacancy, title: 'Updated event stream test' },
      'vacancy.updated',
    );

    await expect(publisher.publishPending()).resolves.toBe(2);

    const messages = await readMessages(2);
    expect(messages.map((message) => message.subject)).toEqual([
      'vacancy.discovered',
      'vacancy.updated',
    ]);
    expect(messages.map((message) => message.json<VacancyEvent>().eventId)).toEqual([
      discovered.eventId,
      updated.eventId,
    ]);
  });

  it('does not store a second message for the same eventId within the duplicate window', async () => {
    const vacancy = await insertVacancy();
    const event = await queueEvent(vacancy, 'vacancy.discovered');

    await expect(publisher.publishPending()).resolves.toBe(1);
    const before = await manager.streams.info(VACANCY_EVENT_STREAM_NAME);
    expect(before.state.messages).toBe(1);

    await insertEventRow(vacancy, event);
    await expect(publisher.publishPending()).resolves.toBe(1);

    const after = await manager.streams.info(VACANCY_EVENT_STREAM_NAME);
    expect(after.state.messages).toBe(1);
    expect(await currentOutboxCount()).toBe(0);
  });
});

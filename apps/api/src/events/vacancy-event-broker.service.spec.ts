import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CollectorConfigService } from '../config/collector-config.service.js';
import { VacancyEventBroker } from './vacancy-event-broker.service.js';

async function* statusStream(statuses: unknown[]): AsyncIterable<unknown> {
  for (const status of statuses) {
    yield status;
  }
}

function consume(
  broker: VacancyEventBroker,
  statuses: unknown[],
): Promise<void> {
  const connection = { status: () => statusStream(statuses) };
  return (broker as unknown as {
    consumeStatuses(connection: unknown): Promise<void>;
  }).consumeStatuses(connection);
}

function fakeBroker(): VacancyEventBroker {
  return new VacancyEventBroker({} as CollectorConfigService);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('VacancyEventBroker logging', () => {
  it('logs connection lifecycle statuses', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await consume(fakeBroker(), [
      { type: 'disconnect', server: 'nats://one' },
      { type: 'reconnecting' },
      { type: 'reconnect', server: 'nats://one' },
    ]);

    expect(warn.mock.calls.map((call) => call[1])).toEqual([
      expect.objectContaining({ event: 'nats.disconnected', server: 'nats://one' }),
      expect.objectContaining({ event: 'nats.reconnecting' }),
    ]);
    expect(log.mock.calls.map((call) => call[1])).toEqual([
      expect.objectContaining({ event: 'nats.reconnected', server: 'nats://one' }),
    ]);
  });

  it('logs server errors and slow consumers', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const error = new Error('server error');

    await consume(fakeBroker(), [
      { type: 'error', error },
      { type: 'slowConsumer', sub: {}, pending: 7 },
    ]);

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]?.[2]).toEqual(
      expect.objectContaining({ event: 'nats.server_error' }),
    );
    expect(warn.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({ event: 'nats.slow_consumer', pending: 7 }),
    );
  });

  it('ignores pings and cluster updates', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await consume(fakeBroker(), [
      { type: 'ping', pendingPings: 1 },
      { type: 'update', added: ['nats://two'] },
    ]);

    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

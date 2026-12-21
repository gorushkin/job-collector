import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service.js';
import { vacancyOutbox } from '../db/schema.js';
import { VacancyEventBroker } from './vacancy-event-broker.service.js';
import { vacancyEventSchema } from './vacancy-event.js';

const OUTBOX_POLL_INTERVAL_MS = 1000;
const OUTBOX_BATCH_SIZE = 100;

@Injectable()
export class VacancyEventPublisher
implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(VacancyEventPublisher.name);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private inFlight: Promise<number> | null = null;

  constructor(
    private readonly database: DatabaseService,
    private readonly broker: VacancyEventBroker,
  ) {}

  onApplicationBootstrap(): void {
    this.scheduleNext();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.inFlight?.catch(() => undefined);
    await this.broker.close();
  }

  async publishPending(): Promise<number> {
    if (this.inFlight !== null) {
      return this.inFlight;
    }
    this.inFlight = this.publishPendingInternal();
    try {
      return await this.inFlight;
    } finally {
      this.inFlight = null;
    }
  }

  private async publishPendingInternal(): Promise<number> {
    let published = 0;

    for (;;) {
      const rows = await this.database.db
        .select({
          sequence: vacancyOutbox.sequence,
          eventId: vacancyOutbox.eventId,
          type: vacancyOutbox.type,
          payload: vacancyOutbox.payload,
        })
        .from(vacancyOutbox)
        .orderBy(asc(vacancyOutbox.sequence))
        .limit(OUTBOX_BATCH_SIZE);

      if (rows.length === 0) {
        return published;
      }

      await this.broker.ensureReady();

      for (const row of rows) {
        const event = vacancyEventSchema.parse(row.payload);
        if (event.eventId !== row.eventId || event.type !== row.type) {
          throw new Error(`Outbox row ${row.sequence} does not match its event payload`);
        }
        await this.broker.publish(event);
        await this.database.db.delete(vacancyOutbox)
          .where(eq(vacancyOutbox.sequence, row.sequence));
        published += 1;
      }

      if (rows.length < OUTBOX_BATCH_SIZE) {
        return published;
      }
    }
  }

  private scheduleNext(): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.runLoop();
    }, OUTBOX_POLL_INTERVAL_MS);
    this.timer.unref?.();
  }

  private async runLoop(): Promise<void> {
    try {
      await this.publishPending();
    } catch (error) {
      this.logger.error(
        'Failed to publish vacancy events',
        error instanceof Error ? error.stack ?? error.message : String(error),
      );
    } finally {
      this.scheduleNext();
    }
  }
}

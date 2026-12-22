import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { asc, count, eq, min } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service.js';
import { vacancyOutbox } from '../db/schema.js';
import { logEvent } from '../logging/log-event.js';
import { RepeatedFailureLogger } from '../logging/repeated-failure-logger.js';
import { VacancyEventBroker } from './vacancy-event-broker.service.js';
import { vacancyEventSchema } from './vacancy-event.js';

const OUTBOX_POLL_INTERVAL_MS = 1000;
const OUTBOX_BATCH_SIZE = 100;

@Injectable()
export class VacancyEventPublisher
implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(VacancyEventPublisher.name);
  private readonly failures = new RepeatedFailureLogger(this.logger, {
    failureEvent: 'outbox.publish.failed',
    recoveryEvent: 'outbox.publish.recovered',
  });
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
    const startedAt = performance.now();
    let published = 0;
    let discovered = 0;
    let updated = 0;

    const logPublished = async (): Promise<void> => {
      const state = await this.readOutboxState();
      logEvent(this.logger, 'log', 'Vacancy events published', 'outbox.events_published', {
        published,
        discovered,
        updated,
        durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
        ...state,
      });
    };

    try {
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
          if (published > 0) {
            await logPublished();
            this.failures.reportSuccess(
              'publish',
              'Vacancy event publishing recovered',
            );
          }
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
          if (row.type === 'vacancy.discovered') {
            discovered += 1;
          } else {
            updated += 1;
          }
        }

        if (rows.length < OUTBOX_BATCH_SIZE) {
          await logPublished();
          this.failures.reportSuccess(
            'publish',
            'Vacancy event publishing recovered',
          );
          return published;
        }
      }
    } catch (error) {
      if (published > 0) {
        try {
          await logPublished();
        } catch {
          // The publication error below remains the primary failure.
        }
      }
      const state = await this.readOutboxState().catch(() => undefined);
      this.failures.reportFailure(
        'publish',
        'Failed to publish vacancy events',
        state ?? {},
        error,
      );
      throw error;
    }
  }

  private async readOutboxState(): Promise<{
    outboxDepth: number;
    oldestOutboxAgeMs: number | null;
  }> {
    const [row] = await this.database.db
      .select({
        depth: count(),
        oldest: min(vacancyOutbox.createdAt),
      })
      .from(vacancyOutbox);
    const oldest = row?.oldest ?? null;
    return {
      outboxDepth: row?.depth ?? 0,
      oldestOutboxAgeMs: oldest === null
        ? null
        : Math.max(0, Date.now() - oldest.getTime()),
    };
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
    } catch {
      // The failure is logged by publishPending with suppression and outbox state.
    } finally {
      this.scheduleNext();
    }
  }
}

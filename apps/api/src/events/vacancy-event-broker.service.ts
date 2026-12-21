import { Injectable, Logger } from '@nestjs/common';
import { connect, type NatsConnection } from '@nats-io/transport-node';
import {
  DiscardPolicy,
  JetStreamApiCodes,
  JetStreamApiError,
  RetentionPolicy,
  StorageType,
  jetstream,
  jetstreamManager,
  type JetStreamClient,
  type JetStreamManager,
} from '@nats-io/jetstream';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { VACANCY_EVENT_TYPES, type VacancyEvent } from './vacancy-event.js';

export const VACANCY_EVENT_STREAM_NAME = 'VACANCIES';
export const VACANCY_EVENT_STREAM_MAX_AGE = 0;
export const VACANCY_EVENT_STREAM_MAX_BYTES = 1024 * 1024 * 1024;

const NATS_CONNECT_TIMEOUT_MS = 5000;
const NATS_PUBLISH_TIMEOUT_MS = 5000;

function subjectsMatch(actual: string[]): boolean {
  const actualSorted = [...actual].sort();
  const expectedSorted = [...VACANCY_EVENT_TYPES].sort();
  return actualSorted.length === expectedSorted.length
    && actualSorted.every((subject, index) => subject === expectedSorted[index]);
}

async function ensureVacancyEventStream(manager: JetStreamManager): Promise<void> {
  let info;
  try {
    info = await manager.streams.info(VACANCY_EVENT_STREAM_NAME);
  } catch (error) {
    if (error instanceof JetStreamApiError && error.code === JetStreamApiCodes.StreamNotFound) {
      await manager.streams.add({
        name: VACANCY_EVENT_STREAM_NAME,
        subjects: [...VACANCY_EVENT_TYPES],
        retention: RetentionPolicy.Limits,
        storage: StorageType.File,
        discard: DiscardPolicy.Old,
        max_age: VACANCY_EVENT_STREAM_MAX_AGE,
        max_bytes: VACANCY_EVENT_STREAM_MAX_BYTES,
      });
      return;
    }
    throw error;
  }

  if (!subjectsMatch(info.config.subjects)
    || info.config.retention !== RetentionPolicy.Limits
    || info.config.storage !== StorageType.File
    || info.config.max_age !== VACANCY_EVENT_STREAM_MAX_AGE
    || info.config.max_bytes !== VACANCY_EVENT_STREAM_MAX_BYTES) {
    throw new Error(
      `NATS stream ${VACANCY_EVENT_STREAM_NAME} has incompatible configuration`,
    );
  }
}

@Injectable()
export class VacancyEventBroker {
  private readonly logger = new Logger(VacancyEventBroker.name);
  private connection: NatsConnection | null = null;
  private client: JetStreamClient | null = null;
  private ready: Promise<void> | null = null;

  constructor(private readonly configService: CollectorConfigService) {}

  async ensureReady(): Promise<void> {
    if (this.ready === null) {
      this.ready = this.connect().catch((error: unknown) => {
        this.ready = null;
        throw error;
      });
    }
    return this.ready;
  }

  async publish(event: VacancyEvent): Promise<void> {
    await this.ensureReady();
    if (this.client === null) {
      throw new Error('NATS connection is not ready');
    }
    await this.client.publish(event.type, JSON.stringify(event), {
      msgID: event.eventId,
      timeout: NATS_PUBLISH_TIMEOUT_MS,
    });
  }

  async close(): Promise<void> {
    const connection = this.connection;
    this.connection = null;
    this.client = null;
    this.ready = null;
    if (connection === null) {
      return;
    }
    try {
      await connection.drain();
    } catch (error) {
      this.logger.warn(
        'Failed to close NATS connection',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  private async connect(): Promise<void> {
    const connection = await connect({
      servers: this.configService.config.natsUrl,
      name: 'job-collector',
      reconnect: true,
      maxReconnectAttempts: -1,
      reconnectTimeWait: 1000,
      timeout: NATS_CONNECT_TIMEOUT_MS,
    });

    let manager: JetStreamManager;
    try {
      manager = await jetstreamManager(connection);
      await ensureVacancyEventStream(manager);
    } catch (error) {
      await connection.close();
      throw error;
    }

    this.connection = connection;
    this.client = jetstream(connection);
    void connection.closed().then(() => {
      if (this.connection === connection) {
        this.connection = null;
        this.client = null;
        this.ready = null;
      }
    });
  }
}

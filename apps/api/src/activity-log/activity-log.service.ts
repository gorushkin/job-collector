import { Injectable } from '@nestjs/common';
import { CollectorConfigService, type LogMode } from '../config/collector-config.service.js';
import type {
  ActivityLogEntry,
  ActivityLogEvent,
  ActivityLogSnapshot,
} from './activity-log.types.js';

@Injectable()
export class ActivityLogService {
  readonly mode: LogMode;
  readonly maxEntries: number;

  private readonly buffer: Array<ActivityLogEntry | undefined>;
  private writeIndex = 0;
  private size = 0;
  private nextId = 1;

  constructor(configService: CollectorConfigService) {
    this.mode = configService.config.logMode;
    this.maxEntries = configService.config.logMaxEntries;
    this.buffer = new Array<ActivityLogEntry | undefined>(this.maxEntries);
  }

  record(event: ActivityLogEvent): void {
    const entry: ActivityLogEntry = {
      ...event,
      id: this.nextId,
      occurredAt: new Date().toISOString(),
    };
    this.nextId += 1;
    this.buffer[this.writeIndex] = entry;
    this.writeIndex = (this.writeIndex + 1) % this.maxEntries;
    if (this.size < this.maxEntries) {
      this.size += 1;
    }
  }

  snapshot(): ActivityLogSnapshot {
    const entries: ActivityLogEntry[] = [];
    for (let offset = 0; offset < this.size; offset += 1) {
      const index = (this.writeIndex - 1 - offset + this.maxEntries) % this.maxEntries;
      const entry = this.buffer[index];
      if (entry) {
        entries.push(entry);
      }
    }
    return { mode: this.mode, maxEntries: this.maxEntries, entries };
  }
}

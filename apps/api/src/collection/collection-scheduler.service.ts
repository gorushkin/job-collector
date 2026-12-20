import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { SearchesService, type SearchWithLastRun } from '../searches/searches.service.js';
import { CollectionService } from './collection.service.js';

function describeError(error: unknown): string {
  return error instanceof Error ? error.stack ?? error.message : String(error);
}

@Injectable()
export class CollectionSchedulerService
  implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CollectionSchedulerService.name);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(
    private readonly searchesService: SearchesService,
    private readonly collectionService: CollectionService,
    private readonly configService: CollectorConfigService,
  ) {}

  onApplicationBootstrap(): void {
    this.scheduleNextCheck();
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  async runTick(): Promise<void> {
    let searches: SearchWithLastRun[];
    try {
      searches = await this.searchesService.listEnabledWithLastRun();
    } catch (error) {
      this.logger.error('Failed to read searches for scheduled collection', describeError(error));
      return;
    }

    for (const search of searches) {
      if (!this.shouldStart(search)) {
        continue;
      }
      try {
        await this.collectionService.startScheduledRun(search.id);
      } catch (error) {
        this.logger.error(
          `Failed to start scheduled collection for search ${search.id}`,
          describeError(error),
        );
      }
    }
  }

  private shouldStart(search: SearchWithLastRun): boolean {
    if (!search.enabled) {
      return false;
    }
    const { lastRun } = search;
    if (lastRun === null) {
      return true;
    }
    if (lastRun.status === 'running') {
      return false;
    }
    const elapsedMs = Date.now() - lastRun.startedAt.getTime();
    return elapsedMs >= search.intervalSeconds * 1000;
  }

  private scheduleNextCheck(): void {
    const delayMs = this.configService.config.schedulerTickSeconds * 1000;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.runLoop();
    }, delayMs);
    this.timer.unref?.();
  }

  private async runLoop(): Promise<void> {
    try {
      await this.runTick();
    } catch (error) {
      this.logger.error('Scheduled collection tick failed', describeError(error));
    } finally {
      if (!this.stopped) {
        this.scheduleNextCheck();
      }
    }
  }
}

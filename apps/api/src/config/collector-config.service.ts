import { Injectable } from '@nestjs/common';

export const DEFAULT_MAX_PAGES_PER_RUN = 50;

export interface CollectorConfig {
  hhConnectorBaseUrl: string;
  hhConnectorApiKey: string;
  adminApiKey: string;
  maxPagesPerRun: number;
}

function readRequired(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

export function readCollectorConfig(env: NodeJS.ProcessEnv = process.env): CollectorConfig {
  const hhConnectorBaseUrl = readRequired(env, 'HH_CONNECTOR_BASE_URL');
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(hhConnectorBaseUrl);
  } catch {
    throw new Error('HH_CONNECTOR_BASE_URL must be a valid URL');
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('HH_CONNECTOR_BASE_URL must use http or https');
  }

  const hhConnectorApiKey = readRequired(env, 'HH_CONNECTOR_API_KEY');
  const adminApiKey = readRequired(env, 'ADMIN_API_KEY');

  const rawMaxPages = env.COLLECTOR_MAX_PAGES_PER_RUN;
  const maxPagesPerRun = rawMaxPages === undefined || rawMaxPages.trim() === ''
    ? DEFAULT_MAX_PAGES_PER_RUN
    : Number(rawMaxPages);
  if (!Number.isSafeInteger(maxPagesPerRun) || maxPagesPerRun < 1) {
    throw new Error('COLLECTOR_MAX_PAGES_PER_RUN must be a positive integer');
  }

  return { hhConnectorBaseUrl, hhConnectorApiKey, adminApiKey, maxPagesPerRun };
}

@Injectable()
export class CollectorConfigService {
  readonly config: CollectorConfig;

  constructor() {
    this.config = readCollectorConfig();
  }
}

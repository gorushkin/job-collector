const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const VACANCY_STATS_WINDOW_KEYS = ['1h', '6h', '24h'] as const;

export type VacancyStatsWindowKey = (typeof VACANCY_STATS_WINDOW_KEYS)[number];

const WINDOW_DURATIONS_MS: Record<VacancyStatsWindowKey, number> = {
  '1h': HOUR_MS,
  '6h': 6 * HOUR_MS,
  '24h': 24 * HOUR_MS,
};

export const VACANCY_STATS_WINDOWS: ReadonlyArray<{
  key: VacancyStatsWindowKey;
  durationMs: number;
}> = VACANCY_STATS_WINDOW_KEYS.map((key) => ({
  key,
  durationMs: WINDOW_DURATIONS_MS[key],
}));

export type VacancyStatsAggregateKey =
  `${'added' | 'updated'}${VacancyStatsWindowKey}${'Total' | 'Remote'}`;

export type VacancyStatsAggregates = Record<VacancyStatsAggregateKey, number>;

export interface VacancyStatsBucket {
  total: number;
  remote: number;
  nonRemote: number;
}

export interface VacancyStatsWindow {
  window: VacancyStatsWindowKey;
  added: VacancyStatsBucket;
  updated: VacancyStatsBucket;
}

export interface VacancyStats {
  generatedAt: string;
  windows: VacancyStatsWindow[];
}

function bucket(total: number, remote: number): VacancyStatsBucket {
  return {
    total,
    remote,
    nonRemote: total - remote,
  };
}

export function buildVacancyStats(
  now: Date,
  aggregates: VacancyStatsAggregates,
): VacancyStats {
  return {
    generatedAt: now.toISOString(),
    windows: VACANCY_STATS_WINDOWS.map(({ key }) => ({
      window: key,
      added: bucket(
        aggregates[`added${key}Total`],
        aggregates[`added${key}Remote`],
      ),
      updated: bucket(
        aggregates[`updated${key}Total`],
        aggregates[`updated${key}Remote`],
      ),
    })),
  };
}

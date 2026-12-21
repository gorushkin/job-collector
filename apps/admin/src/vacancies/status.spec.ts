import { describe, expect, it } from 'vitest';
import type { VacancyStatus } from './api';
import { getVacancyRowTone } from './status';

describe('getVacancyRowTone', () => {
  it('maps every status to a row tone', () => {
    const expected: Record<VacancyStatus, string | null> = {
      c5min: 'new-strong',
      c1h: 'new-medium',
      c24h: 'new-light',
      u5min: 'updated-strong',
      u1h: 'updated-medium',
      u24h: 'updated-light',
      old: null,
      unknown: null,
    };

    for (const [status, tone] of Object.entries(expected) as Array<[VacancyStatus, string | null]>) {
      expect(getVacancyRowTone(status)).toBe(tone);
    }
  });
});

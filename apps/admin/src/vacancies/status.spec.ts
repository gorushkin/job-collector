import { describe, expect, it } from 'vitest';
import type { VacancyStatus } from './api';
import { formatVacancyStatus, getVacancyRowTone } from './status';

describe('formatVacancyStatus', () => {
  it('labels new and updated statuses without thresholds', () => {
    expect(formatVacancyStatus('c5min')).toBe('Новая');
    expect(formatVacancyStatus('c1h')).toBe('Новая');
    expect(formatVacancyStatus('c24h')).toBe('Новая');
    expect(formatVacancyStatus('u5min')).toBe('Обновлённая');
    expect(formatVacancyStatus('u1h')).toBe('Обновлённая');
    expect(formatVacancyStatus('u24h')).toBe('Обновлённая');
  });

  it('shows a dash for old and unknown statuses', () => {
    expect(formatVacancyStatus('old')).toBe('—');
    expect(formatVacancyStatus('unknown')).toBe('—');
  });
});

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

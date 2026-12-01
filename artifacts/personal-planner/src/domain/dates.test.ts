import { describe, expect, it } from 'vitest';
import { localISODate, localISOTime, localISOTimestamp } from './dates';

describe('Местные ISO даты', () => {
  const date = new Date(2026, 0, 2, 3, 4, 5, 6);
  it('форматирует дату календаря без перехода в UTC', () => {
    expect(localISODate(date)).toBe('2026-01-02');
  });
  it('форматирует местное время', () => { expect(localISOTime(date)).toBe('03:04'); });
  it('сохраняет момент времени и смещение', () => {
    expect(new Date(localISOTimestamp(date)).getTime()).toBe(date.getTime());
    expect(localISOTimestamp(date)).toMatch(/^2026-01-02T03:04:05.006[+-]\d{2}:\d{2}$/);
  });
});

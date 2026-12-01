import { describe, expect, it } from 'vitest';
import type { RecurrenceRule } from './models';
import { firstRecurrenceDate, recurrenceDates } from './recurrence';

const rule: RecurrenceRule = {
  id: 'series', frequency: 'daily', interval: 1, daysOfWeek: [],
  endType: 'never', endDate: null, count: null, startDate: '2026-12-01',
};

describe('Повторы без React и хранилища', () => {
  it('генерирует диапазон включительно', () => {
    expect(recurrenceDates(rule, '2026-12-01', '2026-12-03')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });
  it('учитывает интервал дней от начала, не от окна', () => {
    expect(recurrenceDates({ ...rule, interval: 2 }, '2026-12-02', '2026-12-06')).toEqual(['2026-12-03', '2026-12-05']);
  });
  it('ограничивает количество от начала серии', () => {
    expect(recurrenceDates({ ...rule, endType: 'count', count: 3 }, '2026-12-03', '2026-12-10')).toEqual(['2026-12-03']);
  });
  it('соблюдает дату окончания включительно', () => {
    expect(recurrenceDates({ ...rule, endType: 'date', endDate: '2026-12-02' }, '2026-12-01', '2026-12-05')).toEqual(['2026-12-01', '2026-12-02']);
  });
  it('выбирает несколько дней недели', () => {
    expect(recurrenceDates({ ...rule, frequency: 'weekly', daysOfWeek: [1, 3] }, '2026-12-01', '2026-12-09')).toEqual(['2026-12-02', '2026-12-07', '2026-12-09']);
  });
  it('учитывает недельный интервал относительно понедельника', () => {
    expect(recurrenceDates({ ...rule, frequency: 'weekly', interval: 2, daysOfWeek: [1, 3] }, '2026-12-01', '2026-12-16')).toEqual(['2026-12-02', '2026-12-14', '2026-12-16']);
  });
  it('не сдвигает ежемесячную задачу с 31-го на другой день', () => {
    expect(recurrenceDates({ ...rule, startDate: '2026-01-31', frequency: 'monthly' }, '2026-01-01', '2026-04-30')).toEqual(['2026-01-31', '2026-03-31']);
  });
  it('ежемесячный интервал проходит границу года', () => {
    expect(recurrenceDates({ ...rule, frequency: 'monthly', interval: 2 }, '2026-12-01', '2027-04-01')).toEqual(['2026-12-01', '2027-02-01', '2027-04-01']);
  });
  it('обрабатывает 29 февраля', () => {
    expect(recurrenceDates({ ...rule, startDate: '2028-02-28' }, '2028-02-28', '2028-03-01')).toHaveLength(3);
  });
  it('не нарушается в день смены летнего времени', () => {
    expect(recurrenceDates({ ...rule, startDate: '2026-03-07' }, '2026-03-07', '2026-03-10')).toEqual(['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10']);
  });
  it('удалённый экземпляр не продлевает count', () => {
    expect(recurrenceDates({ ...rule, endType: 'count', count: 3, excludedDates: ['2026-12-02'] }, '2026-12-01', '2026-12-10')).toEqual(['2026-12-01', '2026-12-03']);
  });
  it('не генерирует до начала серии', () => {
    expect(recurrenceDates(rule, '2026-11-01', '2026-11-30')).toEqual([]);
  });
  it('находит первое фактическое совпадение дня недели', () => {
    expect(firstRecurrenceDate({ ...rule, frequency: 'weekly', daysOfWeek: [1] })).toBe('2026-12-07');
  });
  it('сообщает, если дата окончания раньше первого совпадения', () => {
    expect(() => firstRecurrenceDate({ ...rule, frequency: 'weekly', daysOfWeek: [1], endType: 'date', endDate: '2026-12-02' })).toThrow();
  });
  it.each([0, -1, 1.5, 366])('отклоняет неверный интервал %s', interval => {
    expect(() => recurrenceDates({ ...rule, interval }, '2026-12-01', '2026-12-03')).toThrow();
  });
  it.each([0, -1, 1.5, 10001])('отклоняет неверное количество %s', count => {
    expect(() => recurrenceDates({ ...rule, endType: 'count', count }, '2026-12-01', '2026-12-03')).toThrow();
  });
  it('отклоняет перевёрнутый диапазон', () => {
    expect(() => recurrenceDates(rule, '2026-12-03', '2026-12-01')).toThrow();
  });
});

import type { RecurrenceRule } from './models';
import { addDays, dateObject, validateRecurrence, weekRange } from './planning';
import { localISODate } from './dates';

const DAY = 86400000;
/** Номер календарного дня без влияния летнего/зимнего времени. */
function dayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
}

/**
 * Диапазон включителен. count считается от начала серии, не от окна просмотра.
 * Ежемесячный повтор на 31-е пропускает месяцы без этого числа.
 * Исключения не уменьшают счётчик: удалённый экземпляр не создаётся снова.
 */
export function recurrenceDates(rule: RecurrenceRule, from: string, to: string, limit = 10000): string[] {
  if (!rule.startDate) return [];
  const clean = validateRecurrence(rule, rule.startDate);
  dateObject(from); dateObject(to);
  if (from > to) throw new Error('Начало диапазона должно быть не позже окончания.');
  const start = dateObject(rule.startDate);
  const end = dateObject(clean.endType === 'date' && clean.endDate! < to ? clean.endDate! : to);
  const firstWeek = dateObject(weekRange(rule.startDate).from);
  const excluded = new Set(rule.excludedDates ?? []);
  const result: string[] = [];
  let count = 0;
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const elapsed = dayNumber(date) - dayNumber(start);
    const months = (date.getFullYear() - start.getFullYear()) * 12 + date.getMonth() - start.getMonth();
    const weeks = Math.floor((dayNumber(date) - dayNumber(firstWeek)) / 7);
    const matches = clean.frequency === 'daily'
      ? elapsed % clean.interval === 0
      : clean.frequency === 'weekly'
        ? weeks % clean.interval === 0 && clean.daysOfWeek.includes(((date.getDay() + 6) % 7) + 1)
        : months % clean.interval === 0 && date.getDate() === start.getDate();
    if (!matches) continue;
    count++;
    if (clean.endType === 'count' && count > clean.count!) break;
    const iso = localISODate(date);
    if (iso >= from && !excluded.has(iso)) {
      result.push(iso);
      if (result.length >= limit) break;
    }
  }
  return result;
}

export function firstRecurrenceDate(rule: RecurrenceRule): string {
  if (!rule.startDate) throw new Error('Для повтора укажите дату начала.');
  // При weekly интервал может отложить следующий выбранный день на interval недель.
  const maxYear = '2199-12-31';
  let horizon = addDays(rule.startDate, 7 * rule.interval + 32);
  if (horizon > maxYear) horizon = maxYear;
  const first = recurrenceDates(rule, rule.startDate, horizon, 1)[0];
  if (!first) throw new Error('В заданном периоде нет ни одного повторения. Проверьте дни недели и дату окончания.');
  return first;
}

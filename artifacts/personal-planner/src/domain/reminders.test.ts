import { describe, expect, it } from 'vitest';
import { reminderTimestamp, taskDeadline, toLocalDateTimeInput } from './reminders';
import type { Task } from './models';

const task = { dueDate: '2026-12-10', dueTime: '12:30' } as Pick<Task, 'dueDate' | 'dueTime'>;

describe('напоминания по местному сроку задачи', () => {
  it('срабатывает ровно в момент срока', () => {
    expect(new Date(reminderTimestamp(task, { offsetMinutes: 0 })).getTime())
      .toBe(taskDeadline(task).getTime());
  });

  it('вычисляет 10 минут до срока', () => {
    expect(new Date(reminderTimestamp(task, { offsetMinutes: 10 })).getTime())
      .toBe(taskDeadline(task).getTime() - 10 * 60_000);
  });

  it('вычисляет час до срока', () => {
    expect(new Date(reminderTimestamp(task, { offsetMinutes: 60 })).getTime())
      .toBe(taskDeadline(task).getTime() - 60 * 60_000);
  });

  it('вычисляет день до срока', () => {
    expect(new Date(reminderTimestamp(task, { offsetMinutes: 1440 })).getTime())
      .toBe(taskDeadline(task).getTime() - 24 * 60 * 60_000);
  });

  it('сохраняет местное время при напоминании за календарный день на переходе времени', () => {
    expect(toLocalDateTimeInput(reminderTimestamp(
      { dueDate: '2025-03-09', dueTime: '09:00' },
      { offsetMinutes: 1440 },
    ))).toBe('2025-03-08T09:00');
  });

  it('использует 09:00 для даты без времени', () => {
    expect(taskDeadline({ dueDate: '2026-12-10', dueTime: null }).getHours()).toBe(9);
  });

  it('требует дату задачи', () => {
    expect(() => taskDeadline({ dueDate: null, dueTime: '12:30' })).toThrow('укажите дату');
  });

  it('отклоняет отрицательный интервал, кроме отдельного режима своего времени', () => {
    expect(() => reminderTimestamp(task, { offsetMinutes: -2 })).toThrow('допустимый интервал');
  });

  it('принимает своё локальное время', () => {
    const value = reminderTimestamp(task, { offsetMinutes: -1, remindAt: '2026-12-09T18:45' });
    expect(toLocalDateTimeInput(value)).toBe('2026-12-09T18:45');
  });

  it('требует указать своё время', () => {
    expect(() => reminderTimestamp(task, { offsetMinutes: -1 })).toThrow('Выберите дату и время');
  });

  it('переводит ISO-время в значение поля datetime-local', () => {
    const value = new Date(2026, 11, 10, 8, 5).toISOString();
    expect(toLocalDateTimeInput(value)).toBe('2026-12-10T08:05');
  });
});

import { localISOTimestamp } from './dates';
import type { Task } from './models';

export const CUSTOM_REMINDER_OFFSET = -1;

export interface ReminderInput {
  /** 0 = в срок, далее число минут до срока; -1 = задано своё время. */
  offsetMinutes: number;
  remindAt?: string;
}

export function taskDeadline(task: Pick<Task, 'dueDate' | 'dueTime'>): Date {
  if (!task.dueDate) throw new Error('Для напоминания укажите дату задачи.');
  // Если задана только дата, срок задачи условно наступает в 09:00 по местному времени.
  const deadline = new Date(`${task.dueDate}T${task.dueTime ?? '09:00'}:00`);
  if (Number.isNaN(deadline.getTime())) throw new Error('Укажите корректные дату и время задачи.');
  return deadline;
}

export function reminderTimestamp(
  task: Pick<Task, 'dueDate' | 'dueTime'>,
  input: ReminderInput,
): string {
  if (input.offsetMinutes === CUSTOM_REMINDER_OFFSET) {
    const customTime = input.remindAt ? new Date(input.remindAt) : null;
    if (!customTime || Number.isNaN(customTime.getTime())) {
      throw new Error('Выберите дату и время напоминания.');
    }
    return localISOTimestamp(customTime);
  }
  if (!Number.isInteger(input.offsetMinutes) || input.offsetMinutes < 0) {
    throw new Error('Выберите допустимый интервал напоминания.');
  }
  const deadline = taskDeadline(task);
  const reminderTime = new Date(deadline);
  if (input.offsetMinutes === 1440) {
    // «За день» означает предыдущий календарный день и сохраняет местное время
    // даже при переходе на летнее или зимнее время.
    reminderTime.setDate(reminderTime.getDate() - 1);
  } else {
    reminderTime.setTime(reminderTime.getTime() - input.offsetMinutes * 60_000);
  }
  return localISOTimestamp(reminderTime);
}

export function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

import type { RecurrenceRule, Task } from './models';
import { localISODate } from './dates';

export type TaskInput = Pick<Task, 'title' | 'description' | 'dueDate' | 'dueTime' | 'priority' | 'categoryId' | 'status' | 'projectId'>;
export type RecurrenceInput = Pick<RecurrenceRule, 'frequency' | 'daysOfWeek' | 'interval' | 'endType' | 'endDate' | 'count'>;
export interface TaskFilters {
  search: string;
  status: '' | Task['status'];
  priority: '' | Task['priority'];
  categoryId: string;
  projectId: string;
  from: string;
  to: string;
}
export const emptyTaskFilters: TaskFilters = {
  search: '', status: '', priority: '', categoryId: '', projectId: '', from: '', to: '',
};

export function dateObject(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Укажите дату в формате ГГГГ-ММ-ДД.');
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  if (year < 1900 || year > 2199) throw new Error('Допустимы даты с 1900 по 2199 год.');
  const date = new Date(year, month - 1, day, 12);
  if (localISODate(date) !== value) throw new Error('Такой календарной даты не существует.');
  return date;
}

export function addDays(date: string, days: number): string {
  const result = dateObject(date);
  result.setDate(result.getDate() + days);
  return localISODate(result);
}

export function weekRange(today: string): { from: string; to: string } {
  const offset = (dateObject(today).getDay() + 6) % 7;
  const from = addDays(today, -offset);
  return { from, to: addDays(from, 6) };
}

export function validateTask(input: TaskInput): TaskInput {
  const title = input.title.trim();
  if (!title) throw new Error('Введите название задачи.');
  if (!['low', 'medium', 'high'].includes(input.priority)) throw new Error('Выберите приоритет.');
  if (!['new', 'in_progress', 'done', 'postponed'].includes(input.status)) throw new Error('Выберите статус задачи.');
  if (input.dueDate) dateObject(input.dueDate);
  if (input.dueTime && (!input.dueDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.dueTime))) {
    throw new Error('Для времени укажите дату и время от 00:00 до 23:59.');
  }
  return { ...input, title, description: input.description.trim(), dueDate: input.dueDate || null, dueTime: input.dueTime || null, categoryId: input.categoryId || null, projectId: input.projectId || null };
}

export function validateRecurrence(input: RecurrenceInput, startDate: string): RecurrenceInput {
  dateObject(startDate);
  if (!['daily', 'weekly', 'monthly'].includes(input.frequency)) throw new Error('Выберите период повтора.');
  if (!Number.isInteger(input.interval) || input.interval < 1 || input.interval > 365) throw new Error('Интервал повтора должен быть целым числом от 1 до 365.');
  if (!['never', 'date', 'count'].includes(input.endType)) throw new Error('Выберите условие окончания повтора.');
  const days = [...new Set(input.daysOfWeek)].sort((a, b) => a - b);
  if (input.frequency === 'weekly' && (!days.length || days.some(day => !Number.isInteger(day) || day < 1 || day > 7))) {
    throw new Error('Выберите хотя бы один день недели.');
  }
  if (input.endType === 'date') {
    if (!input.endDate) throw new Error('Укажите дату окончания повтора.');
    dateObject(input.endDate);
    if (input.endDate < startDate) throw new Error('Окончание повтора не может быть раньше начала.');
  }
  if (input.endType === 'count' && (!Number.isInteger(input.count) || input.count! < 1 || input.count! > 10000)) {
    throw new Error('Количество повторов должно быть целым числом от 1 до 10000.');
  }
  return {
    ...input, daysOfWeek: input.frequency === 'weekly' ? days : [],
    endDate: input.endType === 'date' ? input.endDate : null,
    count: input.endType === 'count' ? input.count : null,
  };
}

const normalize = (value: string) => value.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').trim();
export function filterTasks(tasks: Task[], filters: TaskFilters): Task[] {
  const search = normalize(filters.search);
  const ranks = { high: 0, medium: 1, low: 2 };
  return tasks.filter(task =>
    (!search || normalize(`${task.title} ${task.description}`).includes(search)) &&
    (!filters.status || task.status === filters.status) &&
    (!filters.priority || task.priority === filters.priority) &&
    (!filters.categoryId || task.categoryId === filters.categoryId) &&
    (!filters.projectId || task.projectId === filters.projectId) &&
    (!filters.from || (!!task.dueDate && task.dueDate >= filters.from)) &&
    (!filters.to || (!!task.dueDate && task.dueDate <= filters.to))
  ).sort((a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
    ranks[a.priority] - ranks[b.priority] || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
  );
}

export function projectProgress(tasks: Task[], projectId: string): { done: number; total: number; percent: number } {
  const linked = tasks.filter(task => task.projectId === projectId);
  const done = linked.filter(task => task.status === 'done').length;
  return { done, total: linked.length, percent: linked.length ? Math.round(done / linked.length * 100) : 0 };
}

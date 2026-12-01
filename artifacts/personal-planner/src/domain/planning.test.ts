import { describe, expect, it } from 'vitest';
import { addDays, dateObject, emptyTaskFilters, filterTasks, projectProgress, validateRecurrence, validateTask, weekRange, type TaskFilters } from './planning';
import type { Task } from './models';

const base: Task = {
  id: 'a', title: 'Учёба', description: 'Купить книгу', dueDate: '2026-12-01', dueTime: '12:00',
  status: 'new', priority: 'high', categoryId: 'study', projectId: 'p', recurrenceId: null,
  createdAt: '2026-12-01T09:00:00+03:00', completedAt: null,
};
const second: Task = { ...base, id: 'b', title: 'Прогулка', description: 'Дышать', dueDate: null, dueTime: null, categoryId: null, projectId: null, status: 'done', priority: 'low' };

describe('Даты календаря и проверка ввода', () => {
  it.each(['2026-02-29', '2026-13-01', '2026-12-32', '2026-1-01', '1899-12-31', '2200-01-01', 'мусор'])('отклоняет неверную дату %s', value => {
    expect(() => dateObject(value)).toThrow();
  });
  it('принимает високосную дату', () => { expect(dateObject('2028-02-29').getDate()).toBe(29); });
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2026-03-08', 1, '2026-03-09'],
  ])('прибавляет календарные дни %s', (day, n, expected) => {
    expect(addDays(day, n as number)).toBe(expected);
  });
  it('неделя начинается в понедельник, в том числе для воскресенья', () => {
    expect(weekRange('2026-12-06')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });
  it('обрезает пробелы в названии', () => { expect(validateTask({ ...base, title: '  Задача  ' }).title).toBe('Задача'); });
  it('отклоняет пустое название', () => { expect(() => validateTask({ ...base, title: '   ' })).toThrow(); });
  it.each(['24:00', '12:60', '9:00', 'в полдень'])('отклоняет неверное время %s', dueTime => {
    expect(() => validateTask({ ...base, dueTime })).toThrow();
  });
  it('не допускает время без даты', () => { expect(() => validateTask({ ...base, dueDate: null })).toThrow(); });
  it('допускает задачу без даты и времени', () => { expect(validateTask(second).dueDate).toBeNull(); });
});

describe('Поиск, фильтры, прогресс', () => {
  const run = (patch: Partial<TaskFilters>) => filterTasks([base, second], { ...emptyTaskFilters, ...patch });
  it('поиск не зависит от регистра и ё', () => { expect(run({ search: 'УЧЕБА' })).toEqual([base]); });
  it('ищет в описании', () => { expect(run({ search: 'книгу' })).toEqual([base]); });
  it('неизвестный запрос даёт пустой результат', () => { expect(run({ search: 'xyz' })).toEqual([]); });
  it.each([
    { status: 'new' }, { priority: 'high' }, { categoryId: 'study' },
    { projectId: 'p' }, { from: '2026-12-01' }, { to: '2026-12-01' },
    { search: 'книгу', status: 'new', priority: 'high', categoryId: 'study', projectId: 'p', from: '2026-12-01', to: '2026-12-01' },
  ] satisfies Partial<TaskFilters>[])('комбинирует условия %j', patch => {
    expect(run(patch)).toEqual([base]);
  });
  it('применяет пересечение, а не объединение', () => { expect(run({ status: 'done', priority: 'high' })).toEqual([]); });
  it('сортирует без мутации исходного массива', () => {
    const tasks = [second, base];
    expect(filterTasks(tasks, emptyTaskFilters).map(task => task.id)).toEqual(['a', 'b']);
    expect(tasks[0]).toEqual(second);
  });
  it('пустой проект имеет нулевой прогресс', () => { expect(projectProgress([], 'p')).toEqual({ total: 0, done: 0, percent: 0 }); });
  it('считает только выполненные привязанные задачи', () => {
    expect(projectProgress([base, { ...base, id: 'c', status: 'done' }, second], 'p')).toEqual({ total: 2, done: 1, percent: 50 });
  });
  it('проверяет дни недели', () => {
    expect(() => validateRecurrence({ frequency: 'weekly', interval: 1, daysOfWeek: [], endType: 'never', endDate: null, count: null }, '2026-12-01')).toThrow();
  });
});

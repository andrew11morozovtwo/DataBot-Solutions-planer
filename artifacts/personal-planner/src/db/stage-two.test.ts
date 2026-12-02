import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PlannerDatabase } from './database';
import { createRepository } from './repository';
import { emptyTaskFilters, projectProgress, type RecurrenceInput, type TaskInput } from '../domain/planning';

let db: PlannerDatabase;
let repo: ReturnType<typeof createRepository>;
const input: TaskInput = {
  title: 'Пить воду', description: '', dueDate: '2026-12-01', dueTime: '09:00',
  priority: 'medium', categoryId: 'health', projectId: null, status: 'new',
};
const daily: RecurrenceInput = { frequency: 'daily', interval: 1, daysOfWeek: [], endType: 'never', endDate: null, count: null };
beforeEach(async () => {
  db = new PlannerDatabase(`stage-two-${crypto.randomUUID()}`);
  repo = createRepository(db);
  await repo.initialize();
});
afterEach(async () => { await db.delete(); });

describe('Задачи и серия в IndexedDB', () => {
  it('CRUD хранится после закрытия и открытия', async () => {
    const created = await repo.tasks.add(input);
    await repo.tasks.edit(created.id, { ...input, title: 'Выпить стакан воды' });
    db.close(); await repo.initialize();
    expect((await repo.tasks.get(created.id))?.title).toBe('Выпить стакан воды');
    await repo.tasks.remove(created.id);
    expect(await repo.tasks.list()).toEqual([]);
  });
  it('выполнение и отмена обновляют completedAt', async () => {
    const task = await repo.tasks.add(input);
    expect((await repo.tasks.toggleDone(task.id)).completedAt).not.toBeNull();
    const undone = await repo.tasks.toggleDone(task.id);
    expect(undone.status).toBe('new'); expect(undone.completedAt).toBeNull();
  });
  it('поддерживает статусы и отвязку необязательных полей', async () => {
    const task = await repo.tasks.add(input);
    const result = await repo.tasks.edit(task.id, { ...input, categoryId: null, dueDate: null, dueTime: null, status: 'postponed' });
    expect(result).toMatchObject({ categoryId: null, dueDate: null, dueTime: null, status: 'postponed' });
  });
  it('повторное открытие диапазона не создаёт дубликаты', async () => {
    await repo.tasks.add(input, daily);
    await repo.tasks.ensureRange('2026-12-01', '2026-12-03');
    await repo.tasks.ensureRange('2026-12-01', '2026-12-03');
    expect(await repo.tasks.list()).toHaveLength(3);
  });
  it('конкурирующие запросы диапазона не создают дубликаты', async () => {
    await repo.tasks.add(input, daily);
    await Promise.all([repo.tasks.ensureRange('2026-12-01', '2026-12-03'), repo.tasks.ensureRange('2026-12-01', '2026-12-03')]);
    expect(await repo.tasks.list()).toHaveLength(3);
  });
  it('выполнение одного экземпляра не меняет другие', async () => {
    const first = await repo.tasks.add(input, daily);
    await repo.tasks.ensureRange('2026-12-01', '2026-12-03');
    await repo.tasks.toggleDone(first.id);
    expect((await repo.tasks.list()).filter(task => task.status === 'done')).toHaveLength(1);
  });
  it('экземпляры из шаблона остаются новыми, даже если первый выполнен', async () => {
    await repo.tasks.add({ ...input, status: 'done' }, daily);
    await repo.tasks.ensureRange('2026-12-01', '2026-12-03');
    expect((await repo.tasks.list()).filter(task => task.status === 'done')).toHaveLength(1);
  });
  it('удаление экземпляра переживает генерацию и перезапуск', async () => {
    const task = await repo.tasks.add(input, daily);
    await repo.tasks.remove(task.id);
    db.close(); await repo.initialize();
    await repo.tasks.ensureRange('2026-12-01', '2026-12-02');
    expect((await repo.tasks.list()).map(task => task.dueDate)).toEqual(['2026-12-02']);
  });
  it('перенос экземпляра не создаёт заново его старую дату', async () => {
    const first = await repo.tasks.add(input, daily);
    await repo.tasks.edit(first.id, { ...input, dueDate: '2027-01-01', title: 'Перенесённая' });
    await repo.tasks.ensureRange('2026-12-01', '2026-12-03');
    const tasks = await repo.tasks.list();
    expect(tasks).toHaveLength(3);
    expect(tasks.some(task => task.dueDate === '2026-12-01')).toBe(false);
    expect(tasks.find(task => task.id === first.id)?.title).toBe('Перенесённая');
  });
  it('удаление перенесённого экземпляра исключает исходный день', async () => {
    const task = await repo.tasks.add(input, daily);
    await repo.tasks.edit(task.id, { ...input, dueDate: '2027-01-01' });
    await repo.tasks.remove(task.id);
    await repo.tasks.ensureRange('2026-12-01', '2026-12-02');
    expect((await repo.tasks.list()).map(task => task.dueDate)).toEqual(['2026-12-02']);
  });
  it('может добавить повтор к обычной задаче без дубликата', async () => {
    const task = await repo.tasks.add(input);
    await repo.tasks.edit(task.id, input, daily);
    await repo.tasks.ensureRange('2026-12-01', '2026-12-03');
    expect(await repo.tasks.list()).toHaveLength(3);
  });
  it('изменение серии через экземпляр запрещено', async () => {
    const task = await repo.tasks.add(input, daily);
    await expect(repo.tasks.edit(task.id, input, daily)).rejects.toThrow();
  });
  it('не создаёт частичных данных при неверном правиле', async () => {
    await expect(repo.tasks.add(input, { ...daily, interval: 0 })).rejects.toThrow();
    expect(await repo.tasks.list()).toHaveLength(0);
    expect(await repo.recurrenceRules.list()).toHaveLength(0);
  });
  it('не допускает потерянных ссылок', async () => {
    await expect(repo.tasks.add({ ...input, categoryId: 'missing' })).rejects.toThrow();
    await expect(repo.tasks.add({ ...input, projectId: 'missing' })).rejects.toThrow();
  });
  it('редактирование удалённой задачи не воскрешает её', async () => {
    const task = await repo.tasks.add(input); await repo.tasks.remove(task.id);
    await expect(repo.tasks.edit(task.id, input)).rejects.toThrow();
  });
});

describe('Проекты, категории и сохранённые фильтры', () => {
  it('создаёт и переименовывает категорию, сохраняет цвет', async () => {
    await repo.categories.create({ id: 'x', name: ' Новая ', color: '#123456' });
    await repo.categories.save({ id: 'x', name: 'Важное', color: '#654321' });
    expect(await repo.categories.get('x')).toEqual({ id: 'x', name: 'Важное', color: '#654321' });
  });
  it('не принимает пустую категорию или неверный цвет', async () => {
    await expect(repo.categories.create({ id: 'x', name: ' ', color: '#123456' })).rejects.toThrow();
    await expect(repo.categories.create({ id: 'x', name: 'X', color: 'red' })).rejects.toThrow();
  });
  it('удаление категории отвязывает будущие экземпляры', async () => {
    await repo.tasks.add(input, daily);
    await repo.categories.remove('health');
    await repo.tasks.ensureRange('2026-12-01', '2026-12-02');
    expect((await repo.tasks.list()).every(task => task.categoryId === null)).toBe(true);
  });
  it('удаление категории сбрасывает сохранённый фильтр этой категории', async () => {
    await repo.settings.patch({ taskFilters: { ...emptyTaskFilters, categoryId: 'health', search: 'вода' } });
    await repo.categories.remove('health');
    expect((await repo.settings.get()).taskFilters).toEqual({ ...emptyTaskFilters, search: 'вода' });
  });
  it('проект сохраняет поля и вычисляет прогресс', async () => {
    const project = { id: 'p', title: 'Цель', description: '', deadline: '2027-01-01', status: 'in_progress' as const };
    await repo.projects.create(project);
    const first = await repo.tasks.add({ ...input, projectId: 'p' });
    await repo.tasks.add({ ...input, projectId: 'p' });
    await repo.tasks.toggleDone(first.id);
    expect(projectProgress(await repo.tasks.list(), 'p')).toEqual({ done: 1, total: 2, percent: 50 });
    await repo.projects.save({ ...project, title: 'Новая цель', description: 'Описание' });
    expect((await repo.projects.get('p'))?.description).toBe('Описание');
  });
  it('удаление проекта оставляет задачи и отвязывает будущие экземпляры', async () => {
    await repo.projects.create({ id: 'p', title: 'Цель', description: '', deadline: null, status: 'new' });
    await repo.tasks.add({ ...input, projectId: 'p' }, daily);
    await repo.projects.remove('p');
    await repo.tasks.ensureRange('2026-12-01', '2026-12-03');
    const tasks = await repo.tasks.list();
    expect(tasks).toHaveLength(3);
    expect(tasks.every(task => task.projectId === null)).toBe(true);
  });
  it('удаление проекта сбрасывает сохранённый фильтр этого проекта', async () => {
    await repo.projects.create({ id: 'p', title: 'Цель', description: '', deadline: null, status: 'new' });
    await repo.settings.patch({ taskFilters: { ...emptyTaskFilters, projectId: 'p' } });
    await repo.projects.remove('p');
    expect((await repo.settings.get()).taskFilters).toEqual(emptyTaskFilters);
  });
  it('пустое название проекта отклоняется', async () => {
    await expect(repo.projects.create({ id: 'p', title: ' ', description: '', deadline: null, status: 'new' })).rejects.toThrow();
  });
  it('фильтры переживают повторное открытие, тема не теряется', async () => {
    const filters = { ...emptyTaskFilters, search: 'вода', priority: 'high' as const, from: '2026-12-01' };
    await repo.settings.patch({ theme: 'dark' });
    await repo.settings.patch({ taskFilters: filters });
    db.close(); await repo.initialize();
    expect((await repo.settings.get()).taskFilters).toEqual(filters);
    expect((await repo.settings.get()).theme).toBe('dark');
  });
});

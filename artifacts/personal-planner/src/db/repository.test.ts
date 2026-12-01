import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PlannerDatabase } from './database';
import { createRepository } from './repository';
import type { Task } from '../domain/models';

let db: PlannerDatabase;
let repo: ReturnType<typeof createRepository>;
const task: Task = {
  id: 'task-1', title: 'Проверить план', description: '',
  dueDate: '2026-12-01', dueTime: '18:30', priority: 'medium',
  categoryId: 'work', status: 'new', projectId: null, recurrenceId: null,
  completedAt: null, createdAt: '2026-12-01T10:00:00+03:00',
};
beforeEach(async () => {
  db = new PlannerDatabase(`test-${crypto.randomUUID()}`);
  repo = createRepository(db);
  await repo.initialize();
});
afterEach(async () => { await db.delete(); });

describe('Локальный repository', () => {
  it('создаёт все восемь таблиц', () => { expect(db.tables).toHaveLength(8); });
  it('заполняет пять начальных категорий', async () => {
    expect((await repo.categories.list()).map(c => c.name).sort()).toEqual(['Работа', 'Дом', 'Учёба', 'Здоровье', 'Личное'].sort());
  });
  it('по умолчанию использует системную тему', async () => {
    expect((await repo.settings.get()).theme).toBe('system');
  });
  it('хранит тему после повторного открытия', async () => {
    await repo.settings.patch({ theme: 'dark' });
    db.close(); await repo.initialize();
    expect((await repo.settings.get()).theme).toBe('dark');
  });
  it('не дублирует категории при открытии', async () => {
    db.close(); await repo.initialize();
    expect(await repo.categories.list()).toHaveLength(5);
  });
  it('не возвращает удалённую категорию при открытии', async () => {
    await repo.categories.remove('work'); db.close(); await repo.initialize();
    expect(await repo.categories.get('work')).toBeUndefined();
  });
  it('создаёт, читает, обновляет и удаляет задачу', async () => {
    await repo.tasks.create(task);
    expect(await repo.tasks.get(task.id)).toEqual(task);
    await repo.tasks.save({ ...task, title: 'Новое название' });
    expect((await repo.tasks.list())[0]?.title).toBe('Новое название');
    await repo.tasks.remove(task.id);
    expect(await repo.tasks.list()).toEqual([]);
  });
  it('не перезаписывает дубликат при создании', async () => {
    await repo.tasks.create(task);
    await expect(repo.tasks.create(task)).rejects.toThrow();
  });
  it('отвязывает категорию без удаления задач', async () => {
    await repo.tasks.create(task); await repo.categories.remove('work');
    expect((await repo.tasks.get(task.id))?.categoryId).toBeNull();
  });
  it('удаляет напоминания вместе с задачей', async () => {
    await repo.tasks.create(task);
    await repo.reminders.create({ id: 'r', taskId: task.id, remindAt: task.createdAt, offsetMinutes: 0, fired: false });
    await repo.tasks.remove(task.id);
    expect(await repo.reminders.list()).toEqual([]);
  });
  it('обновляет запись состояния за тот же день', async () => {
    await repo.moodEntries.save({ date: '2026-12-01', mood: 3, stress: 2, note: '' });
    await repo.moodEntries.save({ date: '2026-12-01', mood: 5, stress: 1, note: 'Лучше' });
    expect(await repo.moodEntries.list()).toEqual([{ date: '2026-12-01', mood: 5, stress: 1, note: 'Лучше' }]);
  });
  it('сохраняет остальные настройки при смене темы', async () => {
    await repo.settings.patch({ voiceVolume: 0.5 });
    await repo.settings.patch({ theme: 'light' });
    expect((await repo.settings.get()).voiceVolume).toBe(0.5);
  });
});

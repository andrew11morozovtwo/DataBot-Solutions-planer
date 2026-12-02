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
  it('создаёт напоминание вместе с задачей в выбранный срок', async () => {
    const saved = await repo.tasks.add({
      title: 'Встреча', description: '', dueDate: '2026-12-02', dueTime: '12:00',
      priority: 'medium', categoryId: null, status: 'new', projectId: null,
    }, undefined, { offsetMinutes: 10 });
    const reminder = await repo.reminders.forTask(saved.id);
    expect(reminder).toBeDefined();
    expect(new Date(reminder!.remindAt).getTime()).toBe(new Date('2026-12-02T11:50:00').getTime());
    expect(reminder?.fired).toBe(false);
  });
  it('задача и напоминание откатываются вместе при некорректном сроке', async () => {
    await expect(repo.tasks.add({
      title: 'Без даты', description: '', dueDate: null, dueTime: null,
      priority: 'medium', categoryId: null, status: 'new', projectId: null,
    }, undefined, { offsetMinutes: 0 })).rejects.toThrow('укажите дату');
    expect(await repo.tasks.list()).toEqual([]);
    expect(await repo.reminders.list()).toEqual([]);
  });
  it('заменяет старое напоминание при редактировании задачи', async () => {
    await repo.tasks.create(task);
    await repo.reminders.create({ id: 'old-reminder', taskId: task.id, remindAt: task.createdAt, offsetMinutes: 0, fired: false });
    await repo.tasks.edit(task.id, { ...task, dueTime: '20:00' }, undefined, { offsetMinutes: 60 });
    const reminders = await repo.reminders.list();
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.id).not.toBe('old-reminder');
    expect(new Date(reminders[0]!.remindAt).getTime()).toBe(new Date('2026-12-01T19:00:00').getTime());
  });
  it('удаляет напоминание при отметке задачи выполненной', async () => {
    await repo.tasks.create(task);
    await repo.reminders.create({ id: 'r', taskId: task.id, remindAt: task.createdAt, offsetMinutes: 0, fired: false });
    await repo.tasks.toggleDone(task.id);
    expect(await repo.reminders.list()).toEqual([]);
  });
  it('откладывает напоминание и снова включает его в планировщик', async () => {
    await repo.reminders.create({ id: 'r', taskId: task.id, remindAt: task.createdAt, offsetMinutes: 0, fired: true });
    await repo.reminders.snooze('r');
    const saved = await repo.reminders.get('r');
    expect(saved?.fired).toBe(false);
    expect(Date.parse(saved!.remindAt) - Date.now()).toBeGreaterThanOrEqual(9 * 60_000);
    expect(Date.parse(saved!.remindAt) - Date.now()).toBeLessThanOrEqual(10 * 60_000);
  });
  it('сохраняет сообщения чата только в локальном repository', async () => {
    const message = {
      id: 'chat-1', role: 'user' as const, text: 'Что на сегодня?',
      createdAt: '2026-12-01T10:00:00+03:00',
    };
    await repo.chatMessages.create(message);
    expect(await repo.chatMessages.list()).toEqual([message]);
  });
  it('сохраняет режим отправки голосовых сообщений сразу', async () => {
    await repo.settings.patch({ executeImmediately: true });
    expect((await repo.settings.get()).executeImmediately).toBe(true);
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

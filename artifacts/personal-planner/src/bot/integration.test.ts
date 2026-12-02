import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRepository } from '../db/repository';
import { PlannerDatabase } from '../db/database';
import { executeCommand } from './executor';
import { parseCommand } from './parser';

let db: PlannerDatabase;
let repo: ReturnType<typeof createRepository>;
const now = new Date(2026, 11, 2, 10, 30, 0);

beforeEach(async () => {
  db = new PlannerDatabase(`bot-test-${crypto.randomUUID()}`);
  repo = createRepository(db);
  await repo.initialize();
});
afterEach(async () => { await db.delete(); });

describe('команды работают с локальным repository', () => {
  it('добавляет обычную задачу в IndexedDB', async () => {
    const result = await executeCommand(parseCommand('добавь задачу Купить хлеб завтра в 12:00', now), repo, null, now);
    expect(result.reply).toContain('Добавил задачу');
    expect(await repo.tasks.list()).toMatchObject([{ title: 'Купить хлеб', dueDate: '2026-12-03', dueTime: '12:00' }]);
  });
  it('добавляет повтор по дням недели', async () => {
    await executeCommand(parseCommand('напомни пить воду по понедельникам и пятницам', now), repo, null, now);
    const task = (await repo.tasks.list())[0]!;
    const rule = await repo.recurrenceRules.get(task.recurrenceId!);
    expect(rule).toMatchObject({ frequency: 'weekly', daysOfWeek: [1, 5] });
  });
  it('сохраняет категорию и приоритет через локальные справочники', async () => {
    await executeCommand(parseCommand('добавь задачу Убраться категория Дом высокий приоритет', now), repo, null, now);
    const task = (await repo.tasks.list())[0]!;
    expect(task).toMatchObject({ title: 'Убраться', categoryId: 'home', priority: 'high' });
  });
  it('переносит задачу через подтверждённую команду изменения', async () => {
    const initial = await repo.tasks.add({
      title: 'Позвонить', description: '', dueDate: '2026-12-02', dueTime: '12:00',
      priority: 'medium', categoryId: null, status: 'new', projectId: null,
    });
    await executeCommand(parseCommand('перенеси Позвонить на завтра в 16:00', now), repo, null, now);
    expect(await repo.tasks.get(initial.id)).toMatchObject({ dueDate: '2026-12-03', dueTime: '16:00' });
  });
  it('удаляет задачу только после второго подтверждающего сообщения', async () => {
    const task = await repo.tasks.add({
      title: 'Удалить после подтверждения', description: '', dueDate: null, dueTime: null,
      priority: 'medium', categoryId: null, status: 'new', projectId: null,
    });
    const first = await executeCommand(parseCommand('удали задачу подтверждения', now), repo, null, now);
    expect(first.pending?.type).toBe('confirmDelete');
    await executeCommand(parseCommand('да', now), repo, first.pending, now);
    expect(await repo.tasks.get(task.id)).toBeUndefined();
  });
  it('записывает оценку настроения через moodEntries', async () => {
    await executeCommand(parseCommand('настроение 5 стресс 1 спокойно', now), repo, null, now);
    expect(await repo.moodEntries.get('2026-12-02')).toEqual({
      date: '2026-12-02', mood: 5, stress: 1, note: 'спокойно',
    });
  });
});

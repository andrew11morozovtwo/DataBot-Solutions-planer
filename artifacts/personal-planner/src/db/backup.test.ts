import { afterEach, describe, expect, it } from 'vitest';
import type { ChatMessage, MoodEntry, Project, RecurrenceRule, Reminder, Task } from '../domain/models';
import { PlannerDatabase } from './database';
import { createPlannerBackup, parsePlannerBackup, restorePlannerBackup } from './backup';

const databases: PlannerDatabase[] = [];

async function openedDatabase(): Promise<PlannerDatabase> {
  const database = new PlannerDatabase(`backup-${crypto.randomUUID()}`);
  databases.push(database);
  await database.open();
  return database;
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.delete()));
});

describe('резервная копия планировщика', () => {
  it('экспортирует и восстанавливает все восемь таблиц, заменяя текущие записи', async () => {
    const source = await openedDatabase();
    const target = await openedDatabase();
    const project: Project = {
      id: 'project-1', title: 'Переезд', description: 'Подготовить вещи',
      deadline: '2026-12-10', status: 'in_progress',
    };
    const rule: RecurrenceRule = {
      id: 'series-1', frequency: 'weekly', daysOfWeek: [1, 3], interval: 1,
      endType: 'never', endDate: null, count: null, startDate: '2026-12-01',
      excludedDates: [],
    };
    const task: Task = {
      id: 'task-1', title: 'Собрать коробки', description: '',
      dueDate: '2026-12-02', dueTime: '12:00', priority: 'high',
      categoryId: 'work', status: 'new', projectId: project.id, recurrenceId: rule.id,
      completedAt: null, createdAt: '2026-12-01T10:00:00+03:00', occurrenceDate: '2026-12-02',
    };
    rule.template = { ...task, status: 'new', completedAt: null };
    const reminder: Reminder = {
      id: 'reminder-1', taskId: task.id, remindAt: '2026-12-02T11:50:00+03:00',
      offsetMinutes: 10, fired: false,
    };
    const mood: MoodEntry = { date: '2026-12-02', mood: 4, stress: 2, note: 'Спокойный день' };
    const message: ChatMessage = {
      id: 'message-1', role: 'user', text: 'Что на сегодня?',
      createdAt: '2026-12-02T09:00:00+03:00',
    };
    await source.projects.put(project);
    await source.recurrenceRules.put(rule);
    await source.tasks.put(task);
    await source.reminders.put(reminder);
    await source.moodEntries.put(mood);
    await source.chatMessages.put(message);
    await source.settings.update('app', { theme: 'dark', voiceEnabled: true });

    await target.tasks.put({ ...task, id: 'old-task', projectId: null, recurrenceId: null, categoryId: null });
    const backup = await createPlannerBackup(source, new Date('2026-12-02T10:00:00.000Z'));
    await restorePlannerBackup(target, backup);

    expect(await target.tasks.toArray()).toEqual([task]);
    expect(await target.recurrenceRules.toArray()).toEqual([rule]);
    expect(await target.categories.toArray()).toEqual(await source.categories.toArray());
    expect(await target.projects.toArray()).toEqual([project]);
    expect(await target.reminders.toArray()).toEqual([reminder]);
    expect(await target.moodEntries.toArray()).toEqual([mood]);
    expect(await target.chatMessages.toArray()).toEqual([message]);
    expect(await target.settings.toArray()).toEqual(await source.settings.toArray());
  });

  it('отклоняет повреждённый JSON и неизвестную версию до восстановления', () => {
    expect(() => parsePlannerBackup('{')).toThrow('корректным JSON');
    expect(() => parsePlannerBackup(JSON.stringify({
      format: 'databot-personal-planner-backup',
      schemaVersion: 99,
      exportedAt: '2026-12-02T10:00:00.000Z',
      data: {},
    }))).toThrow('не прошла проверку');
  });

  it('отклоняет ссылку на отсутствующую задачу в напоминании', async () => {
    const database = await openedDatabase();
    const backup = await createPlannerBackup(database);
    backup.data.reminders.push({
      id: 'orphan-reminder', taskId: 'missing-task', remindAt: '2026-12-02T10:00:00Z',
      offsetMinutes: 0, fired: false,
    });
    expect(() => parsePlannerBackup(JSON.stringify(backup))).toThrow('Задача напоминания отсутствует');
  });

  it('не затрагивает существующие данные, если копия не прошла проверку', async () => {
    const database = await openedDatabase();
    const task: Task = {
      id: 'keep-me', title: 'Оставить как есть', description: '', dueDate: null,
      dueTime: null, priority: 'medium', categoryId: null, status: 'new',
      projectId: null, recurrenceId: null, completedAt: null,
      createdAt: '2026-12-02T10:00:00+03:00',
    };
    await database.tasks.put(task);
    await expect(restorePlannerBackup(database, { unexpected: true })).rejects.toThrow('не прошла проверку');
    expect(await database.tasks.toArray()).toEqual([task]);
  });
});

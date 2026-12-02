import { liveQuery, type Table } from 'dexie';
import type { Category, MoodEntry, Project, RecurrenceRule, Settings, Task } from '../domain/models';
import { defaultSettings, PlannerDatabase } from './database';
import { localISOTimestamp } from '../domain/dates';
import { dateObject, validateRecurrence, validateTask, type RecurrenceInput, type TaskInput } from '../domain/planning';
import { firstRecurrenceDate, recurrenceDates } from '../domain/recurrence';
import { reminderTimestamp, type ReminderInput } from '../domain/reminders';

function entityRepository<T extends { id: string }>(table: Table<T, string>) {
  return {
    list: (): Promise<T[]> => table.toArray(),
    get: (id: string): Promise<T | undefined> => table.get(id),
    create: async (item: T): Promise<T> => { await table.add(item); return item; },
    save: async (item: T): Promise<T> => { await table.put(item); return item; },
    remove: async (id: string): Promise<void> => { await table.delete(id); },
  };
}

/** Единственная точка доступа приложения к IndexedDB. Ошибки не скрываются. */
export function createRepository(database: PlannerDatabase) {
  async function validateReferences(input: TaskInput): Promise<TaskInput> {
    const task = validateTask(input);
    if (task.categoryId && !await database.categories.get(task.categoryId)) throw new Error('Категория больше не существует. Выберите другую.');
    if (task.projectId && !await database.projects.get(task.projectId)) throw new Error('Проект больше не существует. Выберите другой.');
    return task;
  }

  async function writeTask(id: string | null, input: TaskInput, recurrence?: RecurrenceInput, reminder?: ReminderInput | null): Promise<Task> {
    return database.transaction('rw', [database.tasks, database.recurrenceRules, database.categories, database.projects, database.reminders], async () => {
      const clean = await validateReferences(input);
      const previous = id ? await database.tasks.get(id) : undefined;
      if (id && !previous) throw new Error('Задача уже удалена. Обновите список.');
      if (previous?.recurrenceId && recurrence) throw new Error('Изменять повтор всей серии через один экземпляр нельзя.');
      const now = localISOTimestamp();
      let task: Task = {
        ...previous, ...clean, id: id ?? crypto.randomUUID(),
        recurrenceId: previous?.recurrenceId ?? null,
        createdAt: previous?.createdAt ?? now,
        completedAt: clean.status === 'done' ? previous?.completedAt ?? now : null,
      };
      if (recurrence) {
        if (!clean.dueDate) throw new Error('Для повторяющейся задачи укажите дату начала.');
        const rule: RecurrenceRule = {
          ...validateRecurrence(recurrence, clean.dueDate), id: crypto.randomUUID(),
          startDate: clean.dueDate, excludedDates: [],
        };
        const firstDate = firstRecurrenceDate(rule);
        task = { ...task, id: id ?? `${rule.id}:${firstDate}`, dueDate: firstDate, recurrenceId: rule.id, occurrenceDate: firstDate };
        rule.template = { ...task, status: 'new', completedAt: null };
        await database.recurrenceRules.add(rule);
      }
      await database.tasks.put(task);
      if (reminder !== undefined) {
        await database.reminders.where('taskId').equals(task.id).delete();
        if (reminder && task.status !== 'done') {
          await database.reminders.put({
            id: crypto.randomUUID(),
            taskId: task.id,
            remindAt: reminderTimestamp(task, reminder),
            offsetMinutes: reminder.offsetMinutes,
            fired: false,
          });
        }
      }
      return task;
    });
  }

  function validateCategory(category: Category): Category {
    if (!category.name.trim()) throw new Error('Введите название категории.');
    if (!/^#[0-9a-f]{6}$/i.test(category.color)) throw new Error('Выберите цвет категории.');
    return { ...category, name: category.name.trim() };
  }
  function validateProject(project: Project): Project {
    if (!project.title.trim()) throw new Error('Введите название проекта.');
    if (project.deadline) dateObject(project.deadline);
    if (!['new', 'in_progress', 'done', 'postponed'].includes(project.status)) throw new Error('Выберите статус проекта.');
    return { ...project, title: project.title.trim(), description: project.description.trim() };
  }
  return {
    initialize: async (): Promise<void> => { await database.open(); },
    subscribe: (listener: () => void): (() => void) => {
      // liveQuery отслеживает также изменения IndexedDB из других вкладок.
      const subscription = liveQuery(() => Promise.all([
        database.tasks.toArray(), database.recurrenceRules.toArray(),
        database.categories.toArray(), database.projects.toArray(), database.settings.toArray(),
        database.moodEntries.toArray(),
      ])).subscribe({ next: () => listener(), error: () => listener() });
      return () => subscription.unsubscribe();
    },
    tasks: {
      ...entityRepository(database.tasks),
      add: (input: TaskInput, recurrence?: RecurrenceInput, reminder?: ReminderInput | null): Promise<Task> => writeTask(null, input, recurrence, reminder),
      edit: (id: string, input: TaskInput, recurrence?: RecurrenceInput, reminder?: ReminderInput | null): Promise<Task> => writeTask(id, input, recurrence, reminder),
      toggleDone: async (id: string): Promise<Task> =>
        database.transaction('rw', database.tasks, database.reminders, async () => {
          const task = await database.tasks.get(id);
          if (!task) throw new Error('Задача уже удалена.');
          if (task.status !== 'done') await database.reminders.where('taskId').equals(id).delete();
          const next: Task = {
            ...task, status: task.status === 'done' ? 'new' : 'done',
            completedAt: task.status === 'done' ? null : localISOTimestamp(),
          };
          await database.tasks.put(next);
          return next;
        }),
      ensureRange: async (from: string, to: string): Promise<void> => {
        dateObject(from); dateObject(to);
        if (from > to) throw new Error('Начало диапазона должно быть не позже окончания.');
        await database.transaction('rw', database.tasks, database.recurrenceRules, async () => {
          const rules = await database.recurrenceRules.toArray();
          const existing = await database.tasks.toArray();
          const keys = new Set(existing.filter(task => task.recurrenceId).map(task => `${task.recurrenceId}:${task.occurrenceDate ?? task.dueDate}`));
          const additions: Task[] = [];
          for (const rule of rules) {
            if (!rule.template || !rule.startDate) continue;
            const dates = recurrenceDates(rule, from, to, 10001);
            if (dates.length > 10000) throw new Error('Диапазон содержит больше 10000 повторений. Выберите меньший период.');
            for (const date of dates) {
              const key = `${rule.id}:${date}`;
              if (keys.has(key)) continue;
              additions.push({ ...rule.template, id: key, dueDate: date, occurrenceDate: date, recurrenceId: rule.id, status: 'new', completedAt: null });
              keys.add(key);
            }
          }
          if (additions.length > 10000) throw new Error('За один раз можно создать не более 10000 экземпляров. Сократите диапазон.');
          if (additions.length) await database.tasks.bulkAdd(additions);
        });
      },
      remove: async (id: string): Promise<void> => {
        await database.transaction('rw', database.tasks, database.reminders, database.recurrenceRules, async () => {
          const task = await database.tasks.get(id);
          if (task?.recurrenceId) {
            const rule = await database.recurrenceRules.get(task.recurrenceId);
            const date = task.occurrenceDate ?? task.dueDate;
            if (rule && date) {
              await database.recurrenceRules.put({ ...rule, excludedDates: [...new Set([...(rule.excludedDates ?? []), date])] });
            }
          }
          await database.reminders.where('taskId').equals(id).delete();
          await database.tasks.delete(id);
        });
      },
    },
    recurrenceRules: entityRepository(database.recurrenceRules),
    categories: {
      ...entityRepository(database.categories),
      create: async (category: Category): Promise<Category> => {
        const clean = validateCategory(category);
        await database.categories.add(clean); return clean;
      },
      save: async (category: Category): Promise<Category> => {
        const clean = validateCategory(category);
        await database.transaction('rw', database.categories, async () => {
          if (!await database.categories.get(clean.id)) throw new Error('Категория уже удалена.');
          await database.categories.put(clean);
        });
        return clean;
      },
      remove: async (id: string): Promise<void> => {
        await database.transaction('rw', database.categories, database.tasks, database.recurrenceRules, database.settings, async () => {
          await database.tasks.where('categoryId').equals(id).modify({ categoryId: null });
          const rules = await database.recurrenceRules.toArray();
          for (const rule of rules) {
            if (rule.template?.categoryId === id) await database.recurrenceRules.put({ ...rule, template: { ...rule.template, categoryId: null } });
          }
          const settings = await database.settings.get('app');
          if (settings?.taskFilters?.categoryId === id) {
            await database.settings.put({ ...settings, taskFilters: { ...settings.taskFilters, categoryId: '' } });
          }
          await database.categories.delete(id);
        });
      },
    },
    projects: {
      ...entityRepository(database.projects),
      create: async (project: Project): Promise<Project> => {
        const clean = validateProject(project);
        await database.projects.add(clean); return clean;
      },
      save: async (project: Project): Promise<Project> => {
        const clean = validateProject(project);
        await database.transaction('rw', database.projects, async () => {
          if (!await database.projects.get(clean.id)) throw new Error('Проект уже удалён.');
          await database.projects.put(clean);
        });
        return clean;
      },
      remove: async (id: string): Promise<void> => {
        await database.transaction('rw', database.projects, database.tasks, database.recurrenceRules, database.settings, async () => {
          await database.tasks.where('projectId').equals(id).modify({ projectId: null });
          const rules = await database.recurrenceRules.toArray();
          for (const rule of rules) {
            if (rule.template?.projectId === id) await database.recurrenceRules.put({ ...rule, template: { ...rule.template, projectId: null } });
          }
          const settings = await database.settings.get('app');
          if (settings?.taskFilters?.projectId === id) {
            await database.settings.put({ ...settings, taskFilters: { ...settings.taskFilters, projectId: '' } });
          }
          await database.projects.delete(id);
        });
      },
    },
    reminders: {
      ...entityRepository(database.reminders),
      forTask: async (taskId: string) => database.reminders.where('taskId').equals(taskId).first(),
      pending: async () => (await database.reminders.toArray()).filter((item) => !item.fired),
      missed: async () => (await database.reminders.toArray()).filter((item) => item.fired),
      markFired: async (ids: string[]): Promise<void> => {
        await database.transaction('rw', database.reminders, async () => {
          for (const id of ids) {
            const reminder = await database.reminders.get(id);
            if (reminder) await database.reminders.put({ ...reminder, fired: true });
          }
        });
      },
      dismiss: async (id: string): Promise<void> => { await database.reminders.delete(id); },
      snooze: async (id: string, minutes = 10): Promise<void> => {
        if (!Number.isInteger(minutes) || minutes < 1) throw new Error('Отложить можно минимум на одну минуту.');
        const reminder = await database.reminders.get(id);
        if (!reminder) return;
        await database.reminders.put({
          ...reminder,
          remindAt: localISOTimestamp(new Date(Date.now() + minutes * 60_000)),
          fired: false,
        });
      },
    },
    chatMessages: entityRepository(database.chatMessages),
    moodEntries: {
      list: (): Promise<MoodEntry[]> => database.moodEntries.toArray(),
      get: (date: string): Promise<MoodEntry | undefined> => database.moodEntries.get(date),
      save: async (entry: MoodEntry): Promise<MoodEntry> => {
        await database.moodEntries.put(entry); return entry;
      },
      remove: async (date: string): Promise<void> => { await database.moodEntries.delete(date); },
    },
    settings: {
      get: async (): Promise<Settings> => {
        const settings = await database.settings.get('app');
        if (!settings) throw new Error('Настройки не найдены в локальном хранилище.');
        return settings;
      },
      patch: async (patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> =>
        database.transaction('rw', database.settings, async () => {
          const current = await database.settings.get('app');
          const next: Settings = { ...defaultSettings, ...current, ...patch, id: 'app' };
          await database.settings.put(next);
          return next;
        }),
    },
  };
}

export const plannerDatabase = new PlannerDatabase();
export const repository = createRepository(plannerDatabase);

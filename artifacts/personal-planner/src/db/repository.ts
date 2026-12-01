import type { Table } from 'dexie';
import type { MoodEntry, Settings } from '../domain/models';
import { defaultSettings, PlannerDatabase } from './database';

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
  return {
    initialize: async (): Promise<void> => { await database.open(); },
    tasks: {
      ...entityRepository(database.tasks),
      remove: async (id: string): Promise<void> => {
        await database.transaction('rw', database.tasks, database.reminders, async () => {
          await database.reminders.where('taskId').equals(id).delete();
          await database.tasks.delete(id);
        });
      },
    },
    recurrenceRules: entityRepository(database.recurrenceRules),
    categories: {
      ...entityRepository(database.categories),
      remove: async (id: string): Promise<void> => {
        await database.transaction('rw', database.categories, database.tasks, async () => {
          await database.tasks.where('categoryId').equals(id).modify({ categoryId: null });
          await database.categories.delete(id);
        });
      },
    },
    projects: {
      ...entityRepository(database.projects),
      remove: async (id: string): Promise<void> => {
        await database.transaction('rw', database.projects, database.tasks, async () => {
          await database.tasks.where('projectId').equals(id).modify({ projectId: null });
          await database.projects.delete(id);
        });
      },
    },
    reminders: entityRepository(database.reminders),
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

export const repository = createRepository(new PlannerDatabase());

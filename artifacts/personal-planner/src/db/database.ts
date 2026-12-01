import Dexie, { type Table } from 'dexie';
import type { Category, ChatMessage, MoodEntry, Project, RecurrenceRule, Reminder, Settings, Task } from '../domain/models';

export const initialCategories: Category[] = [
  { id: 'work', name: 'Работа', color: '#326A9E' },
  { id: 'home', name: 'Дом', color: '#1F7A63' },
  { id: 'study', name: 'Учёба', color: '#805AA3' },
  { id: 'health', name: 'Здоровье', color: '#AD6633' },
  { id: 'personal', name: 'Личное', color: '#B3403D' },
];

export const defaultSettings: Settings = {
  id: 'app', theme: 'system',
  voiceEnabled: false, voiceVolume: 1, voiceRate: 1, voiceURI: null,
  notificationsEnabled: false, executeImmediately: false,
  moodReminderTime: null, onboardingCompleted: false,
};

export class PlannerDatabase extends Dexie {
  tasks!: Table<Task, string>;
  recurrenceRules!: Table<RecurrenceRule, string>;
  categories!: Table<Category, string>;
  projects!: Table<Project, string>;
  reminders!: Table<Reminder, string>;
  moodEntries!: Table<MoodEntry, string>;
  chatMessages!: Table<ChatMessage, string>;
  settings!: Table<Settings, string>;

  constructor(name = 'databot-personal-planner') {
    super(name);
    this.version(1).stores({
      tasks: 'id, title, dueDate, priority, categoryId, status, projectId, recurrenceId, completedAt, createdAt',
      recurrenceRules: 'id, frequency',
      categories: 'id, name',
      projects: 'id, status, deadline',
      reminders: 'id, taskId, remindAt',
      moodEntries: 'date',
      chatMessages: 'id, createdAt',
      settings: 'id',
    });
    this.on('populate', async () => {
      await this.categories.bulkAdd(initialCategories);
      await this.settings.add(defaultSettings);
    });
  }
}

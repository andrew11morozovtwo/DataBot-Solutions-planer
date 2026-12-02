import { z } from 'zod';
import type { PlannerDatabase } from './database';
import { dateObject, validateRecurrence } from '../domain/planning';

export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const id = z.string().min(1).max(512);
const date = z.string().refine((value) => {
  try {
    dateObject(value);
    return true;
  } catch {
    return false;
  }
}, 'Ожидается существующая дата в формате ГГГГ-ММ-ДД.');
const dateOrEmpty = z.union([z.literal(''), date]);
const dateTime = z.string().refine((value) => Number.isFinite(Date.parse(value)), 'Некорректная дата и время.');
const taskStatus = z.enum(['new', 'in_progress', 'done', 'postponed']);
const priority = z.enum(['low', 'medium', 'high']);

const taskSchema = z.object({
  id,
  title: z.string().min(1).max(2000),
  description: z.string().max(100_000),
  dueDate: date.nullable(),
  dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  priority,
  categoryId: id.nullable(),
  status: taskStatus,
  projectId: id.nullable(),
  recurrenceId: id.nullable(),
  completedAt: dateTime.nullable(),
  createdAt: dateTime,
  occurrenceDate: date.optional(),
}).strict().superRefine((task, context) => {
  if (!task.title.trim()) context.addIssue({ code: 'custom', path: ['title'], message: 'Название задачи не может быть пустым.' });
  if (task.dueTime && !task.dueDate) context.addIssue({ code: 'custom', path: ['dueTime'], message: 'Время задачи требует дату.' });
});

const recurrenceSchema = z.object({
  id,
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  daysOfWeek: z.array(z.number().int().min(1).max(7)),
  interval: z.number().int().min(1).max(365),
  endType: z.enum(['never', 'date', 'count']),
  endDate: date.nullable(),
  count: z.number().int().min(1).max(10_000).nullable(),
  startDate: date.optional(),
  template: taskSchema.optional(),
  excludedDates: z.array(date).optional(),
}).strict().superRefine((rule, context) => {
  if (!rule.startDate) return;
  try {
    validateRecurrence(rule, rule.startDate);
  } catch (error) {
    context.addIssue({
      code: 'custom',
      path: ['startDate'],
      message: error instanceof Error ? error.message : 'Правило повтора некорректно.',
    });
  }
});

const categorySchema = z.object({
  id,
  name: z.string().min(1).max(2000).refine((value) => !!value.trim(), 'Название категории не может быть пустым.'),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
}).strict();

const projectSchema = z.object({
  id,
  title: z.string().min(1).max(2000).refine((value) => !!value.trim(), 'Название проекта не может быть пустым.'),
  description: z.string().max(100_000),
  deadline: date.nullable(),
  status: taskStatus,
}).strict();

const reminderSchema = z.object({
  id,
  taskId: id,
  remindAt: dateTime,
  offsetMinutes: z.number().int().min(0).max(525_600),
  fired: z.boolean(),
}).strict();

const rating = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
const moodEntrySchema = z.object({
  date,
  mood: rating,
  stress: rating,
  note: z.string().max(100_000),
}).strict();

const chatMessageSchema = z.object({
  id,
  role: z.enum(['user', 'bot']),
  text: z.string().max(100_000),
  createdAt: dateTime,
}).strict();

const taskFiltersSchema = z.object({
  search: z.string(),
  status: z.union([z.literal(''), taskStatus]),
  priority: z.union([z.literal(''), priority]),
  categoryId: z.string(),
  projectId: z.string(),
  from: dateOrEmpty,
  to: dateOrEmpty,
}).strict();

const settingsSchema = z.object({
  id: z.literal('app'),
  theme: z.enum(['light', 'dark', 'system']),
  voiceEnabled: z.boolean(),
  voiceVolume: z.number().min(0).max(1),
  voiceRate: z.number().min(0.5).max(2),
  voiceURI: z.string().nullable(),
  notificationsEnabled: z.boolean(),
  executeImmediately: z.boolean(),
  moodReminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  onboardingCompleted: z.boolean(),
  taskFilters: taskFiltersSchema.optional(),
}).strict();

function uniqueByKey<T>(
  records: T[],
  keyOf: (record: T) => string,
  table: string,
  context: z.RefinementCtx,
) {
  const seen = new Set<string>();
  records.forEach((record, index) => {
    const key = keyOf(record);
    if (seen.has(key)) {
      context.addIssue({
        code: 'custom',
        path: [table, index],
        message: `Повторяется ключ «${key}».`,
      });
    }
    seen.add(key);
  });
}

const dataSchema = z.object({
  tasks: z.array(taskSchema),
  recurrenceRules: z.array(recurrenceSchema),
  categories: z.array(categorySchema),
  projects: z.array(projectSchema),
  reminders: z.array(reminderSchema),
  moodEntries: z.array(moodEntrySchema),
  chatMessages: z.array(chatMessageSchema),
  settings: z.array(settingsSchema).length(1),
}).strict().superRefine((data, context) => {
  uniqueByKey(data.tasks, (item) => item.id, 'tasks', context);
  uniqueByKey(data.recurrenceRules, (item) => item.id, 'recurrenceRules', context);
  uniqueByKey(data.categories, (item) => item.id, 'categories', context);
  uniqueByKey(data.projects, (item) => item.id, 'projects', context);
  uniqueByKey(data.reminders, (item) => item.id, 'reminders', context);
  uniqueByKey(data.moodEntries, (item) => item.date, 'moodEntries', context);
  uniqueByKey(data.chatMessages, (item) => item.id, 'chatMessages', context);

  const taskIds = new Set(data.tasks.map((item) => item.id));
  const categoryIds = new Set(data.categories.map((item) => item.id));
  const projectIds = new Set(data.projects.map((item) => item.id));
  const recurrenceIds = new Set(data.recurrenceRules.map((item) => item.id));
  data.tasks.forEach((task, index) => {
    if (task.categoryId && !categoryIds.has(task.categoryId)) {
      context.addIssue({ code: 'custom', path: ['tasks', index, 'categoryId'], message: 'Категория задачи отсутствует в копии.' });
    }
    if (task.projectId && !projectIds.has(task.projectId)) {
      context.addIssue({ code: 'custom', path: ['tasks', index, 'projectId'], message: 'Проект задачи отсутствует в копии.' });
    }
    if (task.recurrenceId && !recurrenceIds.has(task.recurrenceId)) {
      context.addIssue({ code: 'custom', path: ['tasks', index, 'recurrenceId'], message: 'Правило повтора задачи отсутствует в копии.' });
    }
  });
  data.reminders.forEach((reminder, index) => {
    if (!taskIds.has(reminder.taskId)) {
      context.addIssue({ code: 'custom', path: ['reminders', index, 'taskId'], message: 'Задача напоминания отсутствует в копии.' });
    }
  });
  data.recurrenceRules.forEach((rule, index) => {
    const template = rule.template;
    if (!template) return;
    if (template.categoryId && !categoryIds.has(template.categoryId)) {
      context.addIssue({ code: 'custom', path: ['recurrenceRules', index, 'template', 'categoryId'], message: 'Категория повтора отсутствует в копии.' });
    }
    if (template.projectId && !projectIds.has(template.projectId)) {
      context.addIssue({ code: 'custom', path: ['recurrenceRules', index, 'template', 'projectId'], message: 'Проект повтора отсутствует в копии.' });
    }
  });
});

const backupSchema = z.object({
  format: z.literal('databot-personal-planner-backup'),
  schemaVersion: z.literal(1),
  exportedAt: dateTime,
  data: dataSchema,
}).strict();

export type PlannerBackup = z.infer<typeof backupSchema>;
export type PlannerBackupData = z.infer<typeof dataSchema>;

export function validatePlannerBackup(value: unknown): PlannerBackup {
  const result = backupSchema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    const location = first?.path.map(String).join('.');
    throw new Error(`Резервная копия не прошла проверку${location ? ` (${location})` : ''}: ${first?.message ?? 'неверный формат'}`);
  }
  return result.data;
}

export function parsePlannerBackup(text: string): PlannerBackup {
  if (text.length > MAX_BACKUP_BYTES) throw new Error('Файл резервной копии слишком большой (максимум 50 МБ).');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Файл не является корректным JSON.');
  }
  return validatePlannerBackup(parsed);
}

export async function createPlannerBackup(
  database: PlannerDatabase,
  exportedAt = new Date(),
): Promise<PlannerBackup> {
  const [tasks, recurrenceRules, categories, projects, reminders, moodEntries, chatMessages, settings] = await Promise.all([
    database.tasks.toArray(),
    database.recurrenceRules.toArray(),
    database.categories.toArray(),
    database.projects.toArray(),
    database.reminders.toArray(),
    database.moodEntries.toArray(),
    database.chatMessages.toArray(),
    database.settings.toArray(),
  ]);
  return validatePlannerBackup({
    format: 'databot-personal-planner-backup',
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    data: { tasks, recurrenceRules, categories, projects, reminders, moodEntries, chatMessages, settings },
  });
}

export async function restorePlannerBackup(database: PlannerDatabase, input: unknown): Promise<void> {
  const { data } = validatePlannerBackup(input);
  await database.transaction(
    'rw',
    [
      database.tasks,
      database.recurrenceRules,
      database.categories,
      database.projects,
      database.reminders,
      database.moodEntries,
      database.chatMessages,
      database.settings,
    ],
    async () => {
      await database.tasks.clear();
      await database.recurrenceRules.clear();
      await database.categories.clear();
      await database.projects.clear();
      await database.reminders.clear();
      await database.moodEntries.clear();
      await database.chatMessages.clear();
      await database.settings.clear();

      if (data.tasks.length) await database.tasks.bulkPut(data.tasks);
      if (data.recurrenceRules.length) await database.recurrenceRules.bulkPut(data.recurrenceRules);
      if (data.categories.length) await database.categories.bulkPut(data.categories);
      if (data.projects.length) await database.projects.bulkPut(data.projects);
      if (data.reminders.length) await database.reminders.bulkPut(data.reminders);
      if (data.moodEntries.length) await database.moodEntries.bulkPut(data.moodEntries);
      if (data.chatMessages.length) await database.chatMessages.bulkPut(data.chatMessages);
      await database.settings.bulkPut(data.settings);
    },
  );
}

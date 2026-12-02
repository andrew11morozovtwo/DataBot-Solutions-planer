import { localISODate } from '../domain/dates';
import type { Category, MoodEntry, Task } from '../domain/models';
import type { RecurrenceInput, TaskInput } from '../domain/planning';
import { normalizeCommand } from './parser';
import type { Command, Mutation, Priority } from './commands';

export interface BotRepository {
  tasks: {
    list(): Promise<Task[]>;
    add(input: TaskInput, recurrence?: RecurrenceInput): Promise<Task>;
    edit(id: string, input: TaskInput): Promise<Task>;
    toggleDone(id: string): Promise<Task>;
    remove(id: string): Promise<void>;
  };
  categories: { list(): Promise<Category[]> };
  moodEntries: { save(entry: MoodEntry): Promise<MoodEntry> };
}

export type PendingAction =
  | { type: 'chooseTask'; mutation: Mutation; candidates: Task[] }
  | { type: 'confirmDelete'; task: Task };

export interface ExecutionResult {
  reply: string;
  pending: PendingAction | null;
}

const EMPTY: ExecutionResult = { reply: '', pending: null };
const UNKNOWN_REPLY = 'Я Вас не понял. Напишите «помощь», чтобы увидеть команды';
const PRIORITY_LABEL: Record<Priority, string> = { high: 'высокий', medium: 'средний', low: 'низкий' };

function taskInput(task: Task, changes: Partial<TaskInput> = {}): TaskInput {
  return {
    title: task.title, description: task.description, dueDate: task.dueDate, dueTime: task.dueTime,
    priority: task.priority, categoryId: task.categoryId, status: task.status, projectId: task.projectId,
    ...changes,
  };
}

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) =>
    (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31') ||
    (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
    a.title.localeCompare(b.title, 'ru-RU'),
  );
}

function findMatches(tasks: Task[], query: string): Task[] {
  const needle = normalizeCommand(query);
  return sortTasks(tasks.filter((task) =>
    normalizeCommand(`${task.title} ${task.description}`).includes(needle),
  ));
}

function titleList(tasks: Task[]): string {
  const shown = tasks.slice(0, 15).map((task, index) =>
    `${index + 1}. ${task.title}${task.dueTime ? ` — ${task.dueTime}` : ''}${task.status === 'done' ? ' ✓' : ''}`,
  );
  if (tasks.length > 15) shown.push(`…и ещё ${tasks.length - 15}`);
  return shown.join('\n');
}

function choiceResult(mutation: Mutation, candidates: Task[]): ExecutionResult {
  const choices = candidates.slice(0, 15);
  return {
    reply: `Нашёл несколько задач. Ответьте номером нужной:\n${titleList(choices)}${candidates.length > choices.length ? '\nДля остальных уточните название.' : ''}`,
    pending: { type: 'chooseTask', mutation, candidates: choices },
  };
}

function confirmDelete(task: Task): ExecutionResult {
  return {
    reply: `Удалить задачу «${task.title}»? Ответьте «да» или «нет».`,
    pending: { type: 'confirmDelete', task },
  };
}

function formatDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

function helpText(): string {
  return [
    'Я понимаю такие команды:',
    '• Добавить: «добавь задачу Позвонить завтра в 10:00»',
    '• Повтор: «напомни пить воду каждый день» или «по понедельникам»',
    '• Удалить: «удали задачу Позвонить» — перед удалением я спрошу подтверждение.',
    '• Изменить: «переименуй Позвонить в Позвонить врачу», «перенеси Позвонить на завтра», «поставь высокий приоритет задаче Позвонить».',
    '• Выполнить: «отметь выполненной Позвонить».',
    '• Списки: «что у меня на сегодня», «покажи задачи на завтра», «покажи просроченные», «найди Позвонить».',
    '• Состояние: «настроение 4 стресс 2 заметка».',
    '• Нагрузка: «как мне сегодня с нагрузкой».',
  ].join('\n');
}

async function applyMutation(mutation: Mutation, task: Task, repository: BotRepository): Promise<ExecutionResult> {
  if (mutation.type === 'delete') return confirmDelete(task);
  if (mutation.type === 'complete') {
    if (task.status === 'done') return { ...EMPTY, reply: `Задача «${task.title}» уже выполнена.` };
    await repository.tasks.toggleDone(task.id);
    return { ...EMPTY, reply: `Отметил задачу «${task.title}» выполненной.` };
  }
  if (mutation.type === 'rename') {
    await repository.tasks.edit(task.id, taskInput(task, { title: mutation.title }));
    return { ...EMPTY, reply: `Переименовал задачу в «${mutation.title}».` };
  }
  if (mutation.type === 'priority') {
    await repository.tasks.edit(task.id, taskInput(task, { priority: mutation.priority }));
    return { ...EMPTY, reply: `Для задачи «${task.title}» установлен ${PRIORITY_LABEL[mutation.priority]} приоритет.` };
  }
  await repository.tasks.edit(task.id, taskInput(task, {
    dueDate: mutation.schedule.dueDate,
    dueTime: mutation.schedule.dueTime ?? task.dueTime,
  }));
  return {
    ...EMPTY,
    reply: `Перенёс задачу «${task.title}» на ${formatDate(mutation.schedule.dueDate!)}${mutation.schedule.dueTime ? `, ${mutation.schedule.dueTime}` : ''}.`,
  };
}

async function runMutation(mutation: Mutation, repository: BotRepository): Promise<ExecutionResult> {
  const candidates = findMatches(await repository.tasks.list(), mutation.query);
  if (!candidates.length) return { ...EMPTY, reply: `Не нашёл задачу «${mutation.query}».` };
  if (candidates.length > 1) return choiceResult(mutation, candidates);
  return applyMutation(mutation, candidates[0]!, repository);
}

export async function executeCommand(
  command: Command,
  repository: BotRepository,
  pending: PendingAction | null = null,
  now = new Date(),
): Promise<ExecutionResult> {
  try {
    if (pending?.type === 'confirmDelete') {
      if (command.type === 'confirm') {
        await repository.tasks.remove(pending.task.id);
        return { ...EMPTY, reply: `Удалил задачу «${pending.task.title}».` };
      }
      if (command.type === 'cancel') return { ...EMPTY, reply: `Не удалял задачу «${pending.task.title}».` };
      if (command.type === 'unknown') return { ...EMPTY, reply: 'Ответьте «да» для удаления или «нет» для отмены.' };
    }

    if (pending?.type === 'chooseTask') {
      if (command.type === 'cancel') return { ...EMPTY, reply: 'Хорошо, отменил выбор задачи.' };
      if (command.type === 'selectTask') {
        const task = pending.candidates[command.index - 1];
        if (!task) return { ...EMPTY, reply: `Укажите номер от 1 до ${pending.candidates.length}.`, pending };
        return applyMutation(pending.mutation, task, repository);
      }
      if (command.type === 'confirm') return { ...EMPTY, reply: 'Сначала выберите задачу по номеру.', pending };
    }

    if (command.type === 'unknown') return { ...EMPTY, reply: UNKNOWN_REPLY };
    if (command.type === 'confirm') return { ...EMPTY, reply: 'Сейчас нечего подтверждать.' };
    if (command.type === 'cancel') return { ...EMPTY, reply: 'Сейчас нечего отменять.' };
    if (command.type === 'selectTask') return { ...EMPTY, reply: 'Сначала выберите задачу из списка.' };
    if (command.type === 'help') return { ...EMPTY, reply: helpText() };
    if (command.type === 'mutation') return await runMutation(command.mutation, repository);

    if (command.type === 'addTask') {
      if (!command.title) return { ...EMPTY, reply: 'Напишите название задачи после слов «добавь задачу».' };
      const categories = await repository.categories.list();
      let categoryId: string | null = null;
      if (command.categoryName) {
        const category = categories.find((item) => normalizeCommand(item.name) === normalizeCommand(command.categoryName!));
        if (!category) {
          return {
            ...EMPTY,
            reply: `Не нашёл категорию «${command.categoryName}». Доступные категории: ${categories.map((item) => item.name).join(', ')}.`,
          };
        }
        categoryId = category.id;
      }
      let dueDate = command.schedule.dueDate;
      if (command.recurrence && !dueDate) dueDate = localISODate(now);
      const task = await repository.tasks.add({
        title: command.title, description: '', dueDate, dueTime: command.schedule.dueTime,
        priority: command.priority, categoryId, status: 'new', projectId: null,
      }, command.recurrence ?? undefined);
      return {
        ...EMPTY,
        reply: `Добавил задачу «${task.title}»${task.dueDate ? ` на ${formatDate(task.dueDate)}` : ''}${task.dueTime ? `, ${task.dueTime}` : ''}${command.recurrence ? ' с повтором' : ''}.`,
      };
    }

    if (command.type === 'showTasks') {
      const all = await repository.tasks.list();
      const today = localISODate(now);
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowISO = localISODate(tomorrow);
      let title: string;
      let tasks: Task[];
      if (command.view === 'today') {
        title = 'Задачи на сегодня';
        tasks = sortTasks(all.filter((task) => task.dueDate === today));
      } else if (command.view === 'tomorrow') {
        title = 'Задачи на завтра';
        tasks = sortTasks(all.filter((task) => task.dueDate === tomorrowISO));
      } else if (command.view === 'overdue') {
        title = 'Просроченные задачи';
        tasks = sortTasks(all.filter((task) => !!task.dueDate && task.dueDate < today && task.status !== 'done'));
      } else {
        title = `Результаты поиска «${command.query}»`;
        tasks = findMatches(all, command.query ?? '');
      }
      return { ...EMPTY, reply: tasks.length ? `${title}:\n${titleList(tasks)}` : `${title}: задач нет.` };
    }

    if (command.type === 'saveMood') {
      await repository.moodEntries.save({
        date: localISODate(now), mood: command.mood, stress: command.stress, note: command.note,
      });
      return { ...EMPTY, reply: 'Записал настроение и уровень стресса.' };
    }

    const all = await repository.tasks.list();
    const today = localISODate(now);
    const tasksToday = all.filter((task) => task.dueDate === today);
    const completed = tasksToday.filter((task) => task.status === 'done').length;
    const open = tasksToday.length - completed;
    return {
      ...EMPTY,
      reply: `На сегодня ${tasksToday.length} задач: ${open} ещё предстоит, ${completed} выполнено. Подробные рекомендации по нагрузке появятся на этапе 6.`,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ...EMPTY, reply: `Не удалось выполнить команду: ${detail}` };
  }
}

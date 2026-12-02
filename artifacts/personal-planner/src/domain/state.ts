import type { MoodEntry, Rating, Task } from './models';
import { addDays } from './planning';
import { localISODate } from './dates';

export interface StateTrendPoint {
  date: string;
  mood: Rating | null;
  completedTasks: number;
}

export interface DailyTaskSummary {
  openToday: number;
  overdue: number;
  completedToday: number;
}

function completedDate(task: Task): string | null {
  if (!task.completedAt) return null;
  const date = new Date(task.completedAt);
  return Number.isNaN(date.getTime()) ? null : localISODate(date);
}

export function buildStateTrend(
  entries: MoodEntry[],
  tasks: Task[],
  today: string,
  days = 14,
): StateTrendPoint[] {
  if (!Number.isInteger(days) || days < 1 || days > 90) {
    throw new Error('Для графика выберите от 1 до 90 дней.');
  }
  const firstDate = addDays(today, -(days - 1));
  const moodByDate = new Map(entries.map((entry) => [entry.date, entry.mood]));
  const completedByDate = new Map<string, number>();
  for (const task of tasks) {
    if (!task.completedAt || task.status !== 'done') continue;
    const date = completedDate(task);
    if (!date || date < firstDate || date > today) continue;
    completedByDate.set(date, (completedByDate.get(date) ?? 0) + 1);
  }
  return Array.from({ length: days }, (_, index) => {
    const date = addDays(firstDate, index);
    return {
      date,
      mood: moodByDate.get(date) ?? null,
      completedTasks: completedByDate.get(date) ?? 0,
    };
  });
}

export function summarizeTasks(tasks: Task[], today: string): DailyTaskSummary {
  let completedToday = 0;
  for (const task of tasks) {
    if (task.status === 'done' && completedDate(task) === today) completedToday += 1;
  }
  return {
    openToday: tasks.filter((task) => task.dueDate === today && task.status !== 'done').length,
    overdue: tasks.filter((task) => !!task.dueDate && task.dueDate < today && task.status !== 'done').length,
    completedToday,
  };
}

export function dailyRecommendation(entry: MoodEntry | null, summary: DailyTaskSummary): string {
  if ((entry && (entry.mood <= 2 || entry.stress >= 4))) {
    return `Сегодня вы отметили настроение ${entry.mood}/5 и стресс ${entry.stress}/5. Можно снизить план: выбрать одно обязательное дело, а остальное перенести.`;
  }
  if (summary.openToday >= 5 || summary.overdue >= 3) {
    const overdue = summary.overdue ? ` Ещё ${summary.overdue} просрочено.` : '';
    return `На сегодня осталось ${summary.openToday} задач. Выберите главное и разбейте крупное дело на небольшой шаг.${overdue}`;
  }
  if (!entry) {
    return 'Запишите настроение и стресс, чтобы получить рекомендацию с учётом вашей оценки дня.';
  }
  if (entry.mood >= 4 && entry.stress <= 2 && summary.openToday <= 3) {
    return 'По вашей оценке сегодня достаточно ресурса, а список небольшой. Оставьте немного времени про запас.';
  }
  return 'Выберите одну понятную задачу и начните с небольшого шага. Позже можно пересмотреть план.';
}

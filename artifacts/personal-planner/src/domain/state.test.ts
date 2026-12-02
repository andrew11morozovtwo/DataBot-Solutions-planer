import { describe, expect, it } from 'vitest';
import type { MoodEntry, Task } from './models';
import { buildStateTrend, dailyRecommendation, summarizeTasks } from './state';

function task(
  id: string,
  values: Partial<Task> = {},
): Task {
  return {
    id, title: id, description: '', dueDate: null, dueTime: null, priority: 'medium',
    categoryId: null, status: 'new', projectId: null, recurrenceId: null,
    completedAt: null, createdAt: '2026-12-01T09:00:00+03:00', ...values,
  };
}

const today = '2026-12-02';

describe('локальная сводка состояния', () => {
  it('строит 14 дней в хронологическом порядке с нулями для пустых дат', () => {
    const trend = buildStateTrend([], [], today);
    expect(trend).toHaveLength(14);
    expect(trend[0]).toMatchObject({ date: '2026-11-19', mood: null, completedTasks: 0 });
    expect(trend[13]).toMatchObject({ date: today, mood: null, completedTasks: 0 });
  });
  it('включает настроения и завершённые задачи в соответствующие дни', () => {
    const entries: MoodEntry[] = [{ date: today, mood: 4, stress: 2, note: '' }];
    const tasks = [
      task('done-a', { status: 'done', completedAt: '2026-12-02T15:00:00+03:00' }),
      task('done-b', { status: 'done', completedAt: '2026-12-02T16:00:00+03:00' }),
      task('open', { status: 'new', completedAt: '2026-12-02T17:00:00+03:00' }),
    ];
    expect(buildStateTrend(entries, tasks, today).at(-1)).toEqual({
      date: today, mood: 4, completedTasks: 2,
    });
  });
  it('не считает задачи без даты выполнения или с неверной датой', () => {
    const tasks = [
      task('no-date', { status: 'done' }),
      task('invalid-date', { status: 'done', completedAt: 'not-a-date' }),
    ];
    expect(buildStateTrend([], tasks, today).at(-1)?.completedTasks).toBe(0);
  });
  it('ограничивает график выбранным диапазоном и исключает будущие выполнения', () => {
    const tasks = [
      task('old', { status: 'done', completedAt: '2026-10-01T15:00:00+03:00' }),
      task('future', { status: 'done', completedAt: '2026-12-03T15:00:00+03:00' }),
    ];
    const trend = buildStateTrend([], tasks, today, 3);
    expect(trend.map((item) => item.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
    expect(trend.every((item) => item.completedTasks === 0)).toBe(true);
  });
  it.each([0, -1, 1.5, 91])('отклоняет диапазон %s дней', (days) => {
    expect(() => buildStateTrend([], [], today, days)).toThrow('от 1 до 90 дней');
  });
  it('считает незавершённые задачи на сегодня и просрочку', () => {
    const summary = summarizeTasks([
      task('today-a', { dueDate: today }),
      task('today-done', { dueDate: today, status: 'done', completedAt: '2026-12-02T15:00:00+03:00' }),
      task('overdue', { dueDate: '2026-12-01' }),
      task('overdue-done', { dueDate: '2026-12-01', status: 'done' }),
      task('no-date'),
    ], today);
    expect(summary).toEqual({ openToday: 1, overdue: 1, completedToday: 1 });
  });
  it('даёт подсказку записать оценку, если её ещё нет', () => {
    expect(dailyRecommendation(null, { openToday: 1, overdue: 0, completedToday: 0 }))
      .toContain('Запишите настроение и стресс');
  });
  it('рекомендует снизить план при низкой оценке настроения', () => {
    expect(dailyRecommendation({ date: today, mood: 2, stress: 2, note: '' }, { openToday: 2, overdue: 0, completedToday: 0 }))
      .toContain('Можно снизить план');
  });
  it('рекомендует снизить план при высоком стрессе', () => {
    expect(dailyRecommendation({ date: today, mood: 3, stress: 4, note: '' }, { openToday: 2, overdue: 0, completedToday: 0 }))
      .toContain('Можно снизить план');
  });
  it('выделяет высокую нагрузку и сообщает о просрочке', () => {
    expect(dailyRecommendation({ date: today, mood: 4, stress: 2, note: '' }, { openToday: 5, overdue: 3, completedToday: 0 }))
      .toContain('Ещё 3 просрочено');
  });
  it('даёт спокойную рекомендацию при высоком настроении и низком стрессе', () => {
    expect(dailyRecommendation({ date: today, mood: 5, stress: 1, note: '' }, { openToday: 2, overdue: 0, completedToday: 0 }))
      .toContain('Оставьте немного времени про запас');
  });
  it('предлагает небольшой шаг в обычный день', () => {
    expect(dailyRecommendation({ date: today, mood: 3, stress: 3, note: '' }, { openToday: 2, overdue: 0, completedToday: 0 }))
      .toContain('небольшого шага');
  });
});

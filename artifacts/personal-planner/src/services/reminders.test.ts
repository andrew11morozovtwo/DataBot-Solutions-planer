import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReminderEngine } from './reminders';
import type { Reminder, Task } from '@/domain/models';

const task: Task = {
  id: 'task-1', title: 'Позвонить', description: '', dueDate: '2026-12-10', dueTime: '12:00',
  priority: 'medium', categoryId: null, status: 'new', projectId: null, recurrenceId: null,
  completedAt: null, createdAt: '2026-12-01T10:00:00+03:00',
};
const reminder = (id: string, remindAt: string, fired = false): Reminder => ({
  id, taskId: task.id, remindAt, offsetMinutes: 10, fired,
});

function harness(initial: Reminder[]) {
  let reminders = [...initial];
  const onDue = vi.fn();
  const onMissed = vi.fn();
  const api = {
    tasks: { list: vi.fn(async () => [task]) },
    reminders: {
      pending: vi.fn(async () => reminders.filter((r) => !r.fired)),
      missed: vi.fn(async () => reminders.filter((r) => r.fired)),
      markFired: vi.fn(async (ids: string[]) => { reminders = reminders.map((r) => ids.includes(r.id) ? { ...r, fired: true } : r); }),
      dismiss: vi.fn(async (id: string) => { reminders = reminders.filter((r) => r.id !== id); }),
    },
  };
  return { engine: createReminderEngine({ repository: api, onDue, onMissed }), api, onDue, onMissed };
}

afterEach(() => vi.useRealTimers());

describe('движок напоминаний', () => {
  it('показывает уже сработавшие напоминания при запуске', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));
    const h = harness([reminder('old', '2026-12-10T09:00:00', true)]);
    h.engine.start();
    await vi.waitFor(() => expect(h.onMissed).toHaveBeenCalledTimes(1));
    expect(h.onMissed.mock.calls[0][0][0].task.title).toBe('Позвонить');
    h.engine.stop();
  });

  it('превращает просроченное ожидание в пропущенное при запуске', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));
    const h = harness([reminder('late', '2026-12-10T09:00:00')]);
    h.engine.start();
    await vi.waitFor(() => expect(h.api.reminders.markFired).toHaveBeenCalledWith(['late']));
    expect(h.onMissed).toHaveBeenCalledTimes(1);
    expect(h.onDue).not.toHaveBeenCalled();
    h.engine.stop();
  });

  it('выдаёт просроченное напоминание из работающей вкладки', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T09:59:00'));
    const h = harness([reminder('soon', '2026-12-10T10:00:00')]);
    h.engine.start();
    await vi.waitFor(() => expect(h.api.reminders.pending).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(60_000);
    await vi.waitFor(() => expect(h.onDue).toHaveBeenCalledTimes(1));
    h.engine.stop();
  });

  it('проверяет состояние каждые 15 секунд', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T08:00:00'));
    const h = harness([reminder('later', '2026-12-10T10:00:00')]);
    h.engine.start();
    await vi.waitFor(() => expect(h.api.tasks.list).toHaveBeenCalledTimes(1));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(h.api.tasks.list).toHaveBeenCalledTimes(2);
    h.engine.stop();
  });

  it('проверяет напоминания сразу после возврата на вкладку', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T09:00:00'));
    let listener: EventListener | undefined;
    const visibility = {
      visibilityState: 'hidden',
      addEventListener: vi.fn((_name: string, cb: EventListenerOrEventListenerObject) => { listener = cb as EventListener; }),
      removeEventListener: vi.fn(),
    };
    const h = harness([reminder('returned', '2026-12-10T10:00:00')]);
    const engine = createReminderEngine({
      repository: h.api,
      onDue: h.onDue,
      onMissed: h.onMissed,
      visibilityTarget: visibility as unknown as Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>,
    });
    await engine.start();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));
    visibility.visibilityState = 'visible';
    listener?.(new Event('visibilitychange'));
    await vi.waitFor(() => expect(h.onDue).toHaveBeenCalledTimes(1));
    engine.stop();
  });

  it('удаляет напоминание задачи, которой больше нет', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));
    const h = harness([reminder('orphan', '2026-12-10T09:00:00')]);
    h.api.tasks.list.mockResolvedValue([]);
    h.engine.start();
    await vi.waitFor(() => expect(h.api.reminders.dismiss).toHaveBeenCalledWith('orphan'));
    expect(h.onMissed).not.toHaveBeenCalled();
    h.engine.stop();
  });
});

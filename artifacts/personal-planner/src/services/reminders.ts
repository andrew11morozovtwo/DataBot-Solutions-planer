import type { Reminder, Task } from '@/domain/models';

type Entry = { reminder: Reminder; task: Task };

export interface ReminderEngineRepository {
  tasks: { list: () => Promise<Task[]> };
  reminders: {
    pending: () => Promise<Reminder[]>;
    missed: () => Promise<Reminder[]>;
    markFired: (ids: string[]) => Promise<void>;
    dismiss: (id: string) => Promise<void>;
  };
}

export interface ReminderEngineOptions {
  repository: ReminderEngineRepository;
  onDue: (entries: Entry[]) => void;
  onMissed: (entries: Entry[]) => void;
  onError?: (error: unknown) => void;
  visibilityTarget?: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
}

const MAX_TIMEOUT = 2_147_000_000;

/** Планировщик работает только пока открыта вкладка; пропуски остаются в IndexedDB. */
export function createReminderEngine({ repository, onDue, onMissed, onError, visibilityTarget }: ReminderEngineOptions) {
  const visibility = visibilityTarget ?? (typeof document !== 'undefined' ? document : null);
  let started = false;
  let checking = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;

  const scheduleNext = async () => {
    if (!started) return;
    if (timeout) clearTimeout(timeout);
    timeout = undefined;
    try {
      const pending = await repository.reminders.pending();
      const next = pending.reduce<number | null>((soonest, reminder) => {
        const at = Date.parse(reminder.remindAt);
        return Number.isFinite(at) && (soonest === null || at < soonest) ? at : soonest;
      }, null);
      if (next !== null && started) {
        timeout = setTimeout(() => { void checkDue(false); }, Math.max(0, Math.min(MAX_TIMEOUT, next - Date.now())));
      }
    } catch (error) {
      onError?.(error);
    }
  };

  const checkDue = async (initial: boolean) => {
    if (!started || checking) return;
    checking = true;
    try {
      const [tasks, missed, pending] = await Promise.all([
        repository.tasks.list(),
        initial ? repository.reminders.missed() : Promise.resolve([]),
        repository.reminders.pending(),
      ]);
      const tasksById = new Map(tasks.map((task) => [task.id, task]));
      const asEntries = (items: Reminder[]) => items.flatMap((reminder) => {
        const task = tasksById.get(reminder.taskId);
        return task && task.status !== 'done' ? [{ reminder, task }] : [];
      });

      const previousMissed = asEntries(missed);
      if (previousMissed.length) onMissed(previousMissed);

      const due = pending.filter((reminder) => {
        const time = Date.parse(reminder.remindAt);
        return Number.isFinite(time) && time <= Date.now();
      });
      if (due.length) {
        await repository.reminders.markFired(due.map((reminder) => reminder.id));
        const dueEntries = asEntries(due);
        const completedOrMissing = due.filter((reminder) => !tasksById.has(reminder.taskId) || tasksById.get(reminder.taskId)?.status === 'done');
        await Promise.all(completedOrMissing.map((reminder) => repository.reminders.dismiss(reminder.id)));
        if (dueEntries.length) (initial ? onMissed : onDue)(dueEntries);
      }
    } catch (error) {
      onError?.(error);
    } finally {
      checking = false;
      void scheduleNext();
    }
  };

  return {
    start() {
      if (started) return Promise.resolve();
      started = true;
      interval = setInterval(() => { void checkDue(false); }, 15_000);
      visibility?.addEventListener('visibilitychange', onVisibilityChange);
      return checkDue(true);
    },
    checkNow() { return checkDue(false); },
    stop() {
      started = false;
      if (timeout) clearTimeout(timeout);
      if (interval) clearInterval(interval);
      timeout = undefined;
      interval = undefined;
      visibility?.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };

  function onVisibilityChange() {
    if (visibility?.visibilityState === 'visible') void checkDue(false);
  }
}

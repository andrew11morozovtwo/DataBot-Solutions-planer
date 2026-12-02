import { useCallback, useEffect, useRef, useState } from 'react';
import { repository } from '@/db/repository';
import type { MoodEntry, Task } from '@/domain/models';
import { errMsg } from './format';

export type StateData =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; entries: MoodEntry[]; tasks: Task[] };

export function useStateData() {
  const [data, setData] = useState<StateData>({ kind: 'loading' });
  const sequence = useRef(0);

  const reload = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const [entries, tasks] = await Promise.all([
        repository.moodEntries.list(),
        repository.tasks.list(),
      ]);
      if (current === sequence.current) {
        setData({
          kind: 'ready',
          entries: entries.sort((a, b) => a.date.localeCompare(b.date)),
          tasks,
        });
      }
    } catch (error) {
      if (current === sequence.current) setData({ kind: 'error', message: errMsg(error) });
    }
  }, []);

  useEffect(() => {
    void reload();
    const unsubscribe = repository.subscribe(() => void reload());
    const onFocus = () => void reload();
    const onVisibility = () => document.visibilityState === 'visible' && void reload();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      sequence.current += 1;
      unsubscribe();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reload]);

  const retry = useCallback(() => {
    setData({ kind: 'loading' });
    void reload();
  }, [reload]);

  return { data, reload, retry };
}

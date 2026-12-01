import { useCallback, useEffect, useRef, useState } from 'react';
import { repository } from '@/db/repository';
import type { Category, Project, Task } from '@/domain/models';
import { errMsg } from './format';

export type PlannerData =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; tasks: Task[]; projects: Project[]; categories: Category[] };

/**
 * Загружает задачи, проекты и категории. Перечитывает данные после
 * уведомлений хранилища (в том числе из других вкладок) и при возврате фокуса.
 * Применяется только результат последнего запроса.
 */
export function usePlannerData() {
  const [data, setData] = useState<PlannerData>({ kind: 'loading' });
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const my = ++seq.current;
    try {
      const [tasks, projects, categories] = await Promise.all([
        repository.tasks.list(),
        repository.projects.list(),
        repository.categories.list(),
      ]);
      if (my === seq.current) setData({ kind: 'ready', tasks, projects, categories });
    } catch (e) {
      if (my === seq.current) {
        setData((prev) => (prev.kind === 'ready' ? prev : { kind: 'error', message: errMsg(e) }));
      }
    }
  }, []);

  useEffect(() => {
    void reload();
    const unsubscribe = repository.subscribe(() => void reload());
    const onFocus = () => void reload();
    const onVis = () => document.visibilityState === 'visible' && void reload();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      seq.current++;
      unsubscribe();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [reload]);

  const retry = useCallback(() => {
    setData({ kind: 'loading' });
    void reload();
  }, [reload]);

  return { data, reload, retry };
}

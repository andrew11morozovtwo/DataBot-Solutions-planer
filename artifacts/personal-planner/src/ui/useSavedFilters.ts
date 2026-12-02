import { useEffect, useRef, useState } from 'react';
import { repository } from '@/db/repository';
import { emptyTaskFilters, type TaskFilters } from '@/domain/planning';
import { errMsg } from './format';

/**
 * Фильтры восстанавливаются из настроек до начала автосохранения.
 * Сохранение с задержкой; записи выстроены в очередь, включая уход со страницы.
 */
export function useSavedFilters() {
  const [filters, setFilters] = useState<TaskFilters>(emptyTaskFilters);
  const [restored, setRestored] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const lastSaved = useRef<string>(JSON.stringify(emptyTaskFilters));
  const chain = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(filters);
  latest.current = filters;
  const scheduled = useRef<string>('');

  const queueSave = (snapshot: TaskFilters, json: string) => {
    if (json === lastSaved.current || json === scheduled.current) return;
    scheduled.current = json;
    chain.current = chain.current
      .then(() => repository.settings.patch({ taskFilters: snapshot }))
      .then(() => {
        lastSaved.current = json;
        if (scheduled.current === json) scheduled.current = '';
        setSaveError(null);
      })
      .catch((e) => {
        if (scheduled.current === json) scheduled.current = '';
        setSaveError(errMsg(e));
      });
  };

  useEffect(() => {
    let alive = true;
    repository.settings.get()
      .then((s) => {
        if (!alive) return;
        const f = { ...emptyTaskFilters, ...(s.taskFilters ?? {}) };
        lastSaved.current = JSON.stringify(f);
        setFilters(f);
      })
      .catch((e) => alive && setSaveError(errMsg(e)))
      .finally(() => alive && setRestored(true));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!restored) return;
    const json = JSON.stringify(filters);
    if (json === lastSaved.current || json === scheduled.current) return;
    const timer = window.setTimeout(() => {
      queueSave(filters, json);
    }, 450);
    return () => {
      window.clearTimeout(timer);
      // Навигация не должна терять ещё не сохранённый выбор.
      if (JSON.stringify(latest.current) === json && json !== lastSaved.current) {
        queueSave(filters, json);
      }
    };
  }, [filters, restored]);

  return { filters, setFilters, restored, saveError };
}

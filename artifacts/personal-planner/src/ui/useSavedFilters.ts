import { useEffect, useRef, useState } from 'react';
import { repository } from '@/db/repository';
import { emptyTaskFilters, type TaskFilters } from '@/domain/planning';
import { errMsg } from './format';

/**
 * Фильтры восстанавливаются из настроек до начала автосохранения.
 * Сохранение с задержкой; записи выстроены в очередь, чтобы старая не перезаписала новую.
 */
export function useSavedFilters() {
  const [filters, setFilters] = useState<TaskFilters>(emptyTaskFilters);
  const [restored, setRestored] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const lastSaved = useRef<string>(JSON.stringify(emptyTaskFilters));
  const chain = useRef<Promise<void>>(Promise.resolve());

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
    if (json === lastSaved.current) return;
    const timer = window.setTimeout(() => {
      lastSaved.current = json;
      const snapshot = filters;
      chain.current = chain.current
        .then(() => repository.settings.patch({ taskFilters: snapshot }))
        .then(() => setSaveError(null))
        .catch((e) => { lastSaved.current = ''; setSaveError(errMsg(e)); });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [filters, restored]);

  return { filters, setFilters, restored, saveError };
}

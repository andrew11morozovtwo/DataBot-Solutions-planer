import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { repository } from '@/db/repository';
import type { Settings } from '@/domain/models';

export type Theme = Settings['theme'];

type Status =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; settings: Settings };

type Ctx = {
  status: Status;
  retry: () => void;
  setTheme: (t: Theme) => Promise<void>;
  patchSettings: (patch: Partial<Omit<Settings, 'id'>>) => Promise<Settings | null>;
  saving: boolean;
  saveError: string | null;
};

const StorageContext = createContext<Ctx | null>(null);

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

function applyTheme(theme: Theme) {
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', dark ? '#0D1B26' : '#EDF2F5');
}

export function StorageProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setStatus({ kind: 'loading' });
    (async () => {
      try {
        await repository.initialize();
        const settings = await repository.settings.get();
        if (alive) setStatus({ kind: 'ready', settings });
      } catch (e) {
        if (alive) setStatus({ kind: 'error', message: errMsg(e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);

  const theme: Theme = status.kind === 'ready' ? status.settings.theme : 'system';

  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [theme]);

  const patchSettings = useCallback(async (patch: Partial<Omit<Settings, 'id'>>) => {
    setSaving(true);
    setSaveError(null);
    try {
      const settings = await repository.settings.patch(patch);
      setStatus({ kind: 'ready', settings });
      return settings;
    } catch (e) {
      setSaveError(errMsg(e));
      return null;
    } finally {
      setSaving(false);
    }
  }, []);

  const setTheme = useCallback(async (t: Theme) => {
    await patchSettings({ theme: t });
  }, [patchSettings]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  return (
      <StorageContext.Provider value={{ status, retry, setTheme, patchSettings, saving, saveError }}>
      {children}
    </StorageContext.Provider>
  );
}

export function useStorage() {
  const ctx = useContext(StorageContext);
  if (!ctx) throw new Error('useStorage must be used inside StorageProvider');
  return ctx;
}

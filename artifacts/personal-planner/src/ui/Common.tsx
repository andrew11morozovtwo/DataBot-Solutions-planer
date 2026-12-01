import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, type LucideIcon } from 'lucide-react';
import { localISODate } from '@/domain/dates';

export function Header({ eyebrow, title, lead, badge, action }: { eyebrow: string; title: string; lead?: string; badge?: ReactNode; action?: ReactNode }) {
  return (
    <header className="rise" style={{ marginBottom: 24, display: 'flex', gap: 16, alignItems: 'flex-end', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="eyebrow">{eyebrow}</span>
          {badge}
        </div>
        <h1 className="page-title">{title}</h1>
        {lead && <p className="page-lead">{lead}</p>}
      </div>
      {action}
    </header>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" style={{ display: 'grid', gap: 10 }} data-testid="status-loading">
      <span className="sr-only">Загружаем данные</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card" style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
          <div className="skeleton" style={{ width: 26, height: 26, borderRadius: 999 }} />
          <div style={{ flex: 1, display: 'grid', gap: 8 }}>
            <div className="skeleton" style={{ height: 14, width: `${70 - i * 9}%` }} />
            <div className="skeleton" style={{ height: 10, width: `${36 + i * 6}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="card pad" role="alert" data-testid="status-load-error">
      <div className="alert"><AlertTriangle size={16} aria-hidden="true" /> Не удалось прочитать данные: {message}</div>
      <button type="button" className="btn btn-cta" style={{ marginTop: 14 }} onClick={onRetry} data-testid="button-retry-load">
        <RotateCcw size={16} aria-hidden="true" /> Попробовать снова
      </button>
    </section>
  );
}

export function Empty({ icon: Icon, title, text, action, testid }: { icon: LucideIcon; title: string; text: string; action?: ReactNode; testid?: string }) {
  return (
    <div className="card empty rise" data-testid={testid}>
      <div className="ring float" aria-hidden="true"><Icon size={26} /></div>
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}

/** Текущая дата; обновляется после полуночи, при фокусе и возврате на вкладку. */
export function useTodayISO(): string {
  const [today, setToday] = useState(() => localISODate());
  useEffect(() => {
    const refresh = () => setToday(localISODate());
    const next = new Date();
    next.setHours(24, 0, 1, 0);
    const timer = window.setTimeout(refresh, next.getTime() - Date.now());
    const onVis = () => document.visibilityState === 'visible' && refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [today]);
  return today;
}

export type ToastState = { id: number; text: string; action?: { label: string; run: () => void } } | null;

export function Toast({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => doneRef.current(), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);
  return (
    <div aria-live="polite" role="status">
      {toast && (
        <div className="toast" key={toast.id} data-testid="toast">
          <span>{toast.text}</span>
          {toast.action && (
            <button type="button" onClick={() => { toast.action?.run(); onDone(); }} data-testid="button-toast-action">
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

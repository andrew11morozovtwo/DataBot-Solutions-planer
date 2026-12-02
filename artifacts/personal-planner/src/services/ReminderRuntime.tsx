import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Check, Clock3, Volume2 } from 'lucide-react';
import type { Reminder, Settings, Task } from '@/domain/models';
import { repository } from '@/db/repository';
import { createReminderEngine } from './reminders';
import { speakReminder } from './voice';
import { Dialog } from '@/ui/Dialog';
import { useStorage } from '@/ui/storage';
import { errMsg } from '@/ui/format';

type Entry = { reminder: Reminder; task: Task };

function appendUnique(current: Entry[], incoming: Entry[]): Entry[] {
  const byId = new Map(current.map((entry) => [entry.reminder.id, entry]));
  incoming.forEach((entry) => byId.set(entry.reminder.id, entry));
  return [...byId.values()];
}

function dueDescription(task: Task): string {
  const day = task.dueDate
    ? new Date(`${task.dueDate}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
    : '';
  return `Срок: ${[day, task.dueTime ?? '09:00'].filter(Boolean).join(', ')}.`;
}

export function ReminderRuntime() {
  const { status } = useStorage();
  const settings = status.kind === 'ready' ? status.settings : null;
  const settingsRef = useRef<Settings | null>(settings);
  settingsRef.current = settings;
  const [missed, setMissed] = useState<Entry[]>([]);
  const [active, setActive] = useState<Entry[]>([]);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!settings) return;
    let alive = true;
    let workerPromise: Promise<ServiceWorkerRegistration | null> = Promise.resolve(null);
    if ('serviceWorker' in navigator) {
      let timeoutId = 0;
      workerPromise = Promise.race([
        navigator.serviceWorker.ready,
        new Promise<ServiceWorkerRegistration>((_, reject) => {
          timeoutId = window.setTimeout(() => reject(new Error('Service Worker не запустился вовремя.')), 8000);
        }),
      ]).then((registration) => {
        window.clearTimeout(timeoutId);
        return registration;
      }).catch((error: unknown) => {
        window.clearTimeout(timeoutId);
        if (alive) setMessage(`Системные уведомления недоступны: ${errMsg(error)}. Баннеры приложения продолжают работать.`);
        return null;
      });
    }

    const deliver = async (entries: Entry[]) => {
      const current = settingsRef.current;
      if (!current) return;
      for (const entry of entries) {
        if (current.notificationsEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            const worker = await workerPromise;
            if (!worker) throw new Error('Service Worker не запущен.');
            await worker.showNotification(`Напоминание: ${entry.task.title}`, {
              body: dueDescription(entry.task),
              tag: `reminder-${entry.reminder.id}`,
              data: { url: import.meta.env.BASE_URL },
            });
          } catch (error) {
            if (alive) setMessage(`Не удалось показать системное уведомление: ${errMsg(error)}. Баннер приложения работает.`);
          }
        }
        if (current.voiceEnabled && !speakReminder(entry.task, current) && alive) {
          setMessage('Не удалось озвучить напоминание: русский голос сейчас недоступен. Баннер приложения работает.');
        }
      }
    };

    const engine = createReminderEngine({
      repository,
      onDue: (entries) => {
        if (!alive) return;
        setActive((current) => appendUnique(current, entries));
        void deliver(entries);
      },
      onMissed: (entries) => {
        if (alive) setMissed((current) => appendUnique(current, entries));
      },
      onError: (error) => {
        if (alive) setMessage(`Не удалось проверить напоминания: ${errMsg(error)}.`);
      },
    });
    engine.start();
    return () => {
      alive = false;
      engine.stop();
    };
  }, [settings?.id]);

  const act = async (entry: Entry, action: 'done' | 'snooze') => {
    const id = entry.reminder.id;
    setBusy((current) => new Set(current).add(id));
    try {
      if (action === 'done') {
        const latest = await repository.tasks.get(entry.task.id);
        if (latest && latest.status !== 'done') await repository.tasks.toggleDone(latest.id);
        await repository.reminders.dismiss(id);
      } else {
        await repository.reminders.snooze(id, 10);
      }
      setActive((current) => current.filter((item) => item.reminder.id !== id));
      setMissed((current) => current.filter((item) => item.reminder.id !== id));
    } catch (error) {
      setMessage(`Не удалось обновить напоминание: ${errMsg(error)}.`);
    } finally {
      setBusy((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  };

  const done = (entry: Entry) => void act(entry, 'done');
  const snooze = (entry: Entry) => void act(entry, 'snooze');

  return (
    <>
      {message && (
        <div className="runtime-message" role="status" data-testid="text-reminder-runtime-message">
          <AlertTriangle size={16} aria-hidden="true" /> <span>{message}</span>
          <button type="button" className="icon-btn" aria-label="Закрыть сообщение" onClick={() => setMessage('')}>×</button>
        </div>
      )}
      {active.length > 0 && (
        <aside className="reminder-stack" aria-label="Сработавшие напоминания" aria-live="assertive">
          {active.map((entry) => (
            <article className="reminder-banner" key={entry.reminder.id} data-testid={`banner-reminder-${entry.reminder.id}`}>
              <div className="reminder-banner-title"><Bell size={18} aria-hidden="true" /><strong>{entry.task.title}</strong></div>
              <p>{dueDescription(entry.task)}</p>
              <div className="reminder-actions">
                <button type="button" className="btn btn-cta btn-sm" disabled={busy.has(entry.reminder.id)} onClick={() => done(entry)} data-testid={`button-reminder-done-${entry.reminder.id}`}>
                  <Check size={15} aria-hidden="true" /> Выполнено
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy.has(entry.reminder.id)} onClick={() => snooze(entry)} data-testid={`button-reminder-snooze-${entry.reminder.id}`}>
                  <Clock3 size={15} aria-hidden="true" /> На 10 минут
                </button>
              </div>
            </article>
          ))}
        </aside>
      )}
      {missed.length > 0 && (
        <Dialog title="Пропущенные напоминания" onClose={() => setMissed([])} testid="dialog-missed-reminders">
          <p className="page-lead">Выберите, что сделать с каждой задачей.</p>
          <ul className="missed-list">
            {missed.map((entry) => (
              <li key={entry.reminder.id} data-testid={`missed-reminder-${entry.reminder.id}`}>
                <div><strong>{entry.task.title}</strong><p>{dueDescription(entry.task)}</p></div>
                <div className="reminder-actions">
                  <button type="button" className="btn btn-cta btn-sm" disabled={busy.has(entry.reminder.id)} onClick={() => done(entry)} data-testid={`button-missed-done-${entry.reminder.id}`}>
                    <Check size={14} aria-hidden="true" /> Выполнено
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy.has(entry.reminder.id)} onClick={() => snooze(entry)} data-testid={`button-missed-snooze-${entry.reminder.id}`}>
                    <Clock3 size={14} aria-hidden="true" /> +10 минут
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}

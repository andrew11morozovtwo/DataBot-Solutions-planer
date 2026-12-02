import { useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, Download, HardDrive, Upload } from 'lucide-react';
import { plannerDatabase } from '@/db/repository';
import {
  createPlannerBackup,
  MAX_BACKUP_BYTES,
  parsePlannerBackup,
  restorePlannerBackup,
  type PlannerBackup,
} from '@/db/backup';
import { localISODate } from '@/domain/dates';
import { ConfirmDialog } from './ConfirmDialog';
import { plural } from './format';

type Feedback = { kind: 'success' | 'error'; text: string } | null;

export function DataBackupSection() {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<PlannerBackup | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const exportData = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const backup = await createPlannerBackup(plannerDatabase);
      const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `databot-planner-${localISODate()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFeedback({ kind: 'success', text: 'Резервная копия скачана. Храните файл в надёжном месте.' });
    } catch (error) {
      setFeedback({ kind: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const readBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPendingBackup(null);
    setFeedback(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setFeedback({ kind: 'error', text: 'Файл слишком большой. Максимальный размер — 50 МБ.' });
      return;
    }
    setBusy(true);
    try {
      const backup = parsePlannerBackup(await file.text());
      setPendingBackup(backup);
      setFeedback({ kind: 'success', text: `Файл «${file.name}» проверен. Можно перейти к восстановлению.` });
    } catch (error) {
      setFeedback({ kind: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!pendingBackup) throw new Error('Сначала выберите и проверьте файл резервной копии.');
    await restorePlannerBackup(plannerDatabase, pendingBackup);
    window.location.reload();
  };

  const counts = pendingBackup ? [
    `${pendingBackup.data.tasks.length} ${plural(pendingBackup.data.tasks.length, 'задача', 'задачи', 'задач')}`,
    `${pendingBackup.data.projects.length} ${plural(pendingBackup.data.projects.length, 'проект', 'проекта', 'проектов')}`,
    `${pendingBackup.data.moodEntries.length} ${plural(pendingBackup.data.moodEntries.length, 'запись состояния', 'записи состояния', 'записей состояния')}`,
    `${pendingBackup.data.chatMessages.length} ${plural(pendingBackup.data.chatMessages.length, 'сообщение чата', 'сообщения чата', 'сообщений чата')}`,
  ] : [];

  return (
    <>
      <section className="card pad rise data-backup-section" data-testid="settings-backup">
        <div className="pwa-section-heading">
          <div className="pwa-section-icon" aria-hidden="true"><HardDrive size={19} /></div>
          <div>
            <h2>Резервная копия</h2>
            <p className="page-lead">
              Сохраните или восстановите все данные планировщика в JSON-файле. Файл остаётся у вас — он не отправляется на сервер.
            </p>
          </div>
        </div>
        <div className="backup-actions">
          <button type="button" className="btn btn-cta" onClick={() => void exportData()} disabled={busy} data-testid="button-export-backup">
            <Download size={16} aria-hidden="true" />
            {busy ? 'Подготовка…' : 'Скачать копию'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => fileInput.current?.click()} disabled={busy} data-testid="button-select-backup">
            <Upload size={16} aria-hidden="true" />
            Выбрать файл для восстановления
          </button>
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept="application/json,.json"
            onChange={(event) => void readBackup(event)}
            aria-label="Выбрать JSON-файл резервной копии"
            data-testid="input-backup-file"
          />
        </div>
        {feedback && (
          <div className={`backup-feedback ${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'} data-testid={`status-backup-${feedback.kind}`}>
            {feedback.kind === 'error' && <AlertTriangle size={16} aria-hidden="true" />}
            <span>{feedback.text}</span>
          </div>
        )}
        {pendingBackup && (
          <div className="backup-preview" data-testid="status-backup-preview">
            <strong>Файл готов к восстановлению</strong>
            <span>Создан: {new Date(pendingBackup.exportedAt).toLocaleString('ru-RU')}</span>
            <span>{counts.join(' · ')}</span>
            <button type="button" className="btn btn-danger" onClick={() => setConfirmRestore(true)} data-testid="button-restore-backup">
              Восстановить данные
            </button>
          </div>
        )}
        <p className="backup-caution">
          Копия содержит задачи, проекты, настройки, категории, повторы, напоминания, дневник состояния и чат. Перед восстановлением текущие данные заменяются содержимым файла.
        </p>
      </section>
      {confirmRestore && pendingBackup && (
        <ConfirmDialog
          title="Заменить данные этой копией?"
          confirmLabel="Заменить данные"
          onClose={() => setConfirmRestore(false)}
          onConfirm={restore}
        >
          <p>Все текущие задачи, проекты, настройки, категории, повторы, напоминания, записи состояния и сообщения будут заменены данными выбранного файла.</p>
          <p><strong>Это действие нельзя отменить.</strong> Если копия устарела, сначала скачайте резервную копию текущих данных.</p>
          <p>{counts.join(' · ')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}

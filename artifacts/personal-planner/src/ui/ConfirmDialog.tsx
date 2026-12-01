import { useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Dialog } from './Dialog';
import { errMsg } from './format';

export function ConfirmDialog({
  title, children, confirmLabel, onConfirm, onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError(errMsg(e));
      setPending(false);
    }
  };

  return (
    <Dialog title={title} onClose={onClose} narrow busy={pending} role="alertdialog" testid="dialog-confirm">
      <div style={{ color: 'var(--muted)', display: 'grid', gap: 8 }}>{children}</div>
      {error && (
        <div className="alert" role="alert" style={{ marginTop: 14 }} data-testid="text-confirm-error">
          <AlertTriangle size={16} aria-hidden="true" /> {error}
        </div>
      )}
      <div className="dialog-foot">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending} data-autofocus data-testid="button-confirm-cancel">
          Отмена
        </button>
        <button type="button" className="btn btn-danger" onClick={run} disabled={pending} data-testid="button-confirm-ok">
          {pending ? 'Удаляем…' : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

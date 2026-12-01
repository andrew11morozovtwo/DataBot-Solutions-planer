import { useCallback, useState } from 'react';
import { repository } from '@/db/repository';
import type { Category, Project, Task } from '@/domain/models';
import { ConfirmDialog } from './ConfirmDialog';
import { TaskDialog } from './TaskDialog';
import { Toast, type ToastState } from './Common';
import { errMsg, longDate } from './format';
import type { TaskInput } from '@/domain/planning';

/** Общая логика задач: выполнение с отменой, редактирование, удаление с подтверждением. */
export function useTaskActions({ categories, projects, reload }: { categories: Category[]; projects: Project[]; reload: () => Promise<void> }) {
  const [toast, setToast] = useState<ToastState>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ task?: Task; defaults?: Partial<TaskInput> } | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);

  const mark = (id: string, on: boolean) =>
    setBusy((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });

  const toggle = useCallback(async (task: Task, undo = false) => {
    mark(task.id, true);
    try {
      const t = await repository.tasks.toggleDone(task.id);
      await reload();
      if (!undo) {
        setToast({
          id: Date.now(),
          text: t.status === 'done' ? 'Выполнено' : 'Возвращено в работу',
          action: { label: 'Отменить', run: () => void toggle(t, true) },
        });
      }
    } catch (e) {
      setToast({ id: Date.now(), text: `Не получилось: ${errMsg(e)}` });
    } finally {
      mark(task.id, false);
    }
  }, [reload]);

  const ui = (
    <>
      {editing && (
        <TaskDialog
          task={editing.task}
          defaults={editing.defaults}
          categories={categories}
          projects={projects}
          onClose={() => setEditing(null)}
          onSaved={(t) => { void reload(); setToast({ id: Date.now(), text: editing.task ? 'Сохранено' : `Добавлено: ${t.title}` }); }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Удалить задачу?"
          confirmLabel="Удалить"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await repository.tasks.remove(deleting.id);
            await reload();
            setToast({ id: Date.now(), text: 'Задача удалена' });
          }}
        >
          <p style={{ margin: 0 }}><b style={{ color: 'var(--text)' }}>{deleting.title}</b></p>
          {deleting.recurrenceId ? (
            <p style={{ margin: 0 }}>
              Удалится только повторение{deleting.occurrenceDate ? ` от ${longDate(deleting.occurrenceDate)}` : ''}. Этот день больше не появится, остальная серия останется.
            </p>
          ) : (
            <p style={{ margin: 0 }}>Действие нельзя отменить.</p>
          )}
        </ConfirmDialog>
      )}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );

  return {
    ui,
    busy,
    toggle: (t: Task) => void toggle(t),
    edit: (t: Task) => setEditing({ task: t }),
    create: (defaults?: Partial<TaskInput>) => setEditing({ defaults }),
    remove: (t: Task) => setDeleting(t),
  };
}

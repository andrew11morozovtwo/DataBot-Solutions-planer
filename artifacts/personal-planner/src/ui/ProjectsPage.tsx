import { useEffect, useState, type FormEvent } from 'react';
import { Plus, FolderKanban, Pencil, Trash2, ChevronDown, CalendarDays, AlertTriangle } from 'lucide-react';
import { repository } from '@/db/repository';
import type { Project } from '@/domain/models';
import { addDays, projectProgress } from '@/domain/planning';
import { Header, ListSkeleton, LoadError, Empty, useTodayISO } from './Common';
import { Dialog } from './Dialog';
import { ConfirmDialog } from './ConfirmDialog';
import { TaskItem } from './TaskItem';
import { usePlannerData } from './usePlannerData';
import { useTaskActions } from './useTaskActions';
import { PROJECT_STATUS, compareTasks, errMsg, newId, plural, shortDate } from './format';

const minDate = (...dates: string[]) => dates.filter(Boolean).reduce((a, b) => b < a ? b : a);

function ProjectDialog({ project, onClose, onSaved }: { project?: Project; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: project?.title ?? '',
    description: project?.description ?? '',
    deadline: project?.deadline ?? '',
    status: project?.status ?? ('new' as Project['status']),
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    if (!f.title.trim()) { setError('Укажите название проекта.'); return; }
    setPending(true);
    setError(null);
    const next: Project = {
      id: project?.id ?? newId(),
      title: f.title.trim(),
      description: f.description.trim(),
      deadline: f.deadline || null,
      status: f.status,
    };
    try {
      if (project) await repository.projects.save(next);
      else await repository.projects.create(next);
      onSaved();
      onClose();
    } catch (err) {
      setError(errMsg(err));
      setPending(false);
    }
  };

  return (
    <Dialog title={project ? 'Изменить проект' : 'Новый проект'} onClose={onClose} busy={pending} testid="dialog-project">
      <form className="form" onSubmit={submit} noValidate>
        <label className="field"><span>Название</span>
          <input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Например, переезд" maxLength={200} data-testid="input-project-title" />
        </label>
        <label className="field"><span>Описание</span>
          <textarea className="textarea" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Зачем это и что будет результатом" data-testid="input-project-description" />
        </label>
        <div className="grid2">
          <label className="field"><span>Срок</span>
            <input className="input" type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} data-testid="input-project-deadline" />
          </label>
          <label className="field"><span>Статус</span>
            <select className="select" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Project['status'] })} data-testid="select-project-status">
              {(Object.keys(PROJECT_STATUS) as Project['status'][]).map((s) => <option key={s} value={s}>{PROJECT_STATUS[s]}</option>)}
            </select>
          </label>
        </div>
        {error && <div className="alert" role="alert" data-testid="text-project-error"><AlertTriangle size={16} aria-hidden="true" /> {error}</div>}
        <div className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending} data-testid="button-project-cancel">Отмена</button>
          <button type="submit" className="btn btn-cta" disabled={pending} data-testid="button-project-save">
            {pending ? 'Сохраняем…' : project ? 'Сохранить' : 'Создать'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function ProjectsPage() {
  const today = useTodayISO();
  const { data, reload, retry } = usePlannerData();
  const [generationAttempt, setGenerationAttempt] = useState(0);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const reloadAfterTask = async () => {
    setGenerationAttempt((value) => value + 1);
    await reload();
  };
  useEffect(() => {
    if (data.kind !== 'ready') return;
    let alive = true;
    setGenerationError(null);
    repository.recurrenceRules.list()
      .then((rules) => repository.tasks.ensureRange(
        minDate(today, ...rules.map((rule) => rule.startDate ?? '')),
        addDays(today, 30),
      ))
      .then(() => reload())
      .catch((error) => { if (alive) setGenerationError(errMsg(error)); });
    return () => { alive = false; };
  }, [data.kind, generationAttempt, today, reload]);
  const categories = data.kind === 'ready' ? data.categories : [];
  const projects = data.kind === 'ready' ? data.projects : [];
  const actions = useTaskActions({ categories, projects, reload: reloadAfterTask });
  const [editing, setEditing] = useState<{ project?: Project } | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const order: Record<Project['status'], number> = { in_progress: 0, new: 1, postponed: 2, done: 3 };
  const sorted = [...projects].sort((a, b) => order[a.status] - order[b.status] || a.title.localeCompare(b.title, 'ru'));

  const toggleOpen = (id: string) =>
    setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <>
      <Header
        eyebrow="Проекты"
        title="Большие дела по шагам"
        lead="То, что не умещается в один день: переезд, учёба, ремонт, личные цели."
        action={
          <button type="button" className="btn btn-cta" onClick={() => setEditing({})} disabled={data.kind !== 'ready'} data-testid="button-add-project">
            <Plus size={18} aria-hidden="true" /> Проект
          </button>
        }
      />
      {data.kind === 'loading' && <ListSkeleton rows={3} />}
      {data.kind === 'error' && <LoadError message={data.message} onRetry={retry} />}
      {generationError && <div className="alert" role="alert" style={{ marginBottom: 14 }} data-testid="text-project-generation-error">Не удалось подготовить повторы: {generationError}</div>}
      {data.kind === 'ready' && sorted.length === 0 && (
        <Empty icon={FolderKanban} title="Проектов пока нет" text="Создайте проект и привяжите к нему задачи — прогресс посчитается сам."
          action={<button type="button" className="btn btn-cta" onClick={() => setEditing({})} data-testid="button-empty-add-project"><Plus size={16} aria-hidden="true" /> Создать проект</button>}
          testid="empty-projects" />
      )}
      {data.kind === 'ready' && sorted.length > 0 && (
        <div className="projects">
          {sorted.map((p, i) => {
            const pr = projectProgress(data.tasks, p.id);
            const linked = data.tasks.filter((t) => t.projectId === p.id).sort((a, b) => compareTasks(a, b) || (a.dueDate ?? '9') .localeCompare(b.dueDate ?? '9'));
            const isOpen = expanded.has(p.id);
            const late = p.deadline && p.deadline < today && p.status !== 'done';
            return (
              <article key={p.id} className="card project rise" style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }} data-testid={`card-project-${p.id}`}>
                <div className="project-top">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
                      <span className={`badge ${p.status === 'done' ? 'green' : ''}`}>{PROJECT_STATUS[p.status]}</span>
                      {p.deadline && (
                        <span className={`chip ${late ? 'late' : ''}`}><CalendarDays size={12} aria-hidden="true" /> до {shortDate(p.deadline)}</span>
                      )}
                    </div>
                    <h2 data-testid={`text-project-title-${p.id}`}>{p.title}</h2>
                    {p.description && <p className="page-lead" style={{ fontSize: 14, marginTop: 4 }}>{p.description}</p>}
                  </div>
                  <button type="button" className="icon-btn" onClick={() => setEditing({ project: p })} aria-label={`Изменить проект ${p.title}`} data-testid={`button-edit-project-${p.id}`}><Pencil size={16} aria-hidden="true" /></button>
                  <button type="button" className="icon-btn danger" onClick={() => setDeleting(p)} aria-label={`Удалить проект ${p.title}`} data-testid={`button-delete-project-${p.id}`}><Trash2 size={16} aria-hidden="true" /></button>
                </div>
                <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pr.percent} aria-label={`Прогресс ${p.title}`}>
                  <div style={{ transform: `scaleX(${pr.percent / 100})` }} />
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, color: 'var(--muted)', flex: 1 }} data-testid={`text-project-progress-${p.id}`}>
                    {pr.total === 0 ? 'Задач пока нет' : `${pr.done} из ${pr.total} ${plural(pr.total, 'задача', 'задачи', 'задач')} · ${pr.percent}%`}
                  </span>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => actions.create({ projectId: p.id, dueDate: null })} data-testid={`button-add-task-project-${p.id}`}>
                    <Plus size={14} aria-hidden="true" /> Задача
                  </button>
                  {linked.length > 0 && (
                    <button type="button" className="btn btn-ghost btn-sm" aria-expanded={isOpen} onClick={() => toggleOpen(p.id)} data-testid={`button-expand-project-${p.id}`}>
                      Задачи <ChevronDown size={14} aria-hidden="true" style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                    </button>
                  )}
                </div>
                {isOpen && linked.length > 0 && (
                  <ul className="tasklist" style={{ marginTop: 10, padding: 0 }}>
                    {linked.map((t) => (
                      <TaskItem key={t.id} task={t} today={today} showDate
                        category={t.categoryId ? catMap.get(t.categoryId) : undefined}
                        busy={actions.busy.has(t.id)}
                        onToggle={() => actions.toggle(t)} onEdit={() => actions.edit(t)} onDelete={() => actions.remove(t)} />
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}
      {editing && <ProjectDialog project={editing.project} onClose={() => setEditing(null)} onSaved={() => void reload()} />}
      {deleting && (
        <ConfirmDialog title="Удалить проект?" confirmLabel="Удалить проект" onClose={() => setDeleting(null)}
          onConfirm={async () => { await repository.projects.remove(deleting.id); await reload(); }}>
          <p style={{ margin: 0 }}><b style={{ color: 'var(--text)' }}>{deleting.title}</b></p>
          <p style={{ margin: 0 }}>Задачи проекта не удалятся — они просто останутся без проекта.</p>
        </ConfirmDialog>
      )}
      {actions.ui}
    </>
  );
}

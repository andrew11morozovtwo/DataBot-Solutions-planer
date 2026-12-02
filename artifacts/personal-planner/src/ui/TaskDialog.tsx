import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Repeat, Info, Bell } from 'lucide-react';
import { repository } from '@/db/repository';
import type { Category, Project, Task, RecurrenceRule } from '@/domain/models';
import type { TaskInput, RecurrenceInput } from '@/domain/planning';
import { CUSTOM_REMINDER_OFFSET, toLocalDateTimeInput, type ReminderInput } from '@/domain/reminders';
import { Dialog } from './Dialog';
import { errMsg, PRIORITY, STATUS, WEEKDAYS, longDate } from './format';
import { VoiceInput } from './VoiceInput';

type Freq = RecurrenceRule['frequency'];
type EndType = RecurrenceRule['endType'];

const FREQ: { id: Freq; label: string; unit: string }[] = [
  { id: 'daily', label: 'Каждый день', unit: 'дн.' },
  { id: 'weekly', label: 'Каждую неделю', unit: 'нед.' },
  { id: 'monthly', label: 'Каждый месяц', unit: 'мес.' },
];

export function TaskDialog({
  task, categories, projects, defaults, onClose, onSaved,
}: {
  task?: Task;
  categories: Category[];
  projects: Project[];
  defaults?: Partial<TaskInput>;
  onClose: () => void;
  onSaved?: (t: Task) => void;
}) {
  const isRecurring = !!task?.recurrenceId;
  const [f, setF] = useState<TaskInput>(() => ({
    title: task?.title ?? '',
    description: task?.description ?? '',
    dueDate: task?.dueDate ?? defaults?.dueDate ?? null,
    dueTime: task?.dueTime ?? null,
    priority: task?.priority ?? defaults?.priority ?? 'medium',
    categoryId: task?.categoryId ?? defaults?.categoryId ?? null,
    status: task?.status ?? 'new',
    projectId: task?.projectId ?? defaults?.projectId ?? null,
  }));
  const [repeat, setRepeat] = useState(false);
  const [rule, setRule] = useState<RecurrenceInput>({
    frequency: 'daily', daysOfWeek: [], interval: 1, endType: 'never', endDate: null, count: null,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reminderChoice, setReminderChoice] = useState('none');
  const [customReminderAt, setCustomReminderAt] = useState('');
  const [reminderReady, setReminderReady] = useState(!task);

  useEffect(() => {
    if (!task) {
      setReminderReady(true);
      return;
    }
    let alive = true;
    setReminderReady(false);
    repository.reminders.forTask(task.id).then((existing) => {
      if (!alive) return;
      if (!existing) {
        setReminderChoice('none');
        setCustomReminderAt('');
      } else if (existing.offsetMinutes === CUSTOM_REMINDER_OFFSET) {
        setReminderChoice('custom');
        setCustomReminderAt(toLocalDateTimeInput(existing.remindAt));
      } else {
        setReminderChoice(String(existing.offsetMinutes));
      }
      setReminderReady(true);
    }).catch((err) => {
      if (!alive) return;
      setError(errMsg(err));
    });
    return () => { alive = false; };
  }, [task?.id]);

  const set = <K extends keyof TaskInput>(k: K, v: TaskInput[K]) => setF((p) => ({ ...p, [k]: v }));
  const setR = <K extends keyof RecurrenceInput>(k: K, v: RecurrenceInput[K]) => setRule((p) => ({ ...p, [k]: v }));
  const toggleDay = (d: number) =>
    setR('daysOfWeek', rule.daysOfWeek.includes(d) ? rule.daysOfWeek.filter((x) => x !== d) : [...rule.daysOfWeek, d].sort());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const input: TaskInput = { ...f, title: f.title.trim(), description: f.description.trim() };
    const r: RecurrenceInput | undefined = repeat && !isRecurring
      ? { ...rule, daysOfWeek: rule.frequency === 'weekly' ? rule.daysOfWeek : [] }
      : undefined;
    const reminder: ReminderInput | null = reminderChoice === 'none'
      ? null
      : reminderChoice === 'custom'
        ? { offsetMinutes: CUSTOM_REMINDER_OFFSET, remindAt: customReminderAt }
        : { offsetMinutes: Number(reminderChoice) };
    try {
      const saved = task
        ? await repository.tasks.edit(task.id, input, r, reminder)
        : await repository.tasks.add(input, r, reminder);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(errMsg(err));
      setPending(false);
    }
  };

  const unit = FREQ.find((x) => x.id === rule.frequency)?.unit;

  return (
    <Dialog title={task ? 'Изменить задачу' : 'Новая задача'} onClose={onClose} busy={pending} testid="dialog-task">
      <form className="form" onSubmit={submit} noValidate>
        {isRecurring && (
          <div className="alert info" data-testid="text-recurring-notice">
            <Info size={16} aria-hidden="true" />
            <span>
              Это одно повторение{task?.occurrenceDate ? ` от ${longDate(task.occurrenceDate)}` : ''}. Изменения коснутся только его — остальные дни серии останутся как были.
            </span>
          </div>
        )}
        <label className="field">
          <span>Что нужно сделать</span>
          <input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Например, позвонить маме" required maxLength={300} data-testid="input-task-title" />
        </label>
          <VoiceInput onTranscript={(text) => set('title', text.slice(0, 300))} testid="task-voice-input" />
        <label className="field">
          <span>Подробности</span>
          <textarea className="textarea" value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Необязательно" data-testid="input-task-description" />
        </label>
        <div className="grid2">
          <label className="field">
            <span>{repeat ? 'Дата начала *' : 'Дата'}</span>
            <input className="input" type="date" value={f.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value || null)} required={repeat} data-testid="input-task-date" />
          </label>
          <label className="field">
            <span>Время</span>
            <input className="input" type="time" value={f.dueTime ?? ''} onChange={(e) => set('dueTime', e.target.value || null)} data-testid="input-task-time" />
          </label>
          <label className="field">
            <span>Приоритет</span>
            <select className="select" value={f.priority} onChange={(e) => set('priority', e.target.value as Task['priority'])} data-testid="select-task-priority">
              {(['high', 'medium', 'low'] as const).map((p) => <option key={p} value={p}>{PRIORITY[p]}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Статус</span>
            <select className="select" value={f.status} onChange={(e) => set('status', e.target.value as Task['status'])} data-testid="select-task-status">
              {(Object.keys(STATUS) as Task['status'][]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Категория</span>
            <select className="select" value={f.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value || null)} data-testid="select-task-category">
              <option value="">Без категории</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Проект</span>
            <select className="select" value={f.projectId ?? ''} onChange={(e) => set('projectId', e.target.value || null)} data-testid="select-task-project">
              <option value="">Без проекта</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
        </div>

        <section className="reminder-options" aria-labelledby="reminder-title" data-testid="section-task-reminder">
          <div className="reminder-title">
            <Bell size={16} aria-hidden="true" />
            <h3 id="reminder-title">Напоминание</h3>
          </div>
          <label className="field">
            <span>Когда напомнить</span>
            <select
              className="select"
              value={reminderChoice}
              onChange={(e) => setReminderChoice(e.target.value)}
              disabled={!reminderReady || f.status === 'done'}
              data-testid="select-task-reminder"
            >
              <option value="none">Не напоминать</option>
              <option value="0">В момент срока</option>
              <option value="10">За 10 минут</option>
              <option value="60">За час</option>
              <option value="1440">За день</option>
              <option value="custom">В своё время</option>
            </select>
          </label>
          {reminderChoice === 'custom' && (
            <label className="field">
              <span>Дата и время напоминания</span>
              <input
                className="input"
                type="datetime-local"
                value={customReminderAt}
                onChange={(e) => setCustomReminderAt(e.target.value)}
                required
                data-testid="input-task-reminder-custom"
              />
            </label>
          )}
          <p className="page-lead reminder-note">
            {f.status === 'done'
              ? 'Для выполненной задачи напоминание не создаётся.'
              : 'Если время задачи не задано, срок считается на 09:00 по местному времени. Напоминания срабатывают, пока приложение открыто.'}
          </p>
        </section>

        {!isRecurring && (
          <div className="repeat">
            <label className="switch">
              <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} data-testid="checkbox-task-repeat" />
              <Repeat size={16} aria-hidden="true" /> Повторять
            </label>
            {repeat && (
              <>
                <div className="seg scroll" role="radiogroup" aria-label="Частота">
                  {FREQ.map((x) => (
                    <button key={x.id} type="button" role="radio" aria-checked={rule.frequency === x.id} onClick={() => setR('frequency', x.id)} data-testid={`button-freq-${x.id}`}>
                      {x.label}
                    </button>
                  ))}
                </div>
                <label className="field" style={{ maxWidth: 220 }}>
                  <span>Интервал, {unit}</span>
                  <input className="input" type="number" min={1} value={rule.interval} onChange={(e) => setR('interval', Number(e.target.value))} data-testid="input-rule-interval" />
                </label>
                {rule.frequency === 'weekly' && (
                  <div className="field">
                    <span id="wd-label">Дни недели</span>
                    <div className="weekdays" role="group" aria-labelledby="wd-label">
                      {WEEKDAYS.map((w, i) => (
                        <button key={w} type="button" aria-pressed={rule.daysOfWeek.includes(i + 1)} onClick={() => toggleDay(i + 1)} data-testid={`button-weekday-${i + 1}`}>
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="grid2">
                  <label className="field">
                    <span>Окончание</span>
                    <select className="select" value={rule.endType} onChange={(e) => setR('endType', e.target.value as EndType)} data-testid="select-rule-end">
                      <option value="never">Никогда</option>
                      <option value="date">В дату</option>
                      <option value="count">После N повторений</option>
                    </select>
                  </label>
                  {rule.endType === 'date' && (
                    <label className="field">
                      <span>Последний день</span>
                      <input className="input" type="date" value={rule.endDate ?? ''} onChange={(e) => setR('endDate', e.target.value || null)} data-testid="input-rule-end-date" />
                    </label>
                  )}
                  {rule.endType === 'count' && (
                    <label className="field">
                      <span>Повторений</span>
                      <input className="input" type="number" min={1} value={rule.count ?? ''} onChange={(e) => setR('count', e.target.value ? Number(e.target.value) : null)} data-testid="input-rule-count" />
                    </label>
                  )}
                </div>
                {rule.frequency === 'monthly' && (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                    Число месяца берётся из даты начала. Если в месяце такого дня нет (например, 31-го), этот месяц пропускается.
                  </p>
                )}
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                  Серию нельзя будет изменить целиком: позже правятся только отдельные дни.
                </p>
              </>
            )}
          </div>
        )}

        {error && (
          <div className="alert" role="alert" data-testid="text-task-error">
            <AlertTriangle size={16} aria-hidden="true" /> {error}
          </div>
        )}
        <div className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending} data-testid="button-task-cancel">Отмена</button>
          <button type="submit" className="btn btn-cta" disabled={pending || !reminderReady} data-testid="button-task-save">
            {pending ? 'Сохраняем…' : !reminderReady ? 'Загружаем…' : task ? 'Сохранить' : 'Добавить'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

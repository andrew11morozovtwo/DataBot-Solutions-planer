import { useEffect, useState, type FormEvent } from 'react';
import { Activity, Check, Heart, Lightbulb, Save, Sparkles } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts';
import type { MoodEntry, Rating } from '../domain/models';
import type { DailyTaskSummary, StateTrendPoint } from '../domain/state';

export interface StatePageViewProps {
  today: string;
  todayEntry: MoodEntry | null;
  trend: StateTrendPoint[];
  summary: DailyTaskSummary;
  recommendation: string;
  loading: boolean;
  saving: boolean;
  error: string | null;
  saveError: string | null;
  onSave: (mood: Rating, stress: Rating, note: string) => Promise<void>;
  onRetry: () => void;
}

const RATINGS: Rating[] = [1, 2, 3, 4, 5];
const MOOD_LABELS = ['Очень тяжело', 'Непросто', 'По-разному', 'Хорошо', 'Очень хорошо'];
const STRESS_LABELS = ['Почти нет', 'Небольшой', 'Умеренный', 'Высокий', 'Очень высокий'];
const CHART_COLORS = { mood: '#0079F2', tasks: '#795EFF' };

function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function shortDate(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
    .format(parseLocalDate(value))
    .replace('.', '');
}

function fullDate(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parseLocalDate(value));
}

function ChartTooltip({
  active,
  payload,
  label,
  metric,
}: TooltipProps<number, string> & { metric: 'mood' | 'tasks' }) {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value;
  if (typeof value !== 'number') return null;
  return (
    <div className="state-chart-tooltip">
      <strong>{typeof label === 'string' ? fullDate(label) : ''}</strong>
      <span>{metric === 'mood' ? 'Настроение' : 'Выполнено задач'}</span>
      <b>{metric === 'mood' ? `${value} из 5` : value}</b>
    </div>
  );
}

function RatingField({
  id,
  legend,
  value,
  labels,
  onChange,
  disabled,
}: {
  id: 'mood' | 'stress';
  legend: string;
  value: Rating | null;
  labels: string[];
  onChange: (value: Rating) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="state-rating-field" disabled={disabled}>
      <legend>{legend}</legend>
      <div className="state-rating-options">
        {RATINGS.map((rating, index) => (
          <label className="state-rating-option" key={rating} data-selected={value === rating}>
            <input
              type="radio"
              name={id}
              value={rating}
              checked={value === rating}
              onChange={() => onChange(rating)}
              data-testid={`input-${id}-${rating}`}
            />
            <span className="state-rating-number">{rating}</span>
            <span className="state-rating-caption">{labels[index]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ChartSkeleton() {
  return (
    <div className="state-chart-skeleton" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

export function StatePageView({
  today,
  todayEntry,
  trend,
  summary,
  recommendation,
  loading,
  saving,
  error,
  saveError,
  onSave,
  onRetry,
}: StatePageViewProps) {
  const [mood, setMood] = useState<Rating | null>(todayEntry?.mood ?? null);
  const [stress, setStress] = useState<Rating | null>(todayEntry?.stress ?? null);
  const [note, setNote] = useState(todayEntry?.note ?? '');
  const [validation, setValidation] = useState('');
  const [saved, setSaved] = useState(false);
  const [saveFailure, setSaveFailure] = useState(false);
  const hasMoodHistory = trend.some((point) => point.mood !== null);
  const completedTaskMax = Math.max(1, ...trend.map((point) => point.completedTasks));

  useEffect(() => {
    setMood(todayEntry?.mood ?? null);
    setStress(todayEntry?.stress ?? null);
    setNote(todayEntry?.note ?? '');
  }, [today, todayEntry?.mood, todayEntry?.stress, todayEntry?.note]);

  const updateMood = (value: Rating) => {
    setMood(value);
    setSaved(false);
    setSaveFailure(false);
    setValidation('');
  };
  const updateStress = (value: Rating) => {
    setStress(value);
    setSaved(false);
    setSaveFailure(false);
    setValidation('');
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mood === null || stress === null) {
      setValidation('Выберите оценку настроения и стресса, чтобы сохранить запись.');
      setSaved(false);
      return;
    }
    setValidation('');
    setSaveFailure(false);
    try {
      await onSave(mood, stress, note.trim());
      setSaved(true);
    } catch {
      setSaved(false);
      setSaveFailure(true);
    }
  }

  return (
    <div className="state-page rise" data-testid="page-state">
      <header className="state-header">
        <div>
          <span className="eyebrow">Личная заметка</span>
          <h1 className="page-title">Как вы сегодня?</h1>
          <p className="page-lead">Без оценок и выводов — просто отметьте, как проходит ваш день.</p>
        </div>
        <div className="state-date">
          <span>Сегодня</span>
          <strong>{fullDate(today)}</strong>
        </div>
      </header>

      {error && !loading && (
        <section className="state-error" role="alert" data-testid="status-state-error">
          <div>
            <strong>Записи пока не загрузились</strong>
            <p>{error}</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry} data-testid="button-state-retry">
            Попробовать снова
          </button>
        </section>
      )}

      <div className="state-top-grid">
        <section className="card state-entry-card" aria-labelledby="state-entry-title">
          <div className="state-card-heading">
            <div className="state-icon state-icon-mood" aria-hidden="true"><Heart size={19} /></div>
            <div>
              <span className="eyebrow">Запись за день</span>
              <h2 id="state-entry-title">{todayEntry ? 'Обновить отметку' : 'Отметить состояние'}</h2>
            </div>
            {todayEntry && <span className="state-entry-badge"><Check size={14} /> Записано</span>}
          </div>

          {loading ? (
            <div className="state-form-skeleton" aria-busy="true" data-testid="status-state-loading">
              <span className="sr-only">Загружаем записи о состоянии</span>
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          ) : (
            <form className="state-form" onSubmit={submit} noValidate>
              <RatingField id="mood" legend="Настроение" value={mood} labels={MOOD_LABELS} onChange={updateMood} disabled={saving} />
              <RatingField id="stress" legend="Уровень стресса" value={stress} labels={STRESS_LABELS} onChange={updateStress} disabled={saving} />
              <label className="state-note-field" htmlFor="state-note">
                <span>Заметка <small>необязательно</small></span>
                <textarea
                  id="state-note"
                  className="textarea"
                  value={note}
                  onChange={(event) => { setNote(event.target.value); setSaved(false); setSaveFailure(false); }}
                  disabled={saving}
                  maxLength={400}
                  placeholder="Что хочется сохранить о сегодняшнем дне?"
                  data-testid="input-state-note"
                />
                <small className="state-note-count">{note.length}/400</small>
              </label>
              {validation && <p className="state-validation" role="alert" data-testid="status-state-validation">{validation}</p>}
              {saveFailure && <p className="state-save-error" role="status">{saveError ?? 'Не удалось сохранить запись. Проверьте данные и попробуйте ещё раз.'}</p>}
              {saved && <p className="state-saved" role="status" data-testid="status-state-saved"><Check size={15} /> Запись сохранена. Спасибо, что уделили себе минуту.</p>}
              <div className="state-form-footer">
                <span>Только для вас. Запись остаётся в личном дневнике.</span>
                <button type="submit" className="btn btn-cta" disabled={saving} data-testid="button-state-save">
                  {saving ? <span className="state-button-pulse" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
                  {saving ? 'Сохраняем…' : todayEntry ? 'Сохранить изменения' : 'Сохранить'}
                </button>
              </div>
            </form>
          )}
        </section>

        <aside className="state-side-column">
          <section className="state-recommendation" aria-labelledby="state-recommendation-title">
            <div className="state-rec-top">
              <div className="state-icon state-icon-rec" aria-hidden="true"><Lightbulb size={18} /></div>
              <span className="eyebrow">На сегодня</span>
              <Sparkles size={15} className="state-spark" aria-hidden="true" />
            </div>
            <h2 id="state-recommendation-title">Небольшая подсказка</h2>
            <p>{recommendation}</p>
            <small>Это мягкая рекомендация для планирования, не медицинский совет.</small>
          </section>

          <section className="card state-summary" aria-labelledby="state-summary-title">
            <div className="state-summary-heading">
              <div className="state-icon state-icon-tasks" aria-hidden="true"><Activity size={18} /></div>
              <div>
                <span className="eyebrow">Ваш план</span>
                <h2 id="state-summary-title">Сегодня в делах</h2>
              </div>
            </div>
            {loading ? <div className="skeleton state-summary-skeleton" aria-label="Загружаем сводку" /> : (
              <dl className="state-summary-list">
                <div><dt>Выполнено</dt><dd>{summary.completedToday}</dd></div>
                <div><dt>Осталось на сегодня</dt><dd>{summary.openToday}</dd></div>
                <div><dt>Просрочено</dt><dd>{summary.overdue}</dd></div>
              </dl>
            )}
          </section>
        </aside>
      </div>

      <section className="state-history" aria-labelledby="state-history-title">
        <div className="state-history-heading">
          <div>
            <span className="eyebrow">Наблюдения без спешки</span>
            <h2 id="state-history-title">Ваши последние дни</h2>
            <p>Настроение и выполненные дела показаны отдельно — у каждого свой масштаб.</p>
          </div>
          <span className="state-history-period">{trend.length ? `Последние ${trend.length} дней` : 'История'}</span>
        </div>

        {loading ? (
          <div className="state-charts-grid" aria-busy="true" data-testid="status-state-chart-loading">
            <div className="card state-chart-card"><ChartSkeleton /></div>
            <div className="card state-chart-card"><ChartSkeleton /></div>
          </div>
        ) : trend.length === 0 ? (
          <div className="state-chart-empty card" data-testid="empty-state-chart">
            <div className="state-empty-mark" aria-hidden="true"><Activity size={21} /></div>
            <h3>История начнётся с первой отметки</h3>
            <p>Когда появятся записи и выполненные дела, здесь будет видна их динамика.</p>
          </div>
        ) : (
          <div className="state-charts-grid">
            <section className="card state-chart-card" aria-labelledby="state-mood-chart-title">
              <div className="state-chart-heading">
                <div><h3 id="state-mood-chart-title">Настроение</h3><p>Оценка от 1 до 5</p></div>
                <span className="state-chart-key"><i className="mood" /> Настроение</span>
              </div>
              {hasMoodHistory ? (
                <div className="state-chart-wrap" role="img" aria-label="График настроения за последние дни, шкала от одного до пяти">
                  <ResponsiveContainer width="100%" height="100%" debounce={0}>
                    <LineChart data={trend} margin={{ top: 12, right: 8, bottom: 0, left: -18 }}>
                      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                      <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} minTickGap={20} />
                      <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTooltip metric="mood" />} isAnimationActive={false} cursor={{ stroke: 'var(--border)', strokeDasharray: '3 3' }} />
                      <Line dataKey="mood" name="Настроение" type="monotone" stroke={CHART_COLORS.mood} strokeWidth={2.5} connectNulls={false} dot={{ r: 3, fill: CHART_COLORS.mood, stroke: 'var(--surface)', strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="state-chart-no-data" data-testid="empty-mood-chart">
                  <span>Пока нет оценок настроения за этот период.</span>
                  <span>Первая отметка появится здесь.</span>
                </div>
              )}
              <p className="state-chart-footnote">Шкала: 1 — очень тяжело, 5 — очень хорошо</p>
            </section>

            <section className="card state-chart-card" aria-labelledby="state-tasks-chart-title">
              <div className="state-chart-heading">
                <div><h3 id="state-tasks-chart-title">Выполненные дела</h3><p>Количество за день</p></div>
                <span className="state-chart-key"><i className="tasks" /> Дела</span>
              </div>
              <div className="state-chart-wrap" role="img" aria-label="График количества выполненных задач по дням">
                <ResponsiveContainer width="100%" height="100%" debounce={0}>
                  <AreaChart data={trend} margin={{ top: 12, right: 8, bottom: 0, left: -18 }}>
                    <defs>
                      <linearGradient id="stateTasksFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={CHART_COLORS.tasks} stopOpacity={0.24} />
                        <stop offset="100%" stopColor={CHART_COLORS.tasks} stopOpacity={0.015} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                    <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} minTickGap={20} />
                    <YAxis domain={[0, completedTaskMax]} allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip metric="tasks" />} isAnimationActive={false} cursor={{ stroke: 'var(--border)', strokeDasharray: '3 3' }} />
                    <Area dataKey="completedTasks" name="Выполнено задач" type="monotone" stroke={CHART_COLORS.tasks} strokeWidth={2.5} fill="url(#stateTasksFill)" dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="state-chart-footnote">Ось показывает число завершённых задач</p>
            </section>
          </div>
        )}
      </section>
    </div>
  );
}

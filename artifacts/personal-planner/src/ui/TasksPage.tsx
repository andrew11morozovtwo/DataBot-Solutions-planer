import { useEffect, useMemo, useState } from 'react';
import { Plus, Sun, Sunrise, CalendarRange, Rows3, Inbox, ListTodo, SearchX, AlertTriangle, RotateCcw, Volume2 } from 'lucide-react';
import { repository } from '@/db/repository';
import type { Task } from '@/domain/models';
import { addDays, filterTasks, weekRange } from '@/domain/planning';
import { Header, ListSkeleton, LoadError, Empty, useTodayISO } from './Common';
import { FiltersBar } from './FiltersBar';
import { TaskItem } from './TaskItem';
import { usePlannerData } from './usePlannerData';
import { useSavedFilters } from './useSavedFilters';
import { useTaskActions } from './useTaskActions';
import { capital, compareTasks, dayLabel, errMsg, longDate, parseISO, plural } from './format';
import { useStorage } from './storage';
import { russianVoices, speak, speechAvailable } from '@/services/voice';

type View = 'today' | 'tomorrow' | 'week' | 'feed' | 'undated' | 'all';
const VIEWS: { id: View; label: string; icon: typeof Sun }[] = [
  { id: 'today', label: 'Сегодня', icon: Sun },
  { id: 'tomorrow', label: 'Завтра', icon: Sunrise },
  { id: 'week', label: 'Неделя', icon: CalendarRange },
  { id: 'feed', label: 'Лента', icon: Rows3 },
  { id: 'undated', label: 'Без даты', icon: Inbox },
  { id: 'all', label: 'Все', icon: ListTodo },
];
const FEED_DAYS = [3, 7, 14, 30];

const max = (...xs: string[]) => xs.filter(Boolean).reduce((a, b) => (b > a ? b : a));
const min = (...xs: string[]) => xs.filter(Boolean).reduce((a, b) => (b < a ? b : a));
// Генерация зависит от вида и фильтров; повторное создание серии — через genAttempt.

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'Тихой ночи';
  if (h < 12) return 'Доброе утро';
  if (h < 18) return 'Добрый день';
  return 'Добрый вечер';
}

export function TasksPage() {
  const { status: storageStatus, patchSettings } = useStorage();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => russianVoices());
  const [voiceMessage, setVoiceMessage] = useState('');
  useEffect(() => {
    if (!speechAvailable()) return;
    const update = () => setVoices(russianVoices());
    window.speechSynthesis.addEventListener('voiceschanged', update);
    update();
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  const today = useTodayISO();
  const tomorrow = addDays(today, 1);
  const yesterday = addDays(today, -1);
  const week = useMemo(() => weekRange(today), [today]);
  const [view, setView] = useState<View>('today');
  const [feedDays, setFeedDays] = useState(7);
  const { data, reload, retry } = usePlannerData();
  const { filters, setFilters, restored, saveError } = useSavedFilters();
  const changeFilters = (next: typeof filters) => {
    setFilters(next);
    // Поиск ищет по всем задачам, независимо от выбранного временного списка.
    if (next.search.trim()) setView('all');
  };
  const categories = data.kind === 'ready' ? data.categories : [];
  const projects = data.kind === 'ready' ? data.projects : [];
  const actions = useTaskActions({
    categories, projects,
    reload: async () => { setGenAttempt((n) => n + 1); await reload(); },
  });

  // Диапазон генерации повторений: только при смене вида/диапазона, не по событиям хранилища.
  const viewFrom = view === 'week' ? week.from : today;
  const viewEnd = view === 'week' ? week.to : view === 'feed' ? addDays(today, feedDays - 1) : view === 'tomorrow' ? tomorrow : today;
  const genFrom = min(today, viewFrom, filters.from);
  const genTo = max(addDays(today, 30), viewEnd, filters.to);
  const [gen, setGen] = useState<{ pending: boolean; error: string | null }>({ pending: false, error: null });
  const [genAttempt, setGenAttempt] = useState(0);
  useEffect(() => {
    if (!restored) return;
    let alive = true;
    setGen({ pending: true, error: null });
    repository.recurrenceRules.list()
      .then((rules) => {
        const starts = rules.map((r) => r.startDate ?? '').filter(Boolean);
        return repository.tasks.ensureRange(min(genFrom, ...starts), genTo);
      })
      .then(() => reload())
      .then(() => alive && setGen({ pending: false, error: null }))
      .catch((e) => alive && setGen({ pending: false, error: errMsg(e) }));
    return () => { alive = false; };
  }, [genFrom, genTo, restored, genAttempt, reload]);

  const filtered = useMemo(
    () => (data.kind === 'ready' ? filterTasks(data.tasks, filters) : []),
    [data, filters],
  );

  const { groups, overdue } = useMemo(() => {
    const byDay = (from: string, to: string) => {
      const out: { key: string; tasks: Task[] }[] = [];
      for (let d = from; d <= to; d = addDays(d, 1)) {
        out.push({ key: d, tasks: filtered.filter((t) => t.dueDate === d).sort(compareTasks) });
      }
      return out;
    };
    const overdue = view === 'today'
      ? filtered.filter((t) => t.dueDate && t.dueDate < today && t.status !== 'done').sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))
      : [];
    let groups: { key: string; tasks: Task[] }[];
    switch (view) {
      case 'today': groups = byDay(today, today); break;
      case 'tomorrow': groups = byDay(tomorrow, tomorrow); break;
      case 'week': groups = byDay(week.from, week.to); break;
      case 'feed': groups = byDay(today, addDays(today, feedDays - 1)); break;
      case 'undated': groups = [{ key: 'undated', tasks: filtered.filter((t) => !t.dueDate).sort(compareTasks) }]; break;
      default: {
        const dates = Array.from(new Set(filtered.map((t) => t.dueDate).filter((d): d is string => !!d))).sort();
        groups = dates.map((d) => ({ key: d, tasks: filtered.filter((t) => t.dueDate === d).sort(compareTasks) }));
        const undated = filtered.filter((t) => !t.dueDate).sort(compareTasks);
        if (undated.length) groups.push({ key: 'undated', tasks: undated });
      }
    }
    return { groups, overdue };
  }, [filtered, view, today, tomorrow, week, feedDays]);

  const total = groups.reduce((n, g) => n + g.tasks.length, 0);
  const open = groups.reduce((n, g) => n + g.tasks.filter((t) => t.status !== 'done').length, 0);
  const filtersActive = Object.values(filters).some(Boolean);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const projMap = new Map(projects.map((p) => [p.id, p]));
  const defaultDate = view === 'tomorrow' ? tomorrow : view === 'undated' ? null : today;

  const title = view === 'today' ? greeting() : VIEWS.find((v) => v.id === view)!.label;
  const eyebrow = view === 'today' ? capital(parseISO(today).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }))
    : view === 'tomorrow' ? longDate(tomorrow)
    : view === 'week' ? `${longDate(week.from)} — ${longDate(week.to)}`
    : view === 'feed' ? `${feedDays} ${plural(feedDays, 'день', 'дня', 'дней')} вперёд`
    : 'Задачи';
  const multi = view === 'week' || view === 'feed' || view === 'all';
  const settings = storageStatus.kind === 'ready' ? storageStatus.settings : null;
  const enableVoice = () => {
    if (!settings) return;
    const voice = voices.find((item) => item.voiceURI === settings.voiceURI) ?? voices[0];
    if (!voice) {
      setVoiceMessage('В этом браузере нет доступного русского голоса. Другие функции приложения работают.');
      return;
    }
    if (!speak('Голосовые напоминания включены.', { ...settings, voiceURI: voice.voiceURI })) {
      setVoiceMessage('Не удалось включить озвучивание. Проверьте звук и попробуйте ещё раз.');
      return;
    }
    setVoiceMessage('');
    void patchSettings({ voiceEnabled: true, voiceURI: voice.voiceURI }).then((saved) => {
      if (!saved) setVoiceMessage('Голос включён в браузере, но настройку не удалось сохранить.');
    });
  };

  const renderList = (tasks: Task[], showDate: boolean) => (
    <ul className="card tasklist">
      {tasks.map((t) => (
        <TaskItem
          key={t.id} task={t} today={today} showDate={showDate}
          category={t.categoryId ? catMap.get(t.categoryId) : undefined}
          project={t.projectId ? projMap.get(t.projectId) : undefined}
          busy={actions.busy.has(t.id)}
          onToggle={() => actions.toggle(t)} onEdit={() => actions.edit(t)} onDelete={() => actions.remove(t)}
        />
      ))}
    </ul>
  );

  return (
    <>
      <Header
        eyebrow={eyebrow}
        title={title}
        lead={data.kind === 'ready' && view !== 'all' && view !== 'undated'
          ? total === 0 ? 'Пока свободно.' : `${open} ${plural(open, 'открытая задача', 'открытые задачи', 'открытых задач')} из ${total}.`
          : undefined}
        action={
          <button type="button" className="btn btn-cta" onClick={() => actions.create({ dueDate: defaultDate })} disabled={data.kind !== 'ready'} data-testid="button-add-task">
            <Plus size={18} aria-hidden="true" /> Задача
          </button>
        }
      />

      {settings && !settings.voiceEnabled && (
        <section className="voice-activation rise" aria-label="Озвучка напоминаний" data-testid="voice-activation">
          <div className="voice-activation-copy">
            <Volume2 size={19} aria-hidden="true" />
            <div>
              <strong>Голосовые напоминания</strong>
              <p>{voices.length ? 'Включите озвучку одним нажатием.' : 'Русский голос недоступен в этом браузере; приложение продолжит работать без него.'}</p>
            </div>
          </div>
          <button type="button" className="btn btn-cta btn-sm" onClick={enableVoice} disabled={!voices.length} data-testid="button-enable-voice">
            Включить голос
          </button>
          {voiceMessage && <p className="voice-activation-message" role="status">{voiceMessage}</p>}
        </section>
      )}

      <div className="toolbar rise" style={{ animationDelay: '60ms' }}>
        <div className="seg scroll" role="group" aria-label="Вид">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} data-testid={`button-view-${id}`}>
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        {view === 'feed' && (
          <label className="field" style={{ flexDirection: 'row', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>Дней</span>
            <select className="select" style={{ width: 90, minHeight: 38 }} value={feedDays} onChange={(e) => setFeedDays(Number(e.target.value))} data-testid="select-feed-days">
              {FEED_DAYS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="rise" style={{ animationDelay: '100ms' }}>
        <FiltersBar filters={filters} onChange={changeFilters} categories={categories} projects={projects} saveError={saveError} disabled={!restored} />
      </div>

      {gen.error && (
        <div className="alert" role="alert" style={{ marginBottom: 14 }} data-testid="text-generate-error">
          <AlertTriangle size={16} aria-hidden="true" />
          <span style={{ flex: 1 }}>Не удалось подготовить повторяющиеся задачи: {gen.error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGenAttempt((n) => n + 1)} data-testid="button-retry-generate">
            <RotateCcw size={14} aria-hidden="true" /> Повторить
          </button>
        </div>
      )}

      {data.kind === 'loading' && <ListSkeleton />}
      {data.kind === 'error' && <LoadError message={data.message} onRetry={retry} />}
      {data.kind === 'ready' && (
        <div aria-busy={gen.pending} data-testid={`list-view-${view}`}>
          {overdue.length > 0 && (
            <section className="group overdue" aria-labelledby="h-overdue" data-testid="group-overdue">
              <div className="group-head">
                <h2 id="h-overdue">Просрочено</h2>
                <span className="eyebrow">{overdue.length}</span>
              </div>
              {renderList(overdue, true)}
            </section>
          )}

          {total === 0 && overdue.length === 0 ? (
            filtersActive ? (
              <Empty icon={SearchX} title="Ничего не нашлось" text="Под эти условия задач нет. Попробуйте ослабить фильтры."
                action={<button type="button" className="btn btn-ghost" onClick={() => changeFilters({ ...filters, search: '', status: '', priority: '', categoryId: '', projectId: '', from: '', to: '' })} data-testid="button-empty-clear">Сбросить фильтры</button>}
                testid="empty-filtered" />
            ) : (
              <Empty
                icon={view === 'undated' ? Inbox : Sun}
                title={view === 'undated' ? 'Без даты — пусто' : view === 'today' ? 'День свободен' : 'Здесь пока тихо'}
                text={view === 'undated' ? 'Сюда попадают задачи «когда-нибудь». Записывайте мысли, чтобы не держать их в голове.' : 'Добавьте первое дело или оставьте это время для себя.'}
                action={<button type="button" className="btn btn-cta" onClick={() => actions.create({ dueDate: defaultDate })} data-testid="button-empty-add"><Plus size={16} aria-hidden="true" /> Добавить задачу</button>}
                testid={`empty-${view}`}
              />
            )
          ) : (
            groups.map((g) => {
              if (multi && view !== 'all' && g.tasks.length === 0) {
                return (
                  <div key={g.key} className="group-head" style={{ margin: '0 4px 14px', opacity: 0.6 }}>
                    <h2 style={{ fontSize: 14 }}>{dayLabel(g.key, today, tomorrow, yesterday)}</h2>
                    <span className="eyebrow">{longDate(g.key)} · свободно</span>
                  </div>
                );
              }
              if (!multi && g.tasks.length === 0) return null;
              return (
                <section key={g.key} className="group" data-testid={`group-${g.key}`}>
                  {(multi || overdue.length > 0) && (
                    <div className="group-head">
                      <h2>{g.key === 'undated' ? 'Без даты' : dayLabel(g.key, today, tomorrow, yesterday)}</h2>
                      {g.key !== 'undated' && <span className="eyebrow">{longDate(g.key)}</span>}
                    </div>
                  )}
                  {renderList(g.tasks, false)}
                </section>
              );
            })
          )}
        </div>
      )}
      {actions.ui}
    </>
  );
}

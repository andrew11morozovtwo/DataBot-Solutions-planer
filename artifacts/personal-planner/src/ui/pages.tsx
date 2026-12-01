import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { localISODate } from '@/domain/dates';
import { Link } from 'wouter';
import {
  Sun, Moon, Monitor, Layers, FolderKanban, Activity, MessageCircle, HardDrive, Check, AlertTriangle, Compass,
  type LucideIcon,
} from 'lucide-react';
import { useStorage, type Theme } from './storage';

function Header({ eyebrow, title, lead, badge }: { eyebrow: string; title: string; lead: string; badge?: ReactNode }) {
  return (
    <header className="rise" style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span className="eyebrow">{eyebrow}</span>
        {badge}
      </div>
      <h1 className="page-title">{title}</h1>
      <p className="page-lead">{lead}</p>
    </header>
  );
}

const StageBadge = ({ n, label }: { n: number; label?: string }) => (
  <span className={`badge ${n === 1 ? 'green' : ''}`} data-testid={`badge-stage-${n}`}>
    <Layers size={13} aria-hidden="true" />
    {label ?? `Этап ${n}`}
  </span>
);

/* ---------------- Today ---------------- */

type Range = 'today' | 'tomorrow' | 'week';
const RANGES: { id: Range; label: string }[] = [
  { id: 'today', label: 'Сегодня' },
  { id: 'tomorrow', label: 'Завтра' },
  { id: 'week', label: 'Неделя' },
];

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Текущая дата, обновляется после полуночи, при фокусе и возврате на вкладку. */
function useToday(): Date {
  const [now, setNow] = useState(() => new Date());
  const key = localISODate(now);
  useEffect(() => {
    const refresh = () => {
      const d = new Date();
      setNow((prev) => (localISODate(prev) === localISODate(d) ? prev : d));
    };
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
  }, [key]);
  return now;
}

export function TodayPage() {
  const [range, setRange] = useState<Range>('today');
  const now = useToday();
  const target = useMemo(() => {
    const d = new Date(now);
    if (range === 'tomorrow') d.setDate(d.getDate() + 1);
    return d;
  }, [now, range]);
  const week = useMemo(() => {
    const start = new Date(now);
    const shift = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - shift);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [now]);

  const dateLabel = capital(
    target.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }),
  );
  const greeting = (() => {
    const h = now.getHours();
    if (h < 6) return 'Тихой ночи';
    if (h < 12) return 'Доброе утро';
    if (h < 18) return 'Добрый день';
    return 'Добрый вечер';
  })();

  return (
    <>
      <Header
        eyebrow={range === 'week' ? 'Эта неделя' : dateLabel}
        title={range === 'today' ? greeting : range === 'tomorrow' ? 'Завтра' : 'Неделя'}
        lead="Здесь будет спокойный обзор вашего дня: что важно, что можно отложить и где есть место для отдыха."
        badge={<StageBadge n={1} label="Этап 1 · фундамент" />}
      />

      <div className="rise" style={{ animationDelay: '60ms', marginBottom: 20 }}>
        <div className="seg" role="group" aria-label="Период">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => setRange(r.id)}
              data-testid={`button-range-${r.id}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="dayrow rise" style={{ animationDelay: '100ms', marginBottom: 20 }} data-testid="row-week">
        {week.map((d) => {
          const isToday = localISODate(d) === localISODate(now);
          return (
            <div key={localISODate(d)} className={`day ${isToday ? 'today' : ''}`}>
              {d.toLocaleDateString('ru-RU', { weekday: 'short' })}
              <strong>{d.getDate()}</strong>
            </div>
          );
        })}
      </div>

      <section className="card pad rise" style={{ animationDelay: '140ms' }} data-testid="empty-today">
        <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', alignItems: 'center' }}>
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 700 }}>Чистый лист</h2>
            <p className="page-lead" style={{ marginTop: 10 }}>
              {range === 'week'
                ? 'Неделя пока свободна. Планирование по дням появится на следующих этапах.'
                : 'На этот день ничего не запланировано — и это честно: создание задач появится на следующем этапе.'}
            </p>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 14 }}>
              Сейчас готов фундамент: навигация, тема оформления и локальное хранилище на вашем устройстве.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
              <button type="button" className="btn btn-cta" disabled title="Появится на этапе 2" data-testid="button-add-task">
                Добавить задачу · скоро
              </button>
              <Link href="/settings" className="btn btn-ghost" style={{ textDecoration: 'none' }} data-testid="link-settings-from-today">
                Настроить оформление
              </Link>
            </div>
          </div>
          <div aria-hidden="true" className="float" style={{ display: 'grid', gap: 10 }}>
            {['Утро', 'День', 'Вечер'].map((p, i) => (
              <div key={p} className="dash" style={{ padding: '14px 16px', display: 'grid', gap: 8 }}>
                <span className="eyebrow" style={{ color: i === 0 ? 'var(--cta)' : 'var(--muted)' }}>{p}</span>
                <div className="slot" style={{ width: `${72 - i * 14}%` }} />
                <div className="slot" style={{ width: `${44 + i * 9}%` }} />
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

/* ---------------- Future stages ---------------- */

function FuturePage({
  eyebrow, title, lead, icon: Icon, stage, points, testid,
}: {
  eyebrow: string; title: string; lead: string; icon: LucideIcon; stage: number; points: string[]; testid: string;
}) {
  return (
    <>
      <Header eyebrow={eyebrow} title={title} lead={lead} badge={<StageBadge n={stage} label={`Запланировано · этап ${stage}`} />} />
      <section className="card pad rise" style={{ animationDelay: '80ms' }} data-testid={testid}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div
            aria-hidden="true"
            style={{ width: 56, height: 56, borderRadius: 14, background: 'var(--tint-link)', color: 'var(--link)', display: 'grid', placeItems: 'center', flexShrink: 0 }}
          >
            <Icon size={26} />
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 style={{ fontSize: 19, fontWeight: 700 }}>Этот раздел ещё не открыт</h2>
            <p className="page-lead" style={{ marginTop: 6 }}>
              В этапе 1 здесь нет данных и функций. Что мы планируем:
            </p>
            <ul style={{ listStyle: 'none', padding: 0, margin: '16px 0 0', display: 'grid', gap: 10 }}>
              {points.map((p) => (
                <li key={p} style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
                  <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--cta)', flexShrink: 0, transform: 'translateY(-1px)' }} />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}

export const ProjectsPage = () => (
  <FuturePage
    testid="empty-projects" eyebrow="Проекты" title="Большие дела по шагам" icon={FolderKanban} stage={2}
    lead="Место для того, что не умещается в один день: переезд, учёба, ремонт, личные цели."
    points={['Проекты с описаниями и сроками', 'Задачи, привязанные к проектам', 'Прогресс по доле выполненных задач']}
  />
);

export const StatePage = () => (
  <FuturePage
    testid="empty-state" eyebrow="Состояние" title="Как вы себя чувствуете" icon={Activity} stage={6}
    lead="Раздел для бережного внимания к себе. Сейчас здесь ничего не записывается."
    points={['Настроение и стресс по шкале от 1 до 5', 'Рекомендации по нагрузке без ИИ', 'График настроения и выполненных задач']}
  />
);

export const ChatPage = () => (
  <FuturePage
    testid="empty-chat" eyebrow="Чат" title="Разговор с планировщиком" icon={MessageCircle} stage={5}
    lead="Здесь появится помощник для разбора дня. Сейчас чат не подключён и никуда не отправляет данные."
    points={['Текстовые команды для управления задачами', 'Бот на правилах, без ИИ и внешних сервисов', 'История чата только на устройстве']}
  />
);

export function NotFoundPage() {
  return (
    <section className="card pad rise" style={{ textAlign: 'center', marginTop: 24 }} data-testid="page-not-found">
      <Compass size={32} color="var(--link)" aria-hidden="true" />
      <h1 className="page-title" style={{ fontSize: 26 }}>Такой страницы нет</h1>
      <p className="page-lead" style={{ margin: '8px auto 20px' }}>Похоже, адрес ведёт в пустоту. Вернёмся к сегодняшнему дню.</p>
      <Link href="/" className="btn btn-cta" style={{ textDecoration: 'none' }} data-testid="link-back-home">На главную</Link>
    </section>
  );
}

/* ---------------- Settings ---------------- */

const THEMES: { id: Theme; label: string; icon: LucideIcon }[] = [
  { id: 'light', label: 'Светлая', icon: Sun },
  { id: 'dark', label: 'Тёмная', icon: Moon },
  { id: 'system', label: 'Как в системе', icon: Monitor },
];

export function SettingsPage() {
  const { status, setTheme, saving, saveError } = useStorage();
  if (status.kind !== 'ready') return null;
  const current = status.settings.theme;

  return (
    <>
      <Header eyebrow="Настройки" title="Под себя" lead="Оформление сохраняется в локальном хранилище этого браузера." />
      <section className="card pad rise" style={{ animationDelay: '60ms', marginBottom: 16 }}>
        <h2 id="theme-h" style={{ fontSize: 18, fontWeight: 700 }}>Тема оформления</h2>
        <p className="page-lead" style={{ marginTop: 4, fontSize: 14 }}>«Как в системе» следует настройке вашего устройства.</p>
        <div className="seg" role="radiogroup" aria-labelledby="theme-h" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          {THEMES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={current === id}
              disabled={saving}
              onClick={() => current !== id && void setTheme(id)}
              data-testid={`button-theme-${id}`}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div aria-live="polite" style={{ marginTop: 12, fontSize: 13, minHeight: 20 }}>
          {saving && <span style={{ color: 'var(--muted)' }}>Сохраняем…</span>}
          {!saving && saveError && (
            <span style={{ color: 'var(--danger)', display: 'inline-flex', gap: 6, alignItems: 'center' }} data-testid="text-save-error">
              <AlertTriangle size={14} aria-hidden="true" /> Не удалось сохранить: {saveError}
            </span>
          )}
          {!saving && !saveError && (
            <span style={{ color: 'var(--cta)', display: 'inline-flex', gap: 6, alignItems: 'center' }} data-testid="text-save-ok">
              <Check size={14} aria-hidden="true" /> Сохранено на устройстве
            </span>
          )}
        </div>
      </section>
      <section className="card pad rise" style={{ animationDelay: '120ms' }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          <HardDrive size={22} color="var(--link)" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Данные</h2>
            <p className="page-lead" style={{ marginTop: 4, fontSize: 14 }}>
              Всё хранится в этом браузере на вашем устройстве. Нет аккаунта, сервера и аналитики. Экспорт и импорт JSON, а также работа без сети появятся на этапе 7. Очистка данных сайта в браузере удалит ваши записи.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

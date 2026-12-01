import { Link } from 'wouter';
import {
  Sun, Moon, Monitor, Activity, MessageCircle, HardDrive, Check, AlertTriangle, Compass,
  type LucideIcon,
} from 'lucide-react';
import { useStorage, type Theme } from './storage';
import { Header } from './Common';
import { CategoriesSection } from './CategoriesSection';

const SoonBadge = ({ n }: { n: number }) => (
  <span className="badge" data-testid={`badge-stage-${n}`}>Скоро</span>
);

/* ---------------- Future stages ---------------- */

function FuturePage({
  eyebrow, title, lead, icon: Icon, stage, points, testid,
}: {
  eyebrow: string; title: string; lead: string; icon: LucideIcon; stage: number; points: string[]; testid: string;
}) {
  return (
    <>
      <Header eyebrow={eyebrow} title={title} lead={lead} badge={<SoonBadge n={stage} />} />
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
              Раздел готовится. Что здесь появится:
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
      <Header eyebrow="Настройки" title="Под себя" lead="Оформление, категории и фильтры сохраняются в локальном хранилище этого браузера." />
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
      <CategoriesSection />
      <section className="card pad rise" style={{ animationDelay: '120ms' }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          <HardDrive size={22} color="var(--link)" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Данные</h2>
            <p className="page-lead" style={{ marginTop: 4, fontSize: 14 }}>
              Всё хранится в этом браузере на вашем устройстве. Нет аккаунта, сервера и аналитики. Экспорт и импорт JSON, а также работа без сети появятся позже. Очистка данных сайта в браузере удалит ваши записи.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

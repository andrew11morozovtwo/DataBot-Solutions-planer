import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import {
  Sun, Moon, Monitor, Activity, MessageCircle, HardDrive, Check, AlertTriangle, Compass, Bell, Volume2,
  type LucideIcon,
} from 'lucide-react';
import { useStorage, type Theme } from './storage';
import { Header } from './Common';
import { CategoriesSection } from './CategoriesSection';
import { russianVoices, speak, speechAvailable } from '@/services/voice';
import { VoiceInput } from './VoiceInput';
import { repository } from '@/db/repository';
import type { ChatMessage } from '@/domain/models';
import { localISOTimestamp } from '@/domain/dates';
import { ConfirmDialog } from './ConfirmDialog';
import { parseCommand } from '@/bot/parser';
import { executeCommand, type PendingAction } from '@/bot/executor';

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
    lead="Полный раздел появится на этапе 6. Пока настроение и стресс можно записать через чат."
    points={['Настроение и стресс по шкале от 1 до 5', 'Рекомендации по нагрузке без ИИ', 'График настроения и выполненных задач']}
  />
);

export function ChatPage() {
  const { status } = useStorage();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const historyEndRef = useRef<HTMLDivElement | null>(null);
  const executeImmediately = status.kind === 'ready' && status.settings.executeImmediately;

  useEffect(() => {
    let alive = true;
    repository.chatMessages.list().then((items) => {
      if (alive) setMessages(items.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)));
    }).catch((err: unknown) => {
      if (alive) setError(err instanceof Error ? err.message : String(err));
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const submit = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    try {
      const userCreatedAt = localISOTimestamp();
      await repository.chatMessages.create({
        id: crypto.randomUUID(), role: 'user', text, createdAt: userCreatedAt,
      });
      const result = await executeCommand(parseCommand(text), repository, pendingAction);
      const replyTime = new Date();
      const replyTimestamp = replyTime.getTime() > Date.parse(userCreatedAt)
        ? localISOTimestamp(replyTime)
        : localISOTimestamp(new Date(Date.parse(userCreatedAt) + 1));
      await repository.chatMessages.create({
        id: crypto.randomUUID(), role: 'bot', text: result.reply, createdAt: replyTimestamp,
      });
      setPendingAction(result.pending);
      const items = await repository.chatMessages.list();
      setMessages(items.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)));
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const onVoiceTranscript = (text: string) => {
    const transcript = text.slice(0, 1000);
    setDraft(transcript);
    if (executeImmediately) void submit(transcript);
  };

  const clearHistory = async () => {
    const items = await repository.chatMessages.list();
    await Promise.all(items.map((item) => repository.chatMessages.remove(item.id)));
    setMessages([]);
    setPendingAction(null);
  };

  return (
    <>
      <Header
        eyebrow="Чат"
        title="Разговор с планировщиком"
        lead="Пишите или диктуйте команды обычным языком. Все действия выполняются локально, без ИИ и внешних сервисов."
      />
      <section className="card chat-panel rise" data-testid="chat-page">
        {messages.length > 0 && (
          <div className="chat-toolbar">
            <span className="page-lead">История хранится на этом устройстве.</span>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(true)} data-testid="button-clear-chat">
              Очистить чат
            </button>
          </div>
        )}
        <div className="chat-history" aria-live="polite" data-testid="chat-history">
          {loading && <p className="page-lead">Загружаем историю…</p>}
          {!loading && messages.length === 0 && (
            <div className="chat-empty">
              <MessageCircle size={25} aria-hidden="true" />
              <p>Здесь появятся ваши сообщения.</p>
              <span>Напишите «помощь», чтобы посмотреть команды.</span>
            </div>
          )}
          {messages.map((message) => (
            <article className={`chat-message ${message.role}`} key={message.id} data-testid={`chat-message-${message.id}`}>
              <span className="chat-role">{message.role === 'user' ? 'Вы' : 'Планировщик'}</span>
              <p>{message.text}</p>
              <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time>
            </article>
          ))}
          <div ref={historyEndRef} />
        </div>
        {error && <div className="alert" role="alert" data-testid="chat-error">{error}</div>}
        <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); void submit(draft); }}>
          <label className="field">
            <span>Сообщение</span>
            <textarea
              className="textarea"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Например: что у меня на сегодня?"
              maxLength={1000}
              data-testid="input-chat-message"
            />
          </label>
          <div className="chat-composer-actions">
            <VoiceInput onTranscript={onVoiceTranscript} testid="chat-voice-input" />
            <button type="submit" className="btn btn-cta" disabled={sending || !draft.trim()} data-testid="button-chat-send">
              {sending ? 'Отправляем…' : 'Отправить'}
            </button>
          </div>
          {executeImmediately && <p className="page-lead chat-auto-send">Голосовые сообщения отправляются сразу после распознавания.</p>}
        </form>
      </section>
      {confirmClear && (
        <ConfirmDialog
          title="Очистить историю чата?"
          confirmLabel="Удалить сообщения"
          onClose={() => setConfirmClear(false)}
          onConfirm={clearHistory}
        >
          <p>Все сообщения чата будут удалены с этого устройства. Задачи и другие данные не изменятся.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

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
  const { status, setTheme, patchSettings, saving, saveError } = useStorage();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => russianVoices());
  const [permission, setPermission] = useState(() => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const [serviceWorkerAvailable, setServiceWorkerAvailable] = useState(() => 'serviceWorker' in navigator);
  const [capabilityMessage, setCapabilityMessage] = useState('');
  useEffect(() => {
    if (!speechAvailable()) return;
    const update = () => setVoices(russianVoices());
    window.speechSynthesis.addEventListener('voiceschanged', update);
    update();
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  if (status.kind !== 'ready') return null;
  const current = status.settings.theme;
  const settings = status.settings;
  const turnVoiceOn = () => {
    const voice = voices.find((item) => item.voiceURI === settings.voiceURI) ?? voices[0];
    if (!voice) {
      setCapabilityMessage('В этом браузере нет доступного русского голоса. Другие функции приложения работают.');
      return;
    }
    if (!speak('Голосовые напоминания включены.', { ...settings, voiceURI: voice.voiceURI })) {
      setCapabilityMessage('Браузер не разрешил озвучивание. Нажмите ещё раз или проверьте настройки звука.');
      return;
    }
    setCapabilityMessage('');
    void patchSettings({ voiceEnabled: true, voiceURI: voice.voiceURI }).then((saved) => {
      if (!saved) setCapabilityMessage('Голос включён, но сохранить настройку не удалось.');
    });
  };
  const changeNotifications = async (enabled: boolean) => {
    setCapabilityMessage('');
    if (!enabled) {
      await patchSettings({ notificationsEnabled: false });
      return;
    }
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      setCapabilityMessage('Системные уведомления не поддерживаются этим браузером. Баннеры приложения продолжат работать.');
      return;
    }
    if (!('serviceWorker' in navigator)) {
      setServiceWorkerAvailable(false);
      setCapabilityMessage('Браузер не поддерживает Service Worker для системных уведомлений. Напоминания в приложении продолжат работать.');
      return;
    }
    try {
      let result = Notification.permission;
      if (result === 'default') result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        await patchSettings({ notificationsEnabled: false });
        setCapabilityMessage(result === 'denied'
          ? 'Системные уведомления запрещены в настройках браузера. Баннеры и другие функции приложения продолжат работать.'
          : 'Разрешение на системные уведомления не получено. Баннеры в приложении продолжат работать.');
        return;
      }
      setServiceWorkerAvailable(true);
      await patchSettings({ notificationsEnabled: true });
    } catch {
      await patchSettings({ notificationsEnabled: false });
      setCapabilityMessage('Браузер не смог запросить разрешение. Баннеры приложения продолжат работать.');
    }
  };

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
      <section className="card pad rise" style={{ animationDelay: '90ms', marginBottom: 16 }} data-testid="settings-reminders">
        <div className="reminder-title">
          <Bell size={20} color="var(--link)" aria-hidden="true" />
          <h2>Напоминания</h2>
        </div>
        <p className="page-lead" style={{ marginTop: 6, fontSize: 14 }}>
          Напоминания работают, пока приложение открыто. Push при закрытом приложении без сервера не поддерживается.
        </p>
        <label className="settings-switch" style={{ marginTop: 16 }}>
          <input
            type="checkbox"
            role="switch"
            checked={settings.notificationsEnabled}
            onChange={(event) => void changeNotifications(event.target.checked)}
            data-testid="switch-notifications"
          />
          <span>Системные уведомления</span>
        </label>
        <p className="page-lead" style={{ marginTop: 8, fontSize: 13 }} data-testid="text-notification-capability">
          {permission === 'granted' && serviceWorkerAvailable
            ? 'Разрешение получено. При срабатывании появится уведомление браузера.'
            : permission === 'denied'
              ? 'Уведомления запрещены браузером. Их можно разрешить в настройках сайта.'
              : permission === 'unsupported' || !serviceWorkerAvailable
                ? 'Системные уведомления недоступны в этом браузере; внутри приложения напоминания продолжат работать.'
                : 'Разрешение будет запрошено после включения этой настройки.'}
        </p>
        <div className="reminder-title" style={{ marginTop: 22 }}>
          <Volume2 size={20} color="var(--link)" aria-hidden="true" />
          <h2>Озвучка</h2>
        </div>
        <label className="settings-switch" style={{ marginTop: 14 }}>
          <input
            type="checkbox"
            role="switch"
            checked={settings.voiceEnabled}
            disabled={!voices.length}
            onChange={(event) => {
              if (event.target.checked) turnVoiceOn();
              else {
                if (speechAvailable()) window.speechSynthesis.cancel();
                void patchSettings({ voiceEnabled: false });
              }
            }}
            data-testid="switch-voice"
          />
          <span>Озвучивать напоминания</span>
        </label>
        {voices.length > 0 && (
          <>
            <label className="field" style={{ marginTop: 14, maxWidth: 520 }}>
              <span>Русский голос</span>
              <select
                className="select"
                value={settings.voiceURI ?? voices[0].voiceURI}
                onChange={(event) => void patchSettings({ voiceURI: event.target.value })}
                data-testid="select-voice"
              >
                {voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
              </select>
            </label>
            <div className="grid2" style={{ marginTop: 14 }}>
              <label className="field">
                <span>Громкость · {Math.round(settings.voiceVolume * 100)}%</span>
                <input className="range" type="range" min="0" max="1" step="0.05" value={settings.voiceVolume}
                  onChange={(event) => void patchSettings({ voiceVolume: Number(event.target.value) })} data-testid="range-voice-volume" />
              </label>
              <label className="field">
                <span>Скорость · {settings.voiceRate.toFixed(1)}×</span>
                <input className="range" type="range" min="0.5" max="2" step="0.1" value={settings.voiceRate}
                  onChange={(event) => void patchSettings({ voiceRate: Number(event.target.value) })} data-testid="range-voice-rate" />
              </label>
            </div>
          </>
        )}
        <p className="page-lead" style={{ marginTop: 8, fontSize: 13 }} data-testid="text-voice-capability">
          {voices.length
            ? 'Русский голос запускается после нажатия «Включить голос» на главном экране или включения этой настройки.'
            : 'Русский голос недоступен в этом браузере. Озвучка выключена; напоминания и остальные функции продолжают работать.'}
        </p>
        <div className="settings-switch-wrap">
          <label className="settings-switch">
            <input
              type="checkbox"
              role="switch"
              checked={settings.executeImmediately}
              disabled={saving}
              onChange={(event) => void patchSettings({ executeImmediately: event.target.checked })}
              data-testid="switch-execute-immediately"
            />
            <span>Выполнять голосовые команды сразу</span>
          </label>
          <p className="page-lead" style={{ margin: '5px 0 0', fontSize: 13 }}>
            В чате распознанный текст будет отправлен без нажатия «Отправить» и обработан локальным ботом.
          </p>
        </div>
        {capabilityMessage && <div className="alert info" role="status" style={{ marginTop: 12 }} data-testid="text-reminder-capability-message">{capabilityMessage}</div>}
        {saving && <p className="page-lead" aria-live="polite" style={{ marginTop: 8, fontSize: 13 }}>Сохраняем настройки…</p>}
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

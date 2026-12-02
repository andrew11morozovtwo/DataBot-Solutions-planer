import { useState } from 'react';
import { Download, Smartphone, Check } from 'lucide-react';
import { usePwa } from './Pwa';

export function PwaInstallSection() {
  const { canInstall, installed, install } = usePwa();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const installApp = async () => {
    setBusy(true);
    setMessage('');
    try {
      const outcome = await install();
      setMessage(outcome === 'accepted'
        ? 'Приложение добавлено на устройство.'
        : outcome === 'dismissed'
          ? 'Установка не завершена. Её можно запустить позже в меню браузера.'
          : 'В этом браузере используйте меню: «Установить приложение» или «На экран Домой».');
    } catch {
      setMessage('Браузер не смог начать установку. Попробуйте через меню браузера.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card pad rise pwa-install-section" data-testid="settings-pwa">
      <div className="pwa-section-heading">
        <div className="pwa-section-icon" aria-hidden="true">
          {installed ? <Check size={19} /> : <Smartphone size={19} />}
        </div>
        <div>
          <h2>Приложение на устройстве</h2>
          <p className="page-lead">
            {installed
              ? 'DataBot установлен и может открываться отдельно от браузера.'
              : 'Установите планировщик, чтобы открывать его с главного экрана.'}
          </p>
        </div>
      </div>
      {canInstall ? (
        <button type="button" className="btn btn-cta" onClick={() => void installApp()} disabled={busy} data-testid="button-install-pwa">
          <Download size={16} aria-hidden="true" />
          {busy ? 'Готовим установку…' : 'Установить приложение'}
        </button>
      ) : !installed ? (
        <p className="pwa-install-help">
          Если кнопка установки недоступна, откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».
          На iPhone и iPad в Safari нажмите «Поделиться», затем «На экран Домой».
        </p>
      ) : null}
      {message && <p className="pwa-install-message" role="status" data-testid="status-pwa-install">{message}</p>}
    </section>
  );
}

import '@fontsource/inter/cyrillic-400.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/cyrillic-600.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/montserrat/cyrillic-600.css';
import '@fontsource/montserrat/cyrillic-700.css';
import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/latin-700.css';
import { lazy, Suspense } from 'react';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { StorageProvider, useStorage } from '@/ui/storage';
import { Shell } from '@/ui/Shell';
import { Logo } from '@/ui/Logo';
import { PwaProvider } from '@/ui/Pwa';
import { NotFoundPage } from '@/ui/NotFoundPage';
import { routeLoaders } from '@/ui/pageLoaders';
import { ReminderRuntime } from '@/services/ReminderRuntime';

const TasksPage = lazy(routeLoaders['/']);
const ProjectsPage = lazy(routeLoaders['/projects']);
const StatePage = lazy(routeLoaders['/state']);
const ChatPage = lazy(routeLoaders['/chat']);
const SettingsPage = lazy(routeLoaders['/settings']);

function Gate() {
  const { status, retry } = useStorage();

  if (status.kind === 'loading') {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24 }} aria-busy="true">
        <div style={{ width: 'min(420px, 100%)', display: 'grid', gap: 14 }}>
          <Logo size={44} />
          <span className="sr-only">Открываем локальное хранилище</span>
          <div className="skeleton" style={{ height: 28, width: '60%' }} />
          <div className="skeleton" style={{ height: 14, width: '90%' }} />
          <div className="skeleton" style={{ height: 120, borderRadius: 14 }} />
        </div>
      </div>
    );
  }

  if (status.kind === 'error') {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <section className="card pad" role="alert" style={{ maxWidth: 480 }} data-testid="status-storage-error">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: 'var(--danger)' }}>
            <AlertTriangle size={22} aria-hidden="true" />
            <h1 style={{ fontSize: 20, fontWeight: 700 }}>Хранилище недоступно</h1>
          </div>
          <p className="page-lead" style={{ marginTop: 10 }}>
            Не удалось открыть локальную базу данных. Ничего не сохранено. Возможно, браузер в приватном режиме или запретил хранение данных для сайта.
          </p>
          <pre style={{ fontSize: 12, color: 'var(--muted)', background: 'var(--bg)', padding: 12, borderRadius: 10, whiteSpace: 'pre-wrap', margin: '14px 0' }} data-testid="text-storage-error">
            {status.message}
          </pre>
          <button type="button" className="btn btn-cta" onClick={retry} data-testid="button-retry-storage">
            <RotateCcw size={16} aria-hidden="true" /> Попробовать снова
          </button>
        </section>
      </div>
    );
  }

  return (
    <Shell>
      <ReminderRuntime />
      <Suspense fallback={<section className="card pad page-loading" aria-busy="true" data-testid="status-page-loading">Открываем раздел…</section>}>
        <Switch>
          <Route path="/" component={TasksPage} />
          <Route path="/projects" component={ProjectsPage} />
          <Route path="/state" component={StatePage} />
          <Route path="/chat" component={ChatPage} />
          <Route path="/settings" component={SettingsPage} />
          <Route component={NotFoundPage} />
        </Switch>
      </Suspense>
    </Shell>
  );
}

function App() {
  return (
    <PwaProvider>
      <StorageProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Gate />
        </WouterRouter>
      </StorageProvider>
    </PwaProvider>
  );
}

export default App;

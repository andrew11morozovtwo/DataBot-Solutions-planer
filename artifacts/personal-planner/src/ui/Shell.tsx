import type { ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { CalendarDays, FolderKanban, Activity, MessageCircle, Settings as Cog, type LucideIcon } from 'lucide-react';
import { Logo } from './Logo';
import { preloadRoute } from './pageLoaders';
import { usePwa } from './Pwa';

export const NAV: { href: string; label: string; icon: LucideIcon; soon?: boolean }[] = [
  { href: '/', label: 'Сегодня', icon: CalendarDays },
  { href: '/projects', label: 'Проекты', icon: FolderKanban },
  { href: '/state', label: 'Состояние', icon: Activity },
  { href: '/chat', label: 'Чат', icon: MessageCircle },
  { href: '/settings', label: 'Настройки', icon: Cog },
];

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const { online } = usePwa();
  const preload = (href: string) => {
    if (href === loc) return;
    void preloadRoute(href).catch((error: unknown) => {
      console.warn(`Не удалось заранее загрузить страницу ${href}.`, error);
    });
  };
  return (
    <div className="app">
      <aside className="sidebar" aria-label="Основная навигация">
        <Link href="/" className="brand" data-testid="link-home">
          <Logo />
          <span>
            <b>DataBot</b>
            <small>Личный планировщик</small>
          </span>
        </Link>
        <nav className="nav">
          {NAV.map(({ href, label, icon: Icon, soon }) => (
            <Link
              key={href}
              href={href}
              className="nav-item"
              aria-current={loc === href ? 'page' : undefined}
              data-testid={`link-nav-${href.slice(1) || 'today'}`}
              onMouseEnter={() => preload(href)}
              onFocus={() => preload(href)}
            >
              <Icon size={19} strokeWidth={2} aria-hidden="true" />
              {label}
              {soon && <span className="soon">скоро</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          Ваше личное пространство. Данные хранятся только на этом устройстве.
        </div>
      </aside>

      <main className="main">
        <div className="container">
          <div className="mobile-top">
            <Logo size={30} />
            <b className="head" style={{ fontSize: 15 }}>DataBot</b>
          </div>
          {!online && (
            <div className="offline-banner" role="status" data-testid="status-offline">
              Нет сети. Планировщик работает с сохранёнными на этом устройстве данными.
            </div>
          )}
          {children}
        </div>
      </main>

      <nav className="bottom-nav" aria-label="Основная навигация">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={loc === href ? 'page' : undefined}
            data-testid={`link-tab-${href.slice(1) || 'today'}`}
          >
            <Icon aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

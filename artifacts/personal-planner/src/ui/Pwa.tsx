import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

interface PwaContextValue {
  canInstall: boolean;
  installed: boolean;
  online: boolean;
  install: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

function isStandalone(): boolean {
  const safariNavigator = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || safariNavigator.standalone === true;
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const updateOnline = () => setOnline(navigator.onLine);
    const updateInstalled = () => setInstalled(isStandalone());
    const beforeInstall = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const appInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };

    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('beforeinstallprompt', beforeInstall);
    window.addEventListener('appinstalled', appInstalled);
    media.addEventListener('change', updateInstalled);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('beforeinstallprompt', beforeInstall);
      window.removeEventListener('appinstalled', appInstalled);
      media.removeEventListener('change', updateInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!prompt) return 'unavailable' as const;
    const currentPrompt = prompt;
    setPrompt(null);
    await currentPrompt.prompt();
    const choice = await currentPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    return choice.outcome;
  }, [prompt]);

  return (
    <PwaContext.Provider value={{ canInstall: !!prompt && !installed, installed, online, install }}>
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa(): PwaContextValue {
  const context = useContext(PwaContext);
  if (!context) throw new Error('usePwa must be used inside PwaProvider');
  return context;
}

import React from 'react';
import {ArrowLeft, Moon, Sun} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {AdultAuthGate} from '../components/AdultAuthGate';
import {AdultManagementPanel} from '../components/AdultManagementPanel';
import {OfflineBanner} from '../components/PWAInstallButton';

export const AdultCompanionView: React.FC = () => {
  const {setMode, settings, updateSettings} = useApp();

  return (
    <div className="min-h-screen bg-canvas dark:bg-canvas-dark text-slate-900 dark:text-slate-100 flex flex-col">
      <OfflineBanner />
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-surface-dark/90 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Kids Playground"
            className="h-8 w-8 rounded-lg shrink-0"
          />
          <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap truncate">
            Kids Playground Companion
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-label="Toggle theme"
            onClick={() => updateSettings({theme: settings.theme === 'dark' ? 'light' : 'dark'})}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMode('playground')}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Playground</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <AdultAuthGate
          title="Adult Companion Sign-In"
          subtitle="Manage linked children, friend approvals, Explore websites, shared content moderation, and expiration windows from your own device."
        >
          <AdultManagementPanel isCompanion={true} />
        </AdultAuthGate>
      </main>
    </div>
  );
};

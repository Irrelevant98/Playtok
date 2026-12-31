import React, {useState} from 'react';
import {Download, Share, Smartphone, WifiOff, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handlePress = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePress}
        className={`flex items-center justify-center gap-2 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'min-h-[40px] px-3 py-1.5 text-xs bg-ink text-white hover:bg-ink/90 dark:bg-white dark:text-ink dark:hover:bg-slate-100'
            : 'w-full min-h-[44px] px-4 py-2.5 text-sm bg-ink text-white hover:bg-ink/90 dark:bg-coral dark:hover:bg-coral-hover'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{isIOS ? 'Install on iPad / iPhone' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Kids Playground icon"
                  className="h-12 w-12 rounded-xl"
                />
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Install Kids Playground
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Launch full-screen from your home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-200">
                <p className="text-slate-600 dark:text-slate-300">
                  Safari on iPhone and iPad installs apps through the Share menu:
                </p>
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li className="leading-relaxed">
                    Tap the <Share className="inline h-4 w-4 mx-0.5 text-cobalt" />{' '}
                    <strong>Share</strong> button in the Safari toolbar.
                  </li>
                  <li className="leading-relaxed">
                    Scroll down and select <strong>Add to Home Screen</strong>.
                  </li>
                  <li className="leading-relaxed">
                    Tap <strong>Add</strong>. Playground opens standalone with offline support for
                    saved creations, music, and built-in games.
                  </li>
                </ol>
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                  Note: iOS Safari does not support background push sync while closed. Cloud updates
                  refresh automatically whenever you open the app online.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-200">
                <div className="flex items-start gap-3">
                  <Smartphone className="h-5 w-5 mt-0.5 text-coral shrink-0" />
                  <p>
                    Open your browser menu (<strong>Chrome</strong>, <strong>Edge</strong>, or{' '}
                    <strong>Samsung Internet</strong>) and select{' '}
                    <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </p>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                  Once installed, Kids Playground launches in standalone mode with its own icon and
                  caches the app shell for reliable offline play.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-amber-600 text-white px-4 py-2 text-xs font-medium"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        Offline Mode — Saved creations, Watch guides, Music, and Play games work locally. Cloud
        sync and Explore websites need internet.
      </span>
    </div>
  );
};

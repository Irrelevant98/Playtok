import React from 'react';
import {
  BookOpen,
  Lock,
  Moon,
  ScanLine,
  Settings,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {getReadingCopy} from '../lib/readingCopy';

interface TopSettingsBarProps {
  open: boolean;
  onClose: () => void;
  /** Dark translucent styling for the full-screen For You vertical video feed */
  overlay?: boolean;
}

export const TopSettingsBar: React.FC<TopSettingsBarProps> = ({
  open,
  onClose,
  overlay = false,
}) => {
  const {
    section,
    setSection,
    setMode,
    settings,
    updateSettings,
    childrenProfiles,
    activeChild,
    adultUnlocked,
    lockAdultSession,
    setOpenQrScannerModal,
    setOpenAccessibilityDrawer,
    readingLevel,
  } = useApp();

  if (!open) return null;

  const copy = getReadingCopy(readingLevel);

  const isManageOpen = section === 'adult-section';

  return (
    <div
      role="region"
      aria-label="Settings bar"
      className={
        overlay
          ? 'fixed top-16 left-0 right-0 z-[45] transform-gpu px-3 sm:px-6 pt-1 pointer-events-auto'
          : 'sticky top-14 z-30 border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md'
      }
    >
      <div
        className={
          overlay
            ? 'max-w-3xl mx-auto rounded-2xl border border-white/15 bg-neutral-950/90 backdrop-blur-xl text-white p-3 shadow-2xl'
            : 'max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5'
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-1 ${
                overlay ? 'text-white/60' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </span>

            {/* Password-Protected Management Controls */}
            <button
              type="button"
              onClick={() => {
                setMode('playground');
                setSection('adult-section');
                onClose();
              }}
              aria-label="Open protected controls"
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isManageOpen
                  ? 'bg-coral text-white'
                  : overlay
                    ? 'bg-white/15 text-white hover:bg-white/25'
                    : 'bg-ink text-white dark:bg-coral hover:opacity-95'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Manage</span>
            </button>

            {/* Full-Screen Companion View (also password-gated) */}
            <button
              type="button"
              onClick={() => {
                onClose();
                setMode('companion');
              }}
              aria-label="Open companion view"
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                overlay
                  ? 'border-white/20 text-white hover:bg-white/10'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-dark text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Companion</span>
            </button>

            {/* Quick Lock when unlocked */}
            {adultUnlocked && (
              <button
                type="button"
                onClick={() => {
                  lockAdultSession();
                  onClose();
                }}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  overlay
                    ? 'border-white/20 text-white/90 hover:bg-white/10'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-dark text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Lock</span>
              </button>
            )}

            {/* Reading & Display Accessibility Drawer */}
            <button
              type="button"
              onClick={() => {
                onClose();
                setOpenAccessibilityDrawer(true);
              }}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                overlay
                  ? 'border-white/20 text-white hover:bg-white/10'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-dark text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>{copy.accessibility.buttonLabel}</span>
            </button>

            {/* Scan QR Invite */}
            <button
              type="button"
              onClick={() => {
                onClose();
                setOpenQrScannerModal(true);
              }}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                overlay
                  ? 'border-white/20 text-white/90 hover:bg-white/10'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-dark text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>Scan QR</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() =>
                updateSettings({theme: settings.theme === 'dark' ? 'light' : 'dark'})
              }
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                overlay
                  ? 'border-white/20 text-white/90 hover:bg-white/10'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-dark text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {settings.theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Dark</span>
                </>
              )}
            </button>

            {/* Child Profile Switcher */}
            {childrenProfiles.length > 0 && (
              <select
                aria-label="Switch child profile"
                value={activeChild.childId}
                onChange={(e) => updateSettings({activeChildId: e.target.value})}
                className={`min-h-[36px] rounded-xl border px-2.5 text-xs font-semibold cursor-pointer ${
                  overlay
                    ? 'border-white/20 bg-white/10 text-white'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-dark text-slate-800 dark:text-slate-100'
                }`}
              >
                {childrenProfiles.map((c) => (
                  <option
                    key={c.childId}
                    value={c.childId}
                    className="text-slate-900 bg-white dark:text-white dark:bg-slate-900"
                  >
                    Child: {c.displayName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings bar"
            className={`min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center cursor-pointer ${
              overlay
                ? 'text-white/70 hover:bg-white/10 hover:text-white'
                : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

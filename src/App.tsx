import React from 'react';
import {
  BookOpen,
  Compass,
  Gamepad2,
  Home,
  Inbox,
  Moon,
  Music2,
  PlaySquare,
  Plus,
  ScanLine,
  Settings,
  Sun,
  User,
  Users,
} from 'lucide-react';
import {AppProvider, useApp} from './hooks/useAppContext';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineBanner, PWAInstallButton} from './components/PWAInstallButton';
import {QrScannerModal} from './components/QrModals';
import {MediaPlayerModal} from './components/MediaPlayerModal';
import {StoryViewerModal} from './components/StoryViewerModal';
import {AccessibilityDrawer} from './components/AccessibilityDrawer';
import {ReadAloudButton} from './components/ReadAloudButton';
import {ChildNotificationBell} from './components/ChildNotificationBell';
import {TopSettingsBar} from './components/TopSettingsBar';
import {TimeLimitOverlay} from './components/TimeLimitOverlay';
import {getReadingCopy} from './lib/readingCopy';
import {ForYouSection} from './sections/ForYouSection';
import {WatchSection} from './sections/WatchSection';
import {MusicSection} from './sections/MusicSection';
import {PlaySection} from './sections/PlaySection';
import {CreateSection} from './sections/CreateSection';
import {ExploreSection} from './sections/ExploreSection';
import {MySpaceSection} from './sections/MySpaceSection';
import {FriendsSection} from './sections/FriendsSection';
import {InboxSection} from './sections/InboxSection';
import {AdultSection} from './sections/AdultSection';
import {AdultCompanionView} from './sections/AdultCompanionView';
import type {PlaygroundSection} from './types';

const PRIMARY_NAV: {
  id: PlaygroundSection;
  label: string;
  Icon: React.ComponentType<{className?: string}>;
}[] = [
  {id: 'for-you', label: 'For You', Icon: Home},
  {id: 'friends', label: 'Friends', Icon: Users},
  {id: 'create', label: 'Create', Icon: Plus},
  {id: 'inbox', label: 'Inbox', Icon: Inbox},
  {id: 'my-space', label: 'Profile', Icon: User},
];

const SECONDARY_NAV: {
  id: PlaygroundSection;
  label: string;
  Icon: React.ComponentType<{className?: string}>;
}[] = [
  {id: 'watch', label: 'Watch Library', Icon: PlaySquare},
  {id: 'music', label: 'Music Studio', Icon: Music2},
  {id: 'play', label: 'Play Games', Icon: Gamepad2},
  {id: 'explore', label: 'Explore Sites', Icon: Compass},
];

const PlaygroundShell: React.FC = () => {
  const {
    ready,
    mode,
    setMode,
    section,
    setSection,
    settings,
    updateSettings,
    childrenProfiles,
    activeChild,
    friendRequests,
    unreadChildNotificationCount,
    playgroundLockReason,
    setOpenQrScannerModal,
    setOpenAccessibilityDrawer,
    activeAccessibilityPrefs,
    readingLevel,
    toast,
  } = useApp();

  const copy = getReadingCopy(readingLevel);
  const showPictureCues = activeAccessibilityPrefs.pictureSupportedNav;

  const [settingsBarOpen, setSettingsBarOpen] = React.useState(false);

  React.useEffect(() => {
    setSettingsBarOpen(false);
  }, [section, mode]);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-white">
        <div className="flex flex-col items-center gap-3">
          <img src="/pwa-192x192.png" alt="Kids Playground" className="h-14 w-14 rounded-2xl" />
          <p className="font-display text-lg font-semibold">Kids Playground</p>
        </div>
      </div>
    );
  }

  if (mode === 'companion') {
    return (
      <>
        <AdultCompanionView />
        <QrScannerModal />
        <MediaPlayerModal />
        <StoryViewerModal />
        <AccessibilityDrawer />
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl px-4 py-3 text-xs font-medium text-white shadow-lg flex items-center gap-2 ${
              toast.tone === 'success'
                ? 'bg-teal-700'
                : toast.tone === 'warning'
                  ? 'bg-amber-700'
                  : 'bg-ink'
            }`}
          >
            <span className="flex-1">{toast.text}</span>
            <ReadAloudButton text={toast.text} label="Listen" compact overlay />
          </div>
        )}
      </>
    );
  }

  const isImmersiveFeed = section === 'for-you';
  const currentSectionCopy = copy.sections[section] || copy.sections['for-you'];
  const pendingFriendsCount = friendRequests.filter(
    (f) =>
      f.status === 'pending' &&
      !f.blocked &&
      !f.childDeclined &&
      !f.requesterChildWithdrawn &&
      f.recipientChildConsent !== 'declined',
  ).length;
  const inboxBadgeCount = unreadChildNotificationCount + pendingFriendsCount;

  const renderSection = () => {
    switch (section) {
      case 'for-you':
        return <ForYouSection />;
      case 'friends':
        return <FriendsSection />;
      case 'create':
        return <CreateSection />;
      case 'inbox':
        return <InboxSection />;
      case 'my-space':
        return <MySpaceSection />;
      case 'watch':
        return <WatchSection />;
      case 'music':
        return <MusicSection />;
      case 'play':
        return <PlaySection />;
      case 'explore':
        return <ExploreSection />;
      case 'adult-section':
        return <AdultSection />;
      default:
        return <ForYouSection />;
    }
  };

  return (
    <div
      className={`min-h-[100dvh] flex ${
        isImmersiveFeed
          ? 'bg-black text-white'
          : 'bg-canvas dark:bg-canvas-dark text-slate-900 dark:text-slate-100'
      }`}
    >
      {/* Desktop / Wide Tablet Left Navigation Rail */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:w-60 xl:w-64 lg:shrink-0 sticky top-0 h-screen p-4 border-r transition-colors ${
          isImmersiveFeed
            ? 'bg-neutral-950 border-white/10 text-white'
            : 'bg-white dark:bg-surface-dark border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
        }`}
      >
        <button
          type="button"
          onClick={() => setSection('for-you')}
          className="flex items-center gap-3 px-2 py-2 text-left cursor-pointer"
        >
          <img
            src="/pwa-192x192.png"
            alt="Kids Playground"
            className="h-9 w-9 rounded-xl shrink-0"
          />
          <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
            Kids Playground
          </span>
        </button>

        <nav className="mt-5 flex-1 space-y-1 overflow-y-auto scrollbar-none" aria-label="Primary">
          {PRIMARY_NAV.map(({id, label, Icon}) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`w-full min-h-[44px] px-3 rounded-2xl flex items-center justify-between gap-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  id === 'create'
                    ? active
                      ? 'bg-coral text-white'
                      : isImmersiveFeed
                        ? 'bg-coral/90 hover:bg-coral text-white'
                        : 'bg-coral text-white hover:bg-coral-hover'
                    : active
                      ? isImmersiveFeed
                        ? 'bg-white/15 text-white'
                        : 'bg-ink text-white dark:bg-coral dark:text-white'
                      : isImmersiveFeed
                        ? 'text-white/75 hover:bg-white/10 hover:text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  {id === 'my-space' ? (
                    <span
                      className="h-5 w-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                      style={{backgroundColor: activeChild.avatarColor}}
                    >
                      {activeChild.avatarInitial}
                    </span>
                  ) : (
                    <Icon className="h-5 w-5 shrink-0" />
                  )}
                  <span className="flex items-center gap-1.5">
                    {showPictureCues && (
                      <span aria-hidden="true" className="text-sm leading-none">
                        {copy.sections[id]?.pictureHint}
                      </span>
                    )}
                    <span>{copy.sections[id]?.navLabel || label}</span>
                  </span>
                </span>
                {id === 'inbox' && inboxBadgeCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-coral font-bold">
                    {inboxBadgeCount}
                  </span>
                )}
              </button>
            );
          })}

          <div
            className={`my-3 h-px ${
              isImmersiveFeed ? 'bg-white/10' : 'bg-slate-200 dark:bg-slate-800'
            }`}
          />

          <p
            className={`px-3 pt-1 pb-1 text-[11px] font-medium ${
              isImmersiveFeed ? 'text-white/45' : 'text-slate-400'
            }`}
          >
            More spaces
          </p>

          {SECONDARY_NAV.map(({id, label, Icon}) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? isImmersiveFeed
                      ? 'bg-white/15 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : isImmersiveFeed
                      ? 'text-white/65 hover:bg-white/10 hover:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex items-center gap-1.5">
                  {showPictureCues && (
                    <span aria-hidden="true" className="text-xs leading-none">
                      {copy.sections[id]?.pictureHint}
                    </span>
                  )}
                  <span>{copy.sections[id]?.navLabel || label}</span>
                </span>
              </button>
            );
          })}
        </nav>

        {!isImmersiveFeed && (
          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800">
            <PWAInstallButton />
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {!isImmersiveFeed && <OfflineBanner />}

        {/* Compact Top Bar — Hidden on immersive full-screen For You feed */}
        {!isImmersiveFeed && (
          <header className="sticky top-0 z-40 isolate transform-gpu h-14 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-surface-dark/90 backdrop-blur-md flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="Kids Playground"
                className="h-7 w-7 rounded-lg lg:hidden shrink-0"
              />
              <span className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                {showPictureCues && (
                  <span aria-hidden="true">{currentSectionCopy.pictureHint}</span>
                )}
                <span>{currentSectionCopy.navLabel}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOpenAccessibilityDrawer(true)}
                aria-label={copy.accessibility.buttonLabel}
                title={copy.accessibility.buttonLabel}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span className={activeAccessibilityPrefs.clearIconLabels ? 'inline' : 'hidden sm:inline'}>
                  {copy.accessibility.buttonLabel}
                </span>
              </button>

              <ChildNotificationBell variant="header" />

              <button
                type="button"
                onClick={() => setSettingsBarOpen((v) => !v)}
                aria-label="Open settings bar"
                aria-expanded={settingsBarOpen}
                className={`min-h-[38px] px-2.5 sm:px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  settingsBarOpen || section === 'adult-section'
                    ? 'border-ink bg-ink text-white dark:border-coral dark:bg-coral'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </button>

              <button
                type="button"
                onClick={() => setOpenQrScannerModal(true)}
                aria-label="Scan QR invite"
                className="hidden sm:flex min-h-[38px] px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <ScanLine className="h-4 w-4" />
                <span className="hidden md:inline">Scan QR</span>
              </button>

              <button
                type="button"
                aria-label="Toggle light or dark theme"
                onClick={() =>
                  updateSettings({theme: settings.theme === 'dark' ? 'light' : 'dark'})
                }
                className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {settings.theme === 'dark' ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              {childrenProfiles.length > 0 && (
                <select
                  aria-label="Active child profile"
                  value={activeChild.childId}
                  onChange={(e) => updateSettings({activeChildId: e.target.value})}
                  className="min-h-[38px] rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 sm:px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[84px] sm:max-w-[115px] cursor-pointer"
                >
                  {childrenProfiles.map((c) => (
                    <option key={c.childId} value={c.childId}>
                      {c.displayName}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </header>
        )}

        {!isImmersiveFeed && (
          <TopSettingsBar
            open={settingsBarOpen}
            onClose={() => setSettingsBarOpen(false)}
          />
        )}

        <main
          className={
            isImmersiveFeed
              ? 'flex-1 w-full h-[100dvh] overflow-hidden'
              : 'flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10'
          }
        >
          {renderSection()}
        </main>
      </div>

      {/* Mobile & Tablet TikTok-Style 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Bottom navigation"
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 items-center h-16 pb-safe border-t transition-colors ${
          isImmersiveFeed
            ? 'bg-black/90 border-white/10 text-white backdrop-blur-md'
            : 'bg-white/95 dark:bg-surface-dark/95 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 backdrop-blur-md'
        }`}
      >
        {PRIMARY_NAV.map(({id, label, Icon}) => {
          const active = section === id || (id === 'my-space' && ['watch', 'music', 'play', 'explore', 'adult-section'].includes(section));
          const isCreate = id === 'create';

          if (isCreate) {
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                aria-label="Create"
                className="flex flex-col items-center justify-center min-h-[44px] cursor-pointer group"
              >
                <span className="h-9 w-12 rounded-xl bg-gradient-to-r from-teal-500 via-coral to-amber-500 p-[2px] flex items-center justify-center transition-transform group-active:scale-95 shadow-md">
                  <span
                    className={`h-full w-full rounded-[10px] flex items-center justify-center ${
                      isImmersiveFeed ? 'bg-white text-black' : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                    }`}
                  >
                    <Plus className="h-5 w-5 stroke-[2.6]" />
                  </span>
                </span>
              </button>
            );
          }

          return (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-colors ${
                active
                  ? isImmersiveFeed
                    ? 'text-white'
                    : 'text-coral'
                  : isImmersiveFeed
                    ? 'text-white/55 hover:text-white/85'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {id === 'my-space' ? (
                <span
                  className={`h-6 w-6 rounded-full text-white text-[11px] font-bold flex items-center justify-center ${
                    active ? 'ring-2 ring-coral ring-offset-1 ring-offset-black/20' : 'opacity-90'
                  }`}
                  style={{backgroundColor: activeChild.avatarColor}}
                >
                  {activeChild.avatarInitial}
                </span>
              ) : (
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {id === 'inbox' && inboxBadgeCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-coral text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {inboxBadgeCount}
                    </span>
                  )}
                </span>
              )}
              <span className="text-[10px] font-semibold whitespace-nowrap flex items-center gap-0.5">
                {showPictureCues && (
                  <span aria-hidden="true" className="text-[10px] leading-none">
                    {copy.sections[id]?.pictureHint}
                  </span>
                )}
                <span>{copy.sections[id]?.navLabel || label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <QrScannerModal />
      <MediaPlayerModal />
      <StoryViewerModal />
      <AccessibilityDrawer />
      {playgroundLockReason && section !== 'adult-section' && <TimeLimitOverlay />}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-2xl px-4 py-3 text-xs font-medium text-white shadow-lg flex items-center gap-2 ${
            toast.tone === 'success'
              ? 'bg-teal-700'
              : toast.tone === 'warning'
                ? 'bg-amber-700'
                : 'bg-ink'
          }`}
        >
          <span className="flex-1">{toast.text}</span>
          <ReadAloudButton text={toast.text} label="Listen" compact overlay />
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <PlaygroundShell />
      </AppProvider>
    </ErrorBoundary>
  );
}

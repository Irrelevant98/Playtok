import React, {useState} from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {validateAdultPasswordStrength} from '../lib/localDb';
import {SITE_CATEGORIES, type ApprovedSite, type SiteCategory} from '../types';

export const ExploreSection: React.FC = () => {
  const {
    approvedSites,
    isOnline,
    settings,
    activeChild,
    adultUnlocked,
    hasAdultPassword,
    verifyAdultPasswordAction,
    setupAdultPassword,
  } = useApp();
  const [category, setCategory] = useState<'All' | SiteCategory>('All');
  const [openSite, setOpenSite] = useState<ApprovedSite | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [embedBlockedFallback, setEmbedBlockedFallback] = useState(false);
  const [confirmExternalSite, setConfirmExternalSite] = useState<ApprovedSite | null>(null);
  const [externalGatePw, setExternalGatePw] = useState('');
  const [externalGateConfirmPw, setExternalGateConfirmPw] = useState('');
  const [showExternalGatePw, setShowExternalGatePw] = useState(false);
  const [externalGateVerified, setExternalGateVerified] = useState(false);
  const [externalGateError, setExternalGateError] = useState('');
  const [externalGateBusy, setExternalGateBusy] = useState(false);

  const canLeaveApp = settings.allowExternalLinks && activeChild.externalLinksEnabled;

  const filtered =
    category === 'All'
      ? approvedSites
      : approvedSites.filter((s) => s.category === category);

  const launchSite = (site: ApprovedSite) => {
    setEmbedBlockedFallback(!site.embeddable);
    setFrameKey((k) => k + 1);
    setOpenSite(site);
  };

  if (openSite) {
    return (
      <div className="space-y-4">
        {/* Safe Approved Browser Bar (Read-Only Domain Lock) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-dark p-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setOpenSite(null)}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Library</span>
          </button>

          <div className="flex-1 min-w-[200px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-900 px-3.5 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
            <Lock className="h-3.5 w-3.5 text-teal-600 shrink-0" />
            <span className="font-mono truncate">{openSite.domain}</span>
            <span className="hidden sm:inline text-slate-400">· Approved</span>
          </div>

          {openSite.embeddable && !embedBlockedFallback && (
            <button
              type="button"
              onClick={() => setFrameKey((k) => k + 1)}
              aria-label="Reload page"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}

          {openSite.embeddable && !embedBlockedFallback && (
            <button
              type="button"
              onClick={() => setEmbedBlockedFallback(true)}
              className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Not loading?
            </button>
          )}
        </div>

        {/* Viewer Body */}
        {!isOnline ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-10 text-center space-y-3">
            <WifiOff className="h-8 w-8 text-amber-600 mx-auto" />
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              Internet connection needed
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              <strong>{openSite.title}</strong> is a live website. Reconnect to visit it, or enjoy
              Watch, Music, Play, and Create offline right now.
            </p>
          </div>
        ) : embedBlockedFallback ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-8 sm:p-10 max-w-2xl mx-auto text-center space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
              {openSite.title} cannot open inside an embedded frame
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg mx-auto">
              {openSite.domain} uses browser security rules (<code className="text-xs">X-Frame-Options</code> / CSP)
              that block websites from loading inside another app. Kids Playground never hides this
              failure silently.
            </p>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 text-left text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">
                {openSite.title} · {openSite.category} · {openSite.safeForAges}
              </div>
              <p>{openSite.description}</p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {canLeaveApp ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmExternalSite(openSite);
                    setExternalGatePw('');
                    setExternalGateConfirmPw('');
                    setExternalGateError('');
                    setExternalGateVerified(adultUnlocked);
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-ink text-white dark:bg-coral text-sm font-medium flex items-center gap-2 hover:opacity-90 cursor-pointer"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open Approved Site in Browser Tab</span>
                </button>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  External tab opening is currently turned off by an adult for {activeChild.displayName}.
                </p>
              )}
              <button
                type="button"
                onClick={() => setOpenSite(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                Choose Another Site
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white h-[66vh] min-h-[420px]">
            <iframe
              key={frameKey}
              src={openSite.url}
              title={openSite.title}
              sandbox="allow-scripts allow-forms"
              referrerPolicy="no-referrer"
              className="h-full w-full border-0"
            />
          </div>
        )}

        {/* Explicit Leaving-Playground Warning Modal (Adult-Password Gated) */}
        {confirmExternalSite && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            onClick={() => setConfirmExternalSite(null)}
          >
            <div
              className="max-w-sm w-full rounded-2xl bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Leaving Kids Playground
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                This opens the adult-approved destination{' '}
                <strong>{confirmExternalSite.domain}</strong> in a new browser tab. When finished,
                switch back to Kids Playground.
              </p>

              {externalGateVerified || adultUnlocked ? (
                <div className="flex items-center gap-2.5">
                  <a
                    href={confirmExternalSite.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setConfirmExternalSite(null)}
                    className="flex-1 min-h-[44px] rounded-xl bg-coral text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-coral-hover"
                  >
                    <span>Continue</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setConfirmExternalSite(null)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    Stay Here
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setExternalGateError('');
                    const trimmed = externalGatePw.trim();
                    if (!trimmed) {
                      setExternalGateError('Enter your Adult Password first.');
                      return;
                    }
                    setExternalGateBusy(true);
                    try {
                      if (!hasAdultPassword) {
                        const strength = validateAdultPasswordStrength(trimmed);
                        if (!strength.valid) {
                          setExternalGateError(
                            strength.message || 'Password does not meet security requirements.',
                          );
                          return;
                        }
                        if (trimmed !== externalGateConfirmPw.trim()) {
                          setExternalGateError('Passwords do not match.');
                          return;
                        }
                        await setupAdultPassword(trimmed);
                        setExternalGateVerified(true);
                      } else {
                        const ok = await verifyAdultPasswordAction(trimmed);
                        if (!ok) {
                          setExternalGateError('Incorrect Adult Password.');
                        } else {
                          setExternalGateVerified(true);
                        }
                      }
                    } catch (err) {
                      setExternalGateError(
                        err instanceof Error ? err.message : 'Verification failed.',
                      );
                    } finally {
                      setExternalGateBusy(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {hasAdultPassword
                        ? 'Adult confirmation required before opening an external tab'
                        : 'Set an Adult Password before opening an external browser tab'}
                    </label>
                    <div className="relative">
                      <input
                        type={showExternalGatePw ? 'text' : 'password'}
                        autoComplete={hasAdultPassword ? 'current-password' : 'new-password'}
                        maxLength={128}
                        autoFocus
                        value={externalGatePw}
                        onChange={(e) => {
                          setExternalGatePw(e.target.value);
                          if (externalGateError) setExternalGateError('');
                        }}
                        placeholder={
                          hasAdultPassword
                            ? 'Enter Adult Password'
                            : 'New Adult Password (8+ chars)'
                        }
                        className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 pl-3 pr-10 text-sm text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowExternalGatePw((v) => !v)}
                        aria-label={showExternalGatePw ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[30px] min-w-[30px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                      >
                        {showExternalGatePw ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  {!hasAdultPassword && (
                    <input
                      type={showExternalGatePw ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={128}
                      value={externalGateConfirmPw}
                      onChange={(e) => {
                        setExternalGateConfirmPw(e.target.value);
                        if (externalGateError) setExternalGateError('');
                      }}
                      placeholder="Confirm Adult Password"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                    />
                  )}
                  {externalGateError && (
                    <p className="text-xs font-medium text-coral">{externalGateError}</p>
                  )}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="submit"
                      disabled={externalGateBusy}
                      className="flex-1 min-h-[42px] rounded-xl bg-ink text-white dark:bg-coral text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {externalGateBusy
                        ? 'Checking…'
                        : hasAdultPassword
                          ? 'Verify Adult Password'
                          : 'Save Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmExternalSite(null)}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      Stay Here
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Explore</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Curated websites approved by your household adults. No open search bar or unrestricted
            browsing.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-teal-700 dark:text-teal-400 font-medium">
          <ShieldCheck className="h-4 w-4" />
          <span>{approvedSites.length} approved destinations</span>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
        {(['All', ...SITE_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === cat
                ? 'bg-ink text-white dark:bg-coral'
                : 'bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((site) => (
          <button
            key={site.siteId}
            type="button"
            onClick={() => launchSite(site)}
            className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 flex flex-col justify-between gap-4 hover:border-coral transition-colors cursor-pointer"
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">{site.category}</span>
                <span className="shrink-0">{site.safeForAges}</span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-ink dark:text-white shrink-0">
                  <Globe className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                    {site.title}
                  </h2>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                    {site.domain}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {site.description}
              </p>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="font-medium text-coral">
                {site.embeddable ? 'Open in Safe View' : 'View Safe Launch Info'}
              </span>
              <span className="text-slate-400">
                {site.embeddable ? 'In-app frame' : 'External tab option'}
              </span>
            </div>
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Need a new learning website or game added? Ask your adult to add it in the{' '}
        <strong>Adult Section</strong> or <strong>Adult Companion</strong> app.
      </p>
    </div>
  );
};

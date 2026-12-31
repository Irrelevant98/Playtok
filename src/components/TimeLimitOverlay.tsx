import React, {useState} from 'react';
import {Clock, Eye, EyeOff, Lock, MoonStar, Plus, ShieldCheck, Unlock} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {validateAdultPasswordStrength} from '../lib/localDb';
import {ReadAloudButton} from './ReadAloudButton';

function formatClockTime(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = Number.isFinite(hRaw) ? hRaw : 0;
  const m = Number.isFinite(mRaw) ? mRaw : 0;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const TimeLimitOverlay: React.FC = () => {
  const {
    playgroundLockReason,
    dailyUsedMinutes,
    effectiveDailyLimitMinutes,
    settings,
    adultUnlocked,
    hasAdultPassword,
    setupAdultPassword,
    grantExtraPlaygroundMinutes,
    overrideQuietHoursForToday,
    setSection,
    setMode,
  } = useApp();

  const [showPasswordBox, setShowPasswordBox] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!playgroundLockReason) return null;

  const isQuiet = playgroundLockReason === 'quiet-hours';

  const handleSetupPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    const strength = validateAdultPasswordStrength(trimmed);
    if (!strength.valid) {
      setError(strength.message || 'Password does not meet security requirements.');
      return;
    }
    if (trimmed !== confirmPassword.trim()) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await setupAdultPassword(trimmed);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Adult Password.');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantExtra = async (minutes: number) => {
    if (!adultUnlocked && !password.trim()) {
      setError('Enter your Adult Password first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const ok = await grantExtraPlaygroundMinutes(minutes, password.trim());
      if (!ok) {
        setError('Incorrect Adult Password.');
      } else {
        setPassword('');
        setShowPasswordBox(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOverrideQuiet = async () => {
    if (!adultUnlocked && !password.trim()) {
      setError('Enter your Adult Password first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const ok = await overrideQuietHoursForToday(password.trim());
      if (!ok) {
        setError('Incorrect Adult Password.');
      } else {
        setPassword('');
        setShowPasswordBox(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="playground-lock-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-white/10 backdrop-blur-xl p-6 sm:p-8 text-center shadow-2xl space-y-5">
        <div
          className={`h-16 w-16 mx-auto rounded-3xl flex items-center justify-center shadow-lg ${
            isQuiet ? 'bg-indigo-500/25 text-indigo-200' : 'bg-amber-500/25 text-amber-200'
          }`}
        >
          {isQuiet ? <MoonStar className="h-8 w-8" /> : <Clock className="h-8 w-8" />}
        </div>

        <div className="space-y-2">
          <h1 id="playground-lock-title" className="font-display text-2xl sm:text-3xl font-semibold">
            {isQuiet ? 'Quiet Hours Active' : 'Time for a Break!'}
          </h1>
          <p className="text-sm text-white/80 leading-relaxed">
            {isQuiet
              ? `Kids Playground is resting from ${formatClockTime(settings.quietHoursStart || '20:00')} until ${formatClockTime(settings.quietHoursEnd || '07:00')}. See you in the morning!`
              : `You enjoyed ${dailyUsedMinutes} of ${effectiveDailyLimitMinutes} minutes today. Great job wrapping up screen time!`}
          </p>
          <div className="pt-1 flex justify-center">
            <ReadAloudButton
              text={
                isQuiet
                  ? `Quiet Hours Active. Kids Playground is resting from ${formatClockTime(settings.quietHoursStart || '20:00')} until ${formatClockTime(settings.quietHoursEnd || '07:00')}. See you in the morning!`
                  : `Time for a Break! You enjoyed ${dailyUsedMinutes} of ${effectiveDailyLimitMinutes} minutes today. Great job wrapping up screen time!`
              }
              label="Read aloud"
              overlay
              compact
            />
          </div>
        </div>

        {!showPasswordBox ? (
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPasswordBox(true)}
              className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>Parent Password</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('playground');
                setSection('adult-section');
              }}
              className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl border border-white/20 hover:bg-white/10 text-xs font-medium text-white/90 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Open Settings</span>
            </button>
          </div>
        ) : !hasAdultPassword && !adultUnlocked ? (
          <form
            onSubmit={handleSetupPassword}
            className="rounded-2xl bg-black/35 border border-white/15 p-4 text-left space-y-3"
          >
            <p className="text-xs text-amber-200 flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Create an Adult Password first so only a grown-up can grant extra time or pause quiet hours.
              </span>
            </p>
            <div>
              <label className="block text-[11px] font-medium text-white/75 mb-1">
                New Adult Password
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={128}
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="8+ chars (letters & numbers) or 12+ passphrase"
                  className="w-full min-h-[40px] rounded-xl border border-white/20 bg-white/10 pl-3 pr-10 text-sm text-white placeholder:text-white/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-white/75 mb-1">
                Confirm Adult Password
              </label>
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Re-enter Adult Password"
                className="w-full min-h-[40px] rounded-xl border border-white/20 bg-white/10 px-3 text-sm text-white placeholder:text-white/40"
              />
            </div>

            {error && <p className="text-xs font-medium text-coral">{error}</p>}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-coral text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Save Password & Continue
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPasswordBox(false);
                  setError('');
                  setPassword('');
                  setConfirmPassword('');
                }}
                className="min-h-[38px] px-3 rounded-xl border border-white/20 text-xs text-white/80 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-2xl bg-black/35 border border-white/15 p-4 text-left space-y-3">
            {!adultUnlocked && (
              <div>
                <label className="block text-[11px] font-medium text-white/75 mb-1">
                  Enter Adult Password to grant extra time
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={128}
                    autoFocus
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Adult Password"
                    className="w-full min-h-[40px] rounded-xl border border-white/20 bg-white/10 pl-3 pr-10 text-sm text-white placeholder:text-white/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {error && <p className="text-xs font-medium text-coral">{error}</p>}

            <div className="flex flex-wrap gap-2">
              {isQuiet ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleOverrideQuiet}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-coral text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Allow Today
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGrantExtra(15)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-coral text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>15 min</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGrantExtra(30)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>30 min</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowPasswordBox(false);
                  setError('');
                  setPassword('');
                  setConfirmPassword('');
                }}
                className="min-h-[38px] px-3 rounded-xl border border-white/20 text-xs text-white/80 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

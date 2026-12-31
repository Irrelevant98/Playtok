import React, {useState} from 'react';
import {ChevronDown, Lock, Mail, ShieldCheck} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';

function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as {code?: unknown}).code || '')
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Switch to Sign In instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Choose a password with at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password did not match. Double-check and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error — check your internet connection or use your PIN below.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Could not complete sign-in. Please try again.';
  }
}

export const AdultAuthGate: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({title, subtitle, children}) => {
  const {
    adultUnlocked,
    hasPasscode,
    adultUser,
    pendingPairInvite,
    clearPendingPairInvite,
    signInAdult,
    signInAdultEmail,
    signUpAdultEmail,
    setupAdultPasscode,
    unlockWithPasscode,
    isOnline,
  } = useApp();

  const [showAccountOptions, setShowAccountOptions] = useState(Boolean(pendingPairInvite && !adultUser));
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Strictly enforce session unlock — persisted cloud login never bypasses the PIN lock
  if (adultUnlocked) {
    return <>{children}</>;
  }

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setEmailError('Password must be at least 6 characters.');
      return;
    }
    if (authTab === 'signup' && displayName.trim().length < 2) {
      setEmailError('Enter your name or household label (at least 2 characters).');
      return;
    }
    setEmailBusy(true);
    try {
      if (authTab === 'signup') {
        await signUpAdultEmail(cleanEmail, password, displayName.trim());
      } else {
        await signInAdultEmail(cleanEmail, password);
      }
      setPassword('');
    } catch (err) {
      setEmailError(formatAuthError(err));
    } finally {
      setEmailBusy(false);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pin.trim().length < 4) {
      setError('Use at least 4 digits or characters for the PIN.');
      return;
    }
    setBusy(true);
    try {
      if (!hasPasscode) {
        if (pin !== confirmPin) {
          setError('PINs do not match.');
          return;
        }
        await setupAdultPasscode(pin.trim());
        setPin('');
        setConfirmPin('');
      } else {
        const ok = await unlockWithPasscode(pin.trim());
        if (!ok) setError('Incorrect PIN.');
        else setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8 px-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-dark p-6 sm:p-7">
        {pendingPairInvite && (
          <div className="mb-4 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/35 px-3.5 py-3 flex items-start justify-between gap-2 text-xs text-teal-900 dark:text-teal-200">
            <div>
              <p className="font-semibold">
                Finish pairing {pendingPairInvite.childName ? `${pendingPairInvite.childName}'s device` : 'this device'}
              </p>
              <p className="mt-0.5 text-[11px] opacity-90">
                Sign in with your household Google or email account below to sync approved videos and limits.
              </p>
            </div>
            <button
              type="button"
              onClick={clearPendingPairInvite}
              className="text-[11px] underline shrink-0 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
        <div className="h-11 w-11 rounded-xl bg-ink text-white dark:bg-coral flex items-center justify-center">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {subtitle}
        </p>

        {/* Primary Fast Gate: PIN Lock */}
        <form onSubmit={handlePasscodeSubmit} className="mt-5 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {hasPasscode ? 'Enter PIN' : 'Create a 4+ Digit PIN (first-time lock)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Minimum 4 digits"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 text-sm tracking-widest text-slate-900 dark:text-white"
            />
          </div>

          {!hasPasscode && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Confirm PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Re-enter PIN"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 text-sm tracking-widest text-slate-900 dark:text-white"
              />
            </div>
          )}

          {error && <p className="text-xs font-medium text-coral">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] rounded-xl bg-ink text-white dark:bg-coral text-sm font-medium hover:opacity-95 transition-opacity cursor-pointer"
          >
            {hasPasscode ? 'Unlock' : 'Save PIN & Unlock'}
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Locks automatically whenever you return to the playground.
          </p>
        </form>

        {/* Secondary Cloud Account Sign-In (when not signed in yet, or for first-time account setup) */}
        {!adultUser && (
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setShowAccountOptions((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer py-1"
            >
              <span>Cloud sync sign-in (Google or Email)</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showAccountOptions ? 'rotate-180' : ''}`}
              />
            </button>

            {showAccountOptions && (
              <div className="mt-4 space-y-4">
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={signInAdult}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white text-xs font-medium flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{isOnline ? 'Continue with Google' : 'Google Sign-In requires internet'}</span>
                </button>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('signin');
                        setEmailError(null);
                      }}
                      className={`min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        authTab === 'signin'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('signup');
                        setEmailError(null);
                      }}
                      className={`min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        authTab === 'signup'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  <form onSubmit={handleEmailAuth} className="space-y-2.5">
                    {authTab === 'signup' && (
                      <input
                        type="text"
                        autoComplete="name"
                        maxLength={60}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Household name (e.g. Jordan)"
                        className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                      />
                    )}
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="password"
                      autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password (min 6 characters)"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    {emailError && <p className="text-xs font-medium text-coral">{emailError}</p>}
                    <button
                      type="submit"
                      disabled={!isOnline || emailBusy}
                      className="w-full min-h-[40px] rounded-xl bg-coral text-white text-xs font-medium flex items-center justify-center gap-2 hover:bg-coral-hover disabled:opacity-50 cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>
                        {emailBusy
                          ? authTab === 'signup'
                            ? 'Creating Account…'
                            : 'Signing In…'
                          : authTab === 'signup'
                            ? 'Create Account'
                            : 'Sign In with Email'}
                      </span>
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

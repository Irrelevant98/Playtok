import React, {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {
  BookOpen,
  Contrast,
  Eye,
  Lock,
  Mic,
  RotateCcw,
  Sparkles,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {
  applyReadingLevelPreset,
  createDefaultAccessibilityPreferences,
  type CoreReadingLevel,
  type DyslexiaFont,
  type FontSizeLevel,
  type ReadingLevel,
  type SpacingLevel,
  type TtsSpeed,
} from '../types';
import {getReadingCopy} from '../lib/readingCopy';
import {ReadAloudButton} from './ReadAloudButton';

export const AccessibilityDrawer: React.FC = () => {
  const {
    openAccessibilityDrawer,
    setOpenAccessibilityDrawer,
    activeAccessibilityPrefs,
    updateAccessibilityPrefs,
    readingLevel,
    activeChild,
    showToast,
  } = useApp();

  const copy = getReadingCopy(readingLevel);

  useEffect(() => {
    if (!openAccessibilityDrawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenAccessibilityDrawer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openAccessibilityDrawer, setOpenAccessibilityDrawer]);

  if (!openAccessibilityDrawer || typeof document === 'undefined') return null;

  const prefs = activeAccessibilityPrefs;

  const readingOptions: Array<{
    id: ReadingLevel;
    title: string;
    desc: string;
  }> = [
    {
      id: 'early',
      title: 'Early reader',
      desc: 'Short sentences, familiar words, bigger text, and picture labels.',
    },
    {
      id: 'developing',
      title: 'Developing reader',
      desc: 'Clear medium sentences with relaxed line spacing and icon labels.',
    },
    {
      id: 'confident',
      title: 'Confident reader',
      desc: 'Natural, detailed text with standard display settings.',
    },
    {
      id: 'custom',
      title: 'Custom',
      desc: 'Mix and match your own language level and display comfort.',
    },
  ];

  const handleSelectReadingLevel = (level: ReadingLevel) => {
    const next = applyReadingLevelPreset(prefs, level);
    updateAccessibilityPrefs(next);
  };

  const handleReset = () => {
    const def = createDefaultAccessibilityPreferences(
      activeChild.childId,
      prefs.familyId,
      prefs.ownerAdultUid,
    );
    updateAccessibilityPrefs(def);
    showToast('Reading and display settings reset.', 'success');
  };

  const sampleText =
    readingLevel === 'early'
      ? 'Hi friend! Tap Play to hear words read out loud.'
      : readingLevel === 'developing'
        ? 'Welcome back! You can hear any story, note, or safety tip read out loud.'
        : 'Welcome to Reading & Display. Listen to stories, comments, and safety notes at your favorite pace.';

  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={copy.accessibility.drawerTitle}
      onClick={() => setOpenAccessibilityDrawer(false)}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-surface-dark border-t sm:border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-white animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{copy.accessibility.drawerTitle}</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {copy.accessibility.drawerSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ReadAloudButton
              text={`${copy.accessibility.drawerTitle}. ${copy.accessibility.drawerSubtitle}. ${copy.accessibility.privacyNote}`}
              label="Listen"
              compact
              forceVisible
            />
            <button
              type="button"
              onClick={() => setOpenAccessibilityDrawer(false)}
              aria-label="Close reading and display settings"
              className="min-h-[38px] min-w-[38px] rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* 1. Reading Style */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Reading style
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                App buttons &amp; hints only
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {readingOptions.map((opt) => {
                const active = prefs.readingLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectReadingLevel(opt.id)}
                    aria-pressed={active}
                    className={`text-left rounded-2xl border p-3.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-coral bg-coral/8 dark:bg-coral/15'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {opt.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-snug">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {prefs.readingLevel === 'custom' && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 mr-1">
                  Word style:
                </span>
                {(
                  [
                    {id: 'early', label: 'Simple words'},
                    {id: 'developing', label: 'Medium detail'},
                    {id: 'confident', label: 'Full detail'},
                  ] as Array<{id: CoreReadingLevel; label: string}>
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => updateAccessibilityPrefs({customLanguageLevel: lvl.id})}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-medium cursor-pointer border ${
                      prefs.customLanguageLevel === lvl.id
                        ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 2. Read Aloud (Text-to-Speech) */}
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-coral" />
              <span>Read aloud</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  Show Listen buttons
                </span>
                <input
                  type="checkbox"
                  checked={prefs.ttsEnabled}
                  onChange={(e) => updateAccessibilityPrefs({ttsEnabled: e.target.checked})}
                  className="h-4 w-4 accent-coral cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  Highlight spoken words
                </span>
                <input
                  type="checkbox"
                  checked={prefs.wordHighlight}
                  onChange={(e) => updateAccessibilityPrefs({wordHighlight: e.target.checked})}
                  className="h-4 w-4 accent-coral cursor-pointer"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 mr-1">
                  Speed:
                </span>
                {([0.75, 0.9, 1, 1.15, 1.25] as TtsSpeed[]).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => updateAccessibilityPrefs({ttsSpeed: spd})}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer border tabular-nums ${
                      prefs.ttsSpeed === spd
                        ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
              <ReadAloudButton
                text={sampleText}
                label="Try Read Aloud"
                forceVisible
                showHighlightPreview
              />
            </div>
          </section>

          {/* 3. Visual Comfort & Typography */}
          <section className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Type className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Font, size &amp; spacing</span>
            </h3>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Font style
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {id: 'standard', label: 'Standard', sample: 'Friendly & clean'},
                    {id: 'lexend', label: 'Lexend', sample: 'Smooth reading flow'},
                    {id: 'atkinson', label: 'Hyperlegible', sample: 'Clear letter shapes'},
                  ] as Array<{id: DyslexiaFont; label: string; sample: string}>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => updateAccessibilityPrefs({dyslexiaFont: f.id})}
                    className={`rounded-2xl border p-3 text-left cursor-pointer ${
                      prefs.dyslexiaFont === f.id
                        ? 'border-coral bg-coral/8 dark:bg-coral/15'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <p
                      className="text-sm font-semibold text-slate-900 dark:text-white"
                      style={{
                        fontFamily:
                          f.id === 'lexend'
                            ? '"Lexend", sans-serif'
                            : f.id === 'atkinson'
                              ? '"Atkinson Hyperlegible", sans-serif'
                              : undefined,
                      }}
                    >
                      {f.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{f.sample}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Text size
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {id: 'standard', label: 'A'},
                      {id: 'large', label: 'A+'},
                      {id: 'xlarge', label: 'A++'},
                    ] as Array<{id: FontSizeLevel; label: string}>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateAccessibilityPrefs({fontSize: s.id})}
                      className={`flex-1 min-h-[36px] rounded-xl text-xs font-semibold border cursor-pointer ${
                        prefs.fontSize === s.id
                          ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Line spacing
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {id: 'normal', label: '1x'},
                      {id: 'relaxed', label: '1.5x'},
                      {id: 'spacious', label: '2x'},
                    ] as Array<{id: SpacingLevel; label: string}>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateAccessibilityPrefs({lineSpacing: s.id})}
                      className={`flex-1 min-h-[36px] rounded-xl text-xs font-semibold border cursor-pointer tabular-nums ${
                        prefs.lineSpacing === s.id
                          ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Letter spacing
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {id: 'normal', label: 'Tight'},
                      {id: 'relaxed', label: 'Wide'},
                      {id: 'spacious', label: 'Extra'},
                    ] as Array<{id: SpacingLevel; label: string}>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateAccessibilityPrefs({letterSpacing: s.id})}
                      className={`flex-1 min-h-[36px] rounded-xl text-xs font-semibold border cursor-pointer ${
                        prefs.letterSpacing === s.id
                          ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <Contrast className="h-4 w-4 text-slate-500" />
                  High contrast
                </span>
                <input
                  type="checkbox"
                  checked={prefs.highContrast}
                  onChange={(e) => updateAccessibilityPrefs({highContrast: e.target.checked})}
                  className="h-4 w-4 accent-coral cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <Sparkles className="h-4 w-4 text-slate-500" />
                  Reduced motion
                </span>
                <input
                  type="checkbox"
                  checked={prefs.reducedMotion}
                  onChange={(e) => updateAccessibilityPrefs({reducedMotion: e.target.checked})}
                  className="h-4 w-4 accent-coral cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <Eye className="h-4 w-4 text-slate-500" />
                  Always show icon labels
                </span>
                <input
                  type="checkbox"
                  checked={prefs.clearIconLabels}
                  onChange={(e) => updateAccessibilityPrefs({clearIconLabels: e.target.checked})}
                  className="h-4 w-4 accent-coral cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <BookOpen className="h-4 w-4 text-slate-500" />
                  Picture cues on tabs
                </span>
                <input
                  type="checkbox"
                  checked={prefs.pictureSupportedNav}
                  onChange={(e) =>
                    updateAccessibilityPrefs({pictureSupportedNav: e.target.checked})
                  }
                  className="h-4 w-4 accent-coral cursor-pointer"
                />
              </label>

              <div className="sm:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 space-y-1.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                    <Mic className="h-4 w-4 text-slate-500" />
                    Voice typing (speak instead of typing in writing boxes)
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.voiceDictationEnabled}
                    onChange={(e) =>
                      updateAccessibilityPrefs({voiceDictationEnabled: e.target.checked})
                    }
                    className="h-4 w-4 accent-coral cursor-pointer"
                  />
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug pl-6">
                  Off by default. When turned on, tapping the microphone uses your browser or device’s built-in speech recognition service to convert speech to text.
                </p>
              </div>
            </div>
          </section>

          {/* Privacy Guarantee */}
          <div className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-3 flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <p className="text-xs text-teal-900 dark:text-teal-200 leading-relaxed">
              {copy.accessibility.privacyNote}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 pb-safe shrink-0 bg-slate-50/80 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[38px] px-3 rounded-full text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset defaults</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenAccessibilityDrawer(false)}
            className="min-h-[40px] px-5 rounded-full bg-coral text-white text-xs font-semibold hover:bg-coral-hover cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

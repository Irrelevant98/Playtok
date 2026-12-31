import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pause, Play, RotateCcw, Square, Volume2} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import type {TtsSpeed} from '../types';

const SPEED_OPTIONS: TtsSpeed[] = [0.75, 0.9, 1, 1.15, 1.25];

let activeStopCallback: (() => void) | null = null;

function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/** Split text into words preserving char offsets for reliable boundary highlighting */
export function splitWordsWithOffsets(text: string): Array<{word: string; start: number; end: number}> {
  const result: Array<{word: string; start: number; end: number}> = [];
  const rx = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(text)) !== null) {
    result.push({
      word: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return result;
}

export const HighlightedReadText: React.FC<{
  text: string;
  activeWordIndex: number;
  className?: string;
}> = ({text, activeWordIndex, className = ''}) => {
  if (activeWordIndex < 0) {
    return <span className={className}>{text}</span>;
  }
  const tokens = text.split(/(\s+)/);
  let wordCounter = 0;
  return (
    <span className={className}>
      {tokens.map((tok, i) => {
        if (!tok.trim()) return <React.Fragment key={i}>{tok}</React.Fragment>;
        const isCurrent = wordCounter === activeWordIndex;
        wordCounter += 1;
        return (
          <span key={i} className={isCurrent ? 'tts-word-active' : undefined}>
            {tok}
          </span>
        );
      })}
    </span>
  );
};

interface ReadAloudButtonProps {
  text: string;
  label?: string;
  /** Render dark translucent controls over video/media backgrounds */
  overlay?: boolean;
  /** Show compact icon-only idle button to keep dense layouts clean */
  compact?: boolean;
  /** Force visible even if ttsEnabled preference is toggled off (used inside preview/controls) */
  forceVisible?: boolean;
  /** Optional callback to highlight the active spoken word inside external text */
  onWordChange?: (wordIndex: number) => void;
  /** Display live inline word-highlight strip while playing */
  showHighlightPreview?: boolean;
  className?: string;
}

export const ReadAloudButton: React.FC<ReadAloudButtonProps> = ({
  text,
  label,
  overlay = false,
  compact = false,
  forceVisible = false,
  onWordChange,
  showHighlightPreview = false,
  className = '',
}) => {
  const {activeAccessibilityPrefs, updateAccessibilityPrefs, showToast} = useApp();
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [speed, setSpeed] = useState<TtsSpeed>(activeAccessibilityPrefs.ttsSpeed);
  const [wordIndex, setWordIndex] = useState<number>(-1);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const wordsRef = useRef<Array<{word: string; start: number; end: number}>>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    setSpeed(activeAccessibilityPrefs.ttsSpeed);
  }, [activeAccessibilityPrefs.ttsSpeed]);

  const stop = useCallback(() => {
    if (isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    utteranceRef.current = null;
    if (mountedRef.current) {
      setStatus('idle');
      setWordIndex(-1);
    }
    onWordChange?.(-1);
  }, [onWordChange]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (utteranceRef.current && isSpeechSynthesisSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      onWordChange?.(-1);
    };
  }, [onWordChange]);

  const startSpeaking = useCallback(
    (rateOverride?: TtsSpeed) => {
      const clean = text.trim();
      if (!clean) return;
      if (!isSpeechSynthesisSupported()) {
        showToast('Read aloud is not supported in this browser.', 'warning');
        return;
      }

      if (activeStopCallback && activeStopCallback !== stop) {
        activeStopCallback();
      }
      activeStopCallback = stop;

      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }

      const words = splitWordsWithOffsets(clean);
      wordsRef.current = words;

      const utter = new window.SpeechSynthesisUtterance(clean);
      utter.rate = rateOverride ?? speed;
      utter.pitch = 1;
      utter.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';

      utter.onboundary = (event) => {
        if (!mountedRef.current || !activeAccessibilityPrefs.wordHighlight) return;
        if (event.name === 'word' || typeof event.charIndex === 'number') {
          const idx = wordsRef.current.findIndex(
            (w) => event.charIndex >= w.start && event.charIndex < w.end,
          );
          if (idx >= 0) {
            setWordIndex(idx);
            onWordChange?.(idx);
          }
        }
      };

      utter.onend = () => {
        if (activeStopCallback === stop) activeStopCallback = null;
        if (mountedRef.current) {
          setStatus('idle');
          setWordIndex(-1);
        }
        onWordChange?.(-1);
      };

      utter.onerror = () => {
        if (activeStopCallback === stop) activeStopCallback = null;
        if (mountedRef.current) {
          setStatus('idle');
          setWordIndex(-1);
        }
        onWordChange?.(-1);
      };

      utteranceRef.current = utter;
      setWordIndex(activeAccessibilityPrefs.wordHighlight ? 0 : -1);
      if (activeAccessibilityPrefs.wordHighlight) onWordChange?.(0);
      setStatus('playing');
      window.speechSynthesis.speak(utter);
    },
    [text, speed, stop, activeAccessibilityPrefs.wordHighlight, onWordChange, showToast],
  );

  const togglePause = () => {
    if (!isSpeechSynthesisSupported()) return;
    if (status === 'playing') {
      try {
        window.speechSynthesis.pause();
        setStatus('paused');
      } catch {
        stop();
      }
    } else if (status === 'paused') {
      try {
        window.speechSynthesis.resume();
        setStatus('playing');
      } catch {
        startSpeaking();
      }
    }
  };

  const handleSpeedChange = (nextSpeed: TtsSpeed) => {
    setSpeed(nextSpeed);
    updateAccessibilityPrefs({ttsSpeed: nextSpeed}).catch(() => undefined);
    if (status === 'playing') {
      startSpeaking(nextSpeed);
    }
  };

  if (!forceVisible && !activeAccessibilityPrefs.ttsEnabled) return null;
  if (!text.trim()) return null;

  const idleLabel = label || 'Read aloud';
  const showLabel = !compact || activeAccessibilityPrefs.clearIconLabels;

  if (status === 'idle') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          startSpeaking();
        }}
        aria-label={idleLabel}
        title={idleLabel}
        className={`inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact && !showLabel ? 'min-h-[34px] min-w-[34px] px-2' : 'min-h-[34px] px-3'
        } ${
          overlay
            ? 'bg-black/50 hover:bg-black/70 text-white border border-white/25 backdrop-blur-md'
            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
        } ${className}`}
      >
        <Volume2 className="h-3.5 w-3.5 shrink-0" />
        {showLabel && <span>{idleLabel}</span>}
      </button>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex flex-col gap-2 max-w-full ${className}`}
    >
      <div
        role="group"
        aria-label="Read aloud controls"
        className={`inline-flex flex-wrap items-center gap-1 rounded-2xl p-1 border shadow-sm ${
          overlay
            ? 'bg-neutral-950/90 border-white/25 text-white backdrop-blur-md'
            : 'bg-white dark:bg-surface-dark border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white'
        }`}
      >
        <button
          type="button"
          onClick={togglePause}
          aria-label={status === 'playing' ? 'Pause reading' : 'Resume reading'}
          className="min-h-[32px] min-w-[32px] rounded-xl bg-coral text-white flex items-center justify-center hover:bg-coral-hover cursor-pointer"
        >
          {status === 'playing' ? (
            <Pause className="h-3.5 w-3.5" fill="currentColor" />
          ) : (
            <Play className="h-3.5 w-3.5 ml-0.5" fill="currentColor" />
          )}
        </button>

        <button
          type="button"
          onClick={() => startSpeaking()}
          aria-label="Replay"
          title="Replay"
          className={`min-h-[32px] min-w-[32px] rounded-xl flex items-center justify-center cursor-pointer ${
            overlay ? 'hover:bg-white/15' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (activeStopCallback === stop) activeStopCallback = null;
            stop();
          }}
          aria-label="Stop reading"
          title="Stop"
          className={`min-h-[32px] min-w-[32px] rounded-xl flex items-center justify-center cursor-pointer ${
            overlay ? 'hover:bg-white/15' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Square className="h-3 w-3" fill="currentColor" />
        </button>

        <select
          aria-label="Reading speed"
          value={speed}
          onChange={(e) => handleSpeedChange(Number(e.target.value) as TtsSpeed)}
          className={`min-h-[30px] rounded-lg px-1.5 text-[11px] font-semibold cursor-pointer ${
            overlay
              ? 'bg-white/15 text-white border border-white/20'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
          }`}
        >
          {SPEED_OPTIONS.map((opt) => (
            <option
              key={opt}
              value={opt}
              className="text-slate-900 bg-white dark:text-white dark:bg-slate-900"
            >
              {opt}x
            </option>
          ))}
        </select>
      </div>

      {showHighlightPreview && activeAccessibilityPrefs.wordHighlight && wordIndex >= 0 && (
        <div
          className={`rounded-xl px-3 py-2 text-xs leading-relaxed border ${
            overlay
              ? 'bg-black/75 border-white/20 text-white'
              : 'bg-amber-50/80 dark:bg-slate-900 border-amber-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
          }`}
        >
          <HighlightedReadText text={text} activeWordIndex={wordIndex} />
        </div>
      )}
    </div>
  );
};

import React, {useEffect, useRef, useState} from 'react';
import {Mic, MicOff} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {getReadingCopy} from '../lib/readingCopy';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface VoiceDictationButtonProps {
  onTranscript: (spokenText: string) => void;
  label?: string;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

export const VoiceDictationButton: React.FC<VoiceDictationButtonProps> = ({
  onTranscript,
  label,
  compact = false,
  disabled = false,
  className = '',
}) => {
  const {activeAccessibilityPrefs, readingLevel, showToast} = useApp();
  const copy = getReadingCopy(readingLevel);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const supported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    return () => {
      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  if (!activeAccessibilityPrefs.voiceDictationEnabled) return null;

  const toggleDictation = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast(copy.accessibility.voiceUnavailable, 'warning');
      return;
    }

    if (listening && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
      rec.onresult = (event) => {
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal && res[0]?.transcript) {
            finalChunk += (finalChunk ? ' ' : '') + res[0].transcript.trim();
          }
        }
        if (finalChunk) {
          onTranscript(finalChunk);
        }
      };
      rec.onerror = () => {
        setListening(false);
        showToast('Could not hear that clearly. Try again or type instead.', 'warning');
      };
      rec.onend = () => {
        setListening(false);
        recRef.current = null;
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      showToast(copy.accessibility.voiceUnavailable, 'warning');
    }
  };

  const buttonText = listening ? 'Listening…' : label || 'Speak';
  const showLabel = !compact || activeAccessibilityPrefs.clearIconLabels || listening;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={toggleDictation}
      aria-label={listening ? 'Stop voice typing' : label || 'Speak to type'}
      aria-pressed={listening}
      title={supported ? copy.accessibility.voiceReady : copy.accessibility.voiceUnavailable}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
        compact && !showLabel ? 'min-h-[38px] min-w-[38px] px-2' : 'min-h-[38px] px-3'
      } ${
        listening
          ? 'bg-coral text-white ring-2 ring-coral/40'
          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
      } ${className}`}
    >
      {listening ? <MicOff className="h-3.5 w-3.5 shrink-0" /> : <Mic className="h-3.5 w-3.5 shrink-0" />}
      {showLabel && <span>{buttonText}</span>}
    </button>
  );
};

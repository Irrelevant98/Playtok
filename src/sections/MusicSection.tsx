import React, {useEffect, useRef, useState} from 'react';
import {Pause, Play, Save, Volume2} from 'lucide-react';
import {MUSIC_TRACKS} from '../lib/seedData';
import {MediaArtwork} from '../components/MediaArtwork';
import {useApp} from '../hooks/useAppContext';

const NOTE_LABELS = ['C', 'D', 'E', 'G', 'A', 'C2', 'D2', 'E2'];
const PAD_COLORS = [
  '#E85D3F',
  '#F59E0B',
  '#0D9488',
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#0F766E',
  '#182334',
];

export const MusicSection: React.FC = () => {
  const {saveNewCreation, showToast} = useApp();
  const [selectedId, setSelectedId] = useState(MUSIC_TRACKS[0].id);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(0);
  const [bpm, setBpm] = useState(MUSIC_TRACKS[0].bpm);
  const [activePad, setActivePad] = useState<number | null>(null);
  const [recordedNotes, setRecordedNotes] = useState<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const track = MUSIC_TRACKS.find((t) => t.id === selectedId) || MUSIC_TRACKS[0];

  const getAudioCtx = () => {
    if (!audioCtxRef.current) {
      const AC =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      audioCtxRef.current = new AC();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => undefined);
    }
    return audioCtxRef.current;
  };

  const playTone = (freq: number, dur = 0.28) => {
    try {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Ignore audio block in restricted autoplay environments
    }
  };

  useEffect(() => {
    setBpm(track.bpm);
    setStep(0);
  }, [track.id, track.bpm]);

  useEffect(() => {
    if (!playing) return;
    const stepMs = (60 / bpm / 2) * 1000;
    const timer = window.setInterval(() => {
      setStep((prev) => {
        const next = (prev + 1) % track.pattern.length;
        const noteIdx = track.pattern[next];
        if (noteIdx >= 0 && track.scaleFreqs[noteIdx]) {
          playTone(track.scaleFreqs[noteIdx], 0.24);
          setActivePad(noteIdx);
          window.setTimeout(() => setActivePad(null), 160);
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, bpm, track.id]);

  const tapPad = (idx: number) => {
    playTone(track.scaleFreqs[idx], 0.35);
    setActivePad(idx);
    setRecordedNotes((prev) => [...prev.slice(-15), idx]);
    window.setTimeout(() => setActivePad(null), 180);
  };

  const handleSaveMelody = async () => {
    const seq = recordedNotes.length > 0 ? recordedNotes : track.pattern.filter((n) => n >= 0);
    await saveNewCreation({
      title: `Melody: ${track.title} Mix`,
      caption: `Saved offline synth note pattern (${seq.map((n) => NOTE_LABELS[n]).join(' – ')}) at ${bpm} BPM.`,
      mediaType: 'audio',
      accentTheme: track.accentTheme,
    });
    setRecordedNotes([]);
    showToast('Melody saved locally in My Space!', 'success');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Music</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Play synthesized loops and jam on the wooden-bar synth — works 100% offline.
        </p>
      </div>

      {/* Now Playing Deck */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-4 max-w-[260px] w-full mx-auto lg:mx-0">
          <MediaArtwork
            imageUrl={track.imageUrl}
            alt={track.title}
            accentTheme={track.accentTheme}
            mediaType="audio"
            aspectClass="aspect-square"
            className="rounded-2xl"
          />
        </div>
        <div className="lg:col-span-8 space-y-5">
          <div>
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {track.mood} · {track.artist}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
              {track.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="min-h-[44px] px-5 rounded-xl bg-coral text-white text-sm font-medium flex items-center gap-2 hover:bg-coral-hover transition-colors cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{playing ? 'Pause Loop' : 'Play Loop'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveMelody}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>Save Mix to My Space</span>
            </button>
          </div>

          <div className="flex items-center gap-4 max-w-sm">
            <Volume2 className="h-4 w-4 text-slate-400 shrink-0" />
            <label className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap font-mono tabular-nums">
              {bpm} BPM
            </label>
            <input
              type="range"
              aria-label="Tempo BPM"
              min={60}
              max={150}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="flex-1 accent-coral cursor-pointer"
            />
          </div>

          {/* Step Visualizer */}
          <div className="grid grid-cols-16 gap-1.5" aria-hidden="true">
            {track.pattern.map((n, i) => (
              <div
                key={i}
                className={`h-2.5 rounded-full transition-colors ${
                  i === step && playing
                    ? 'bg-coral'
                    : n >= 0
                      ? 'bg-slate-300 dark:bg-slate-600'
                      : 'bg-slate-100 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Playable Xylophone / Synth Keys */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Tap to Jam (Mini Synth Bar)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {recordedNotes.length > 0
                ? `Last notes: ${recordedNotes.map((n) => NOTE_LABELS[n]).join(' · ')}`
                : 'Tap colored bars to play notes and capture your own riff.'}
            </p>
          </div>
          {recordedNotes.length > 0 && (
            <button
              type="button"
              onClick={() => setRecordedNotes([])}
              className="text-xs text-slate-500 hover:text-coral cursor-pointer"
            >
              Clear notes
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
          {NOTE_LABELS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => tapPad(idx)}
              className={`min-h-[88px] rounded-2xl text-white font-display text-lg font-semibold flex flex-col items-center justify-end pb-4 transition-transform active:scale-95 cursor-pointer ${
                activePad === idx ? 'scale-95 ring-4 ring-slate-900/20 dark:ring-white/30' : ''
              }`}
              style={{backgroundColor: PAD_COLORS[idx]}}
            >
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Track List */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {MUSIC_TRACKS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSelectedId(t.id);
              setPlaying(true);
            }}
            className={`text-left rounded-2xl border p-4 bg-white dark:bg-surface-dark transition-colors cursor-pointer ${
              t.id === selectedId
                ? 'border-coral ring-1 ring-coral'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {t.mood} · {t.bpm} BPM
            </div>
            <div className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
              {t.title}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">{t.artist}</div>
          </button>
        ))}
      </div>
    </div>
  );
};

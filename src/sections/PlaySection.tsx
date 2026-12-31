import React, {useEffect, useRef, useState} from 'react';
import {Compass, RotateCcw} from 'lucide-react';
import {GENERATED_IMAGES} from '../lib/seedData';
import {useApp} from '../hooks/useAppContext';

const SYMBOLS = ['◆', '▲', '●', '★', '■', '⬟'];
const TILE_COLORS = ['#E85D3F', '#0D9488', '#2563EB', '#D97706', '#7C3AED', '#DB2777'];

function makeDeck() {
  const pairs = SYMBOLS.flatMap((s, idx) => [
    {id: `${idx}-a`, pair: idx, symbol: s, color: TILE_COLORS[idx], flipped: false, matched: false},
    {id: `${idx}-b`, pair: idx, symbol: s, color: TILE_COLORS[idx], flipped: false, matched: false},
  ]);
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  return pairs;
}

const MosaicMatchGame: React.FC = () => {
  const [deck, setDeck] = useState(() => makeDeck());
  const [picked, setPicked] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [bestMoves, setBestMoves] = useState<number | null>(() => {
    const v = localStorage.getItem('kp_mosaic_best');
    return v ? Number(v) : null;
  });

  const won = deck.every((c) => c.matched);

  useEffect(() => {
    if (won && moves > 0) {
      if (bestMoves === null || moves < bestMoves) {
        setBestMoves(moves);
        localStorage.setItem('kp_mosaic_best', String(moves));
      }
    }
  }, [won, moves, bestMoves]);

  const flip = (id: string) => {
    if (picked.length === 2) return;
    const card = deck.find((c) => c.id === id);
    if (!card || card.flipped || card.matched) return;

    const nextDeck = deck.map((c) => (c.id === id ? {...c, flipped: true} : c));
    const nextPicked = [...picked, id];
    setDeck(nextDeck);
    setPicked(nextPicked);

    if (nextPicked.length === 2) {
      setMoves((m) => m + 1);
      const a = nextDeck.find((c) => c.id === nextPicked[0])!;
      const b = nextDeck.find((c) => c.id === nextPicked[1])!;
      if (a.pair === b.pair) {
        window.setTimeout(() => {
          setDeck((prev) =>
            prev.map((c) =>
              c.id === a.id || c.id === b.id ? {...c, matched: true} : c,
            ),
          );
          setPicked([]);
        }, 320);
      } else {
        window.setTimeout(() => {
          setDeck((prev) =>
            prev.map((c) =>
              c.id === a.id || c.id === b.id ? {...c, flipped: false} : c,
            ),
          );
          setPicked([]);
        }, 680);
      }
    }
  };

  const reset = () => {
    setDeck(makeDeck());
    setPicked([]);
    setMoves(0);
  };

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Mosaic Match</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Moves: {moves} {bestMoves !== null ? `· Best: ${bestMoves}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>New Board</span>
        </button>
      </div>

      <div className="grid grid-cols-4 gap-3 max-w-md mx-auto">
        {deck.map((card) => {
          const faceUp = card.flipped || card.matched;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => flip(card.id)}
              aria-label={faceUp ? `Tile ${card.symbol}` : 'Hidden tile'}
              className={`aspect-square rounded-2xl text-2xl sm:text-3xl font-bold flex items-center justify-center transition-transform active:scale-95 cursor-pointer border ${
                faceUp
                  ? 'text-white border-transparent'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
              style={faceUp ? {backgroundColor: card.color} : undefined}
            >
              {faceUp ? card.symbol : '·'}
            </button>
          );
        })}
      </div>

      {won && (
        <p className="mt-5 text-center text-sm font-semibold text-teal-700 dark:text-teal-400">
          All six pairs matched in {moves} moves!
        </p>
      )}
    </div>
  );
};

const OrbitCatchGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    const v = localStorage.getItem('kp_orbit_best');
    return v ? Number(v) : 0;
  });
  const stateRef = useRef({
    px: 0.5,
    stars: [] as {x: number; y: number; speed: number; kind: 'star' | 'rock'}[],
    score: 0,
    hp: 3,
    spawnTick: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#182334';
      ctx.fillRect(0, 0, w, h);

      // Background subtle dots
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < 18; i++) {
        ctx.fillRect((i * 73) % w, (i * 41) % h, 2, 2);
      }

      const st = stateRef.current;
      if (running) {
        st.spawnTick++;
        if (st.spawnTick % 26 === 0) {
          st.stars.push({
            x: 0.08 + Math.random() * 0.84,
            y: -0.04,
            speed: 0.008 + Math.random() * 0.006,
            kind: Math.random() < 0.72 ? 'star' : 'rock',
          });
        }
        st.stars.forEach((s) => {
          s.y += s.speed;
        });

        const py = h - 38;
        const px = st.px * w;

        st.stars = st.stars.filter((s) => {
          const sx = s.x * w;
          const sy = s.y * h;
          const hit = Math.hypot(sx - px, sy - py) < 28;
          if (hit) {
            if (s.kind === 'star') {
              st.score += 10;
              setScore(st.score);
              if (st.score > bestScore) {
                setBestScore(st.score);
                localStorage.setItem('kp_orbit_best', String(st.score));
              }
            } else {
              st.hp -= 1;
              if (st.hp <= 0) setRunning(false);
            }
            return false;
          }
          return s.y < 1.08;
        });
      }

      // Draw falling objects
      stateRef.current.stars.forEach((s) => {
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.kind === 'star' ? 11 : 13, 0, Math.PI * 2);
        ctx.fillStyle = s.kind === 'star' ? '#F59E0B' : '#94A3B8';
        ctx.fill();
      });

      // Draw player rover
      const px = st.px * w;
      const py = h - 38;
      ctx.fillStyle = '#E85D3F';
      ctx.beginPath();
      ctx.roundRect(px - 22, py - 12, 44, 24, 10);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(px - 10, py - 5, 20, 7);

      // HUD inside canvas
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 13px Plus Jakarta Sans, sans-serif';
      ctx.fillText(`Score ${st.score}`, 14, 24);
      ctx.fillText(`Shields ${Math.max(0, st.hp)}`, w - 82, 24);

      if (!running) {
        ctx.fillStyle = 'rgba(24,35,52,0.65)';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.font = '600 18px Bricolage Grotesque, sans-serif';
        ctx.fillText(st.hp <= 0 ? 'Run Complete!' : 'Orbit Catch', w / 2, h / 2 - 8);
        ctx.font = '400 13px Plus Jakarta Sans, sans-serif';
        ctx.fillText('Tap Start and drag or tap left/right to catch gold stars', w / 2, h / 2 + 18);
        ctx.textAlign = 'start';
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [running, bestScore]);

  const startGame = () => {
    stateRef.current = {px: 0.5, stars: [], score: 0, hp: 3, spawnTick: 0};
    setScore(0);
    setRunning(true);
  };

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    stateRef.current.px = Math.max(0.08, Math.min(0.92, nx));
  };

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Orbit Catch</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Score: {score} · Best: {bestScore}
          </p>
        </div>
        <button
          type="button"
          onClick={startGame}
          className="min-h-[40px] px-4 rounded-xl bg-coral text-white text-xs font-medium hover:bg-coral-hover cursor-pointer"
        >
          {running ? 'Restart' : 'Start Game'}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={480}
        height={280}
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        className="w-full h-auto rounded-2xl touch-none cursor-crosshair block"
      />
      <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
        Catch amber stars for +10 points and dodge gray asteroid pebbles. Works completely offline.
      </p>
    </div>
  );
};

export const PlaySection: React.FC = () => {
  const {setSection} = useApp();
  const [gameTab, setGameTab] = useState<'mosaic' | 'orbit'>('mosaic');

  return (
    <div className="space-y-8">
      <div className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-3">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            Built-in offline games · No ads or in-app purchases
          </p>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Play</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
            Switch between tactile puzzles right here offline, or open approved browser-based games
            inside Explore.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setGameTab('mosaic')}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                gameTab === 'mosaic'
                  ? 'bg-ink text-white dark:bg-coral'
                  : 'border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              Mosaic Match
            </button>
            <button
              type="button"
              onClick={() => setGameTab('orbit')}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                gameTab === 'orbit'
                  ? 'bg-ink text-white dark:bg-coral'
                  : 'border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              Orbit Catch
            </button>
            <button
              type="button"
              onClick={() => setSection('explore')}
              className="min-h-[40px] px-4 rounded-xl text-xs font-medium text-cobalt dark:text-sky-400 hover:underline flex items-center gap-1.5 cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Approved Web Games</span>
            </button>
          </div>
        </div>
        <div className="md:col-span-5 min-h-[180px]">
          <img
            src={GENERATED_IMAGES.playBlocks}
            alt="Geometric wooden puzzle tiles arranged on a birch table"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
      </div>

      {gameTab === 'mosaic' ? <MosaicMatchGame /> : <OrbitCatchGame />}
    </div>
  );
};

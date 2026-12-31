import React, {useEffect, useState} from 'react';
import {Bookmark, CheckCircle2, Pause, Play, PlaySquare} from 'lucide-react';
import {WATCH_EPISODES} from '../lib/seedData';
import {
  CURATED_MEDIA_CATEGORIES,
  isCuratedMediaPlayableForChild,
  type CuratedMediaCategory,
  type CuratedMediaItem,
} from '../types';
import {MediaArtwork} from '../components/MediaArtwork';
import {MediaCard} from '../components/MediaCard';
import {ShareToFriendsSheet} from '../components/ShareToFriendsSheet';
import {ReadAloudButton} from '../components/ReadAloudButton';
import {getReadingCopy} from '../lib/readingCopy';
import {useApp} from '../hooks/useAppContext';

export const WatchSection: React.FC = () => {
  const {
    saveNewCreation,
    showToast,
    curatedMedia,
    setActivePlayerMedia,
    toggleCuratedMediaFavorite,
    readingLevel,
  } = useApp();
  const copy = getReadingCopy(readingLevel);
  const [selectedId, setSelectedId] = useState(WATCH_EPISODES[0].id);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Favorites' | CuratedMediaCategory>('All');
  const [shareTarget, setShareTarget] = useState<CuratedMediaItem | null>(null);

  const liveMedia = curatedMedia.filter((m) => isCuratedMediaPlayableForChild(m));
  const favoriteCount = liveMedia.filter((m) => m.favorite).length;
  const availableCategories = CURATED_MEDIA_CATEGORIES.filter((cat) =>
    liveMedia.some((m) => m.category === cat),
  );
  const filteredMedia = liveMedia
    .filter((m) => {
      if (categoryFilter === 'All') return true;
      if (categoryFilter === 'Favorites') return m.favorite;
      return m.category === categoryFilter;
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAtMs - a.createdAtMs);

  const episode = WATCH_EPISODES.find((e) => e.id === selectedId) || WATCH_EPISODES[0];

  useEffect(() => {
    setElapsedSec(0);
    setIsPlaying(false);
  }, [selectedId]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= episode.durationSec) {
          setIsPlaying(false);
          return episode.durationSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, episode.durationSec]);

  const currentChapter = [...episode.chapters]
    .reverse()
    .find((ch) => elapsedSec >= ch.timeSec)?.label || episode.chapters[0].label;

  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleBookmark = async () => {
    if (savedIds.includes(episode.id)) {
      showToast('Already saved in My Space.');
      return;
    }
    await saveNewCreation({
      title: `Watch Note: ${episode.title}`,
      caption: episode.funFacts[0],
      mediaType: 'story',
      accentTheme: episode.accentTheme,
    });
    setSavedIds((prev) => [...prev, episode.id]);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">
            {copy.sections.watch.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {copy.watch.subtitle}
          </p>
        </div>
      </div>

      {/* Adult-Curated Embedded Video Library */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {copy.watch.addedHeading}
          </h2>
          {liveMedia.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
              {(['All', 'Favorites', ...availableCategories] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-ink text-white dark:bg-coral dark:text-white'
                      : 'bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat === 'Favorites' ? `Favorites (${favoriteCount})` : cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {liveMedia.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark py-10 px-6 text-center">
            <PlaySquare className="h-7 w-7 text-slate-400 mx-auto" />
            <h3 className="mt-2.5 text-base font-semibold text-slate-900 dark:text-white">
              No added videos yet
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              When your grown-up approves external video links or uploads MP4/WebM videos, they appear here automatically ready to watch inside the app.
            </p>
          </div>
        ) : filteredMedia.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No videos found in {categoryFilter}.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredMedia.map((item) => (
              <MediaCard
                key={item.mediaId}
                item={item}
                onPlay={setActivePlayerMedia}
                onToggleFavorite={toggleCuratedMediaFavorite}
                onShare={setShareTarget}
              />
            ))}
          </div>
        )}
      </section>

      <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-4">
          Offline Storyboard Episodes
        </h2>
      </div>

      {/* Featured Player */}
      <div className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
        <div className="relative aspect-[16/9] max-h-[440px] w-full bg-slate-900 overflow-hidden">
          <MediaArtwork
            imageUrl={episode.imageUrl}
            alt={episode.title}
            accentTheme={episode.accentTheme}
            mediaType="video"
            aspectClass="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex flex-col justify-end p-5 sm:p-8">
            <p className="text-xs font-medium text-white/85">
              {episode.series} · {episode.ageGroup} · Chapter: {currentChapter}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-semibold text-white">
              {episode.title}
            </h2>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="min-h-[44px] px-5 rounded-xl bg-coral text-white text-sm font-medium flex items-center gap-2 hover:bg-coral-hover transition-colors cursor-pointer"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? 'Pause Story' : elapsedSec > 0 ? 'Resume' : 'Play Episode'}</span>
              </button>
              <button
                type="button"
                onClick={handleBookmark}
                className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
              >
                {savedIds.includes(episode.id) ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                <span>{savedIds.includes(episode.id) ? 'Saved to My Space' : 'Save Fact Card'}</span>
              </button>
            </div>

            {/* Scrubber */}
            <div className="mt-5 flex items-center gap-3">
              <span className="text-xs font-mono text-white/90 tabular-nums w-10">
                {fmt(elapsedSec)}
              </span>
              <input
                type="range"
                aria-label="Episode progress"
                min={0}
                max={episode.durationSec}
                value={elapsedSec}
                onChange={(e) => setElapsedSec(Number(e.target.value))}
                className="flex-1 accent-coral cursor-pointer"
              />
              <span className="text-xs font-mono text-white/90 tabular-nums w-10 text-right">
                {episode.durationLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                {episode.description}
              </p>
              <ReadAloudButton
                text={`${episode.title}. ${episode.description}`}
                label="Listen"
                compact
                showHighlightPreview
              />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Chapters</h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {episode.chapters.map((ch) => (
                  <button
                    key={ch.label}
                    type="button"
                    onClick={() => {
                      setElapsedSec(ch.timeSec);
                      setIsPlaying(true);
                    }}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      currentChapter === ch.label
                        ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {ch.label} · <span className="font-mono tabular-nums">{fmt(ch.timeSec)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Fun Facts</h3>
              <ReadAloudButton
                text={episode.funFacts.join(' ')}
                label="Read facts"
                compact
              />
            </div>
            <ul className="mt-2.5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {episode.funFacts.map((fact) => (
                <li key={fact} className="leading-relaxed">
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Episode Shelf */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {WATCH_EPISODES.map((ep) => {
          const active = ep.id === episode.id;
          return (
            <button
              key={ep.id}
              type="button"
              onClick={() => setSelectedId(ep.id)}
              className={`text-left rounded-2xl overflow-hidden border bg-white dark:bg-surface-dark transition-colors cursor-pointer ${
                active
                  ? 'border-coral ring-1 ring-coral'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <MediaArtwork
                imageUrl={ep.imageUrl}
                alt={ep.title}
                accentTheme={ep.accentTheme}
                mediaType="video"
                aspectClass="aspect-[4/3]"
              />
              <div className="p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {ep.series} · {ep.durationLabel}
                </p>
                <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                  {ep.title}
                </h3>
              </div>
            </button>
          );
        })}
      </div>

      <ShareToFriendsSheet
        open={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        title={shareTarget?.title || ''}
        itemType="video"
        media={shareTarget || undefined}
      />
    </div>
  );
};

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Play,
  Settings,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  WifiOff,
  X,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {buildPlayableEmbedUrl, isTrustedEmbedUrl} from '../lib/mediaResolver';
import {getReadingCopy} from '../lib/readingCopy';
import {
  CURATED_MEDIA_CATEGORIES,
  isCuratedMediaPlayableForChild,
  MEDIA_PLATFORM_LABELS,
  type CuratedMediaCategory,
  type CuratedMediaItem,
  type SharedPost,
} from '../types';
import {CommentsBottomSheet} from '../components/CommentsBottomSheet';
import {ShareToFriendsSheet} from '../components/ShareToFriendsSheet';
import {ChildNotificationBell} from '../components/ChildNotificationBell';
import {TopSettingsBar} from '../components/TopSettingsBar';
import {ReadAloudButton} from '../components/ReadAloudButton';
import {formatRelativeTime, formatRemainingTime} from '../components/MediaArtwork';

type FeedEntry =
  | {kind: 'media'; id: string; item: CuratedMediaItem}
  | {kind: 'post'; id: string; item: SharedPost};

const TRUSTED_PLAYER_ORIGINS = new Set([
  'https://www.youtube-nocookie.com',
  'https://www.youtube.com',
  'https://player.vimeo.com',
  'https://www.dailymotion.com',
]);

const FALLBACK_BG: Record<string, string> = {
  youtube: 'from-rose-950 via-slate-900 to-orange-950',
  tiktok: 'from-slate-950 via-teal-950 to-cyan-950',
  vimeo: 'from-sky-950 via-slate-900 to-indigo-950',
  dailymotion: 'from-blue-950 via-slate-900 to-slate-950',
  coral: 'from-orange-900 via-rose-950 to-slate-950',
  teal: 'from-teal-900 via-slate-900 to-cyan-950',
  cobalt: 'from-blue-900 via-indigo-950 to-slate-950',
  amber: 'from-amber-900 via-orange-950 to-slate-950',
};

function makeHandle(name: string): string {
  const cleaned = name.replace(/\s*\([^)]*\)\s*/g, '').replace(/[^a-zA-Z0-9]/g, '');
  return `@${(cleaned || 'creator').slice(0, 18)}`;
}

export const ForYouSection: React.FC = () => {
  const {
    isOnline,
    curatedMedia,
    mediaBlobUrls,
    toggleCuratedMediaFavorite,
    mediaComments,
    sharedPosts,
    comments,
    toggleLikePost,
    moderatePost,
    activeChild,
    playgroundLockReason,
    setSection,
    setOpenAccessibilityDrawer,
    readingLevel,
  } = useApp();

  const copy = getReadingCopy(readingLevel);

  const [feedMode, setFeedMode] = useState<'for-you' | 'following'>('for-you');
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Favorites' | CuratedMediaCategory>('All');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [settingsBarOpen, setSettingsBarOpen] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [sessionActivated, setSessionActivated] = useState(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [expandedDescId, setExpandedDescId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [popId, setPopId] = useState<string | null>(null);

  const [commentTarget, setCommentTarget] = useState<FeedEntry | null>(null);
  const [shareTarget, setShareTarget] = useState<FeedEntry | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const liveMedia = useMemo(
    () =>
      curatedMedia
        .filter((m) => isCuratedMediaPlayableForChild(m))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAtMs - a.createdAtMs),
    [curatedMedia],
  );

  const approvedPosts = useMemo(() => {
    const now = Date.now();
    return sharedPosts
      .filter((p) => p.approvalStatus === 'approved')
      .filter((p) => p.isKeepsake || p.expiresAtMs > now)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [sharedPosts]);

  const usedCategories = useMemo(
    () => CURATED_MEDIA_CATEGORIES.filter((cat) => liveMedia.some((m) => m.category === cat)),
    [liveMedia],
  );

  const favoriteCount = useMemo(() => liveMedia.filter((m) => m.favorite).length, [liveMedia]);

  const feedItems = useMemo<FeedEntry[]>(() => {
    if (feedMode === 'following') {
      return approvedPosts.map((p) => ({kind: 'post', id: `post_${p.postId}`, item: p}));
    }

    const filteredMedia = liveMedia.filter((m) => {
      if (categoryFilter === 'All') return true;
      if (categoryFilter === 'Favorites') return m.favorite;
      return m.category === categoryFilter;
    });

    const entries: FeedEntry[] = filteredMedia.map((m) => ({
      kind: 'media',
      id: `media_${m.mediaId}`,
      item: m,
    }));

    // Include approved family/friend posts seamlessly when browsing All so the vertical feed always feels rich
    if (categoryFilter === 'All') {
      const postEntries: FeedEntry[] = approvedPosts.map((p) => ({
        kind: 'post',
        id: `post_${p.postId}`,
        item: p,
      }));
      if (entries.length === 0) return postEntries;
      // Interleave 1 family/friend post after every 2 curated videos
      const merged: FeedEntry[] = [];
      let pIdx = 0;
      for (let i = 0; i < entries.length; i++) {
        merged.push(entries[i]);
        if ((i + 1) % 2 === 0 && pIdx < postEntries.length) {
          merged.push(postEntries[pIdx++]);
        }
      }
      while (pIdx < postEntries.length) {
        merged.push(postEntries[pIdx++]);
      }
      return merged;
    }

    return entries;
  }, [feedMode, liveMedia, approvedPosts, categoryFilter]);

  // Reset scroll position when switching tabs or category filters
  useEffect(() => {
    setActiveIndex(0);
    setPlayingId(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({top: 0, behavior: 'auto'});
    }
  }, [feedMode, categoryFilter]);

  // Track which vertical slide is snapped in view
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || feedItems.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idx = Number((entry.target as HTMLElement).dataset.index);
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      {root, threshold: [0.55, 0.8]},
    );

    slideRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [feedItems]);

  // Stop playback immediately if locked by screen-time or quiet hours
  useEffect(() => {
    if (playgroundLockReason) {
      setPlayingId(null);
    }
  }, [playgroundLockReason]);

  // Smooth auto-play on swipe once the child has started watching in this session
  useEffect(() => {
    const active = feedItems[activeIndex];
    if (!active || playgroundLockReason) {
      setPlayingId(null);
      return;
    }
    if (playingId && active.id !== playingId) {
      setPlayingId(null);
    }
    if (
      sessionActivated &&
      autoAdvance &&
      active.kind === 'media' &&
      (active.item.sourceType === 'direct_upload'
        ? Boolean(mediaBlobUrls[active.item.mediaId]?.videoUrl)
        : isOnline &&
          active.item.embeddable &&
          active.item.platform !== 'tiktok' &&
          isTrustedEmbedUrl(active.item.embedUrl))
    ) {
      const t = window.setTimeout(() => setPlayingId(active.id), 140);
      return () => window.clearTimeout(t);
    }
  }, [
    activeIndex,
    feedItems,
    sessionActivated,
    autoAdvance,
    isOnline,
    playgroundLockReason,
    playingId,
    mediaBlobUrls,
  ]);

  const jumpToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(feedItems.length - 1, nextIndex));
      const el = slideRefs.current.get(clamped);
      if (el) {
        el.scrollIntoView({behavior: 'smooth', block: 'start'});
      }
      setActiveIndex(clamped);
    },
    [feedItems.length],
  );

  // Listen for official embed player completion events (YouTube, Vimeo, Dailymotion) to auto-advance
  useEffect(() => {
    if (!autoAdvance || !playingId || playgroundLockReason) return;
    const onMessage = (event: MessageEvent) => {
      if (!TRUSTED_PLAYER_ORIGINS.has(event.origin)) return;
      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        try {
          payload = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }
      if (!payload) return;

      const info = payload.info as Record<string, unknown> | number | undefined;
      const ytEnded =
        (payload.event === 'onStateChange' && info === 0) ||
        (typeof info === 'object' && info !== null && info.playerState === 0);
      const vimeoEnded = payload.event === 'ended' || payload.event === 'finish';
      const dmEnded = payload.event === 'end' || payload.event === 'video_end';

      if ((ytEnded || vimeoEnded || dmEnded) && activeIndex < feedItems.length - 1) {
        jumpToSlide(activeIndex + 1);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [autoAdvance, playingId, playgroundLockReason, activeIndex, feedItems.length, jumpToSlide]);

  // Desktop keyboard navigation (↑ / ↓ or j / k)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (commentTarget || shareTarget || filterSheetOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        jumpToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        jumpToSlide(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, jumpToSlide, commentTarget, shareTarget, filterSheetOpen]);

  const triggerPop = (id: string) => {
    setPopId(id);
    window.setTimeout(() => setPopId((prev) => (prev === id ? null : prev)), 320);
  };

  return (
    <div className="relative h-[100dvh] w-full bg-black text-white overflow-hidden select-none">
      {/* Floating Minimal Top Bar (TikTok-style switcher over video) */}
      <header className="absolute top-0 left-0 right-0 z-40 isolate transform-gpu pt-safe px-4 h-16 flex items-center justify-between gap-3 bg-gradient-to-b from-black/75 via-black/35 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <img
            src="/pwa-192x192.png"
            alt="Kids Playground"
            className="h-7 w-7 rounded-lg lg:hidden"
          />
          <span className="hidden sm:inline text-xs font-medium text-white/75 tabular-nums">
            {feedItems.length > 0 ? `${activeIndex + 1} / ${feedItems.length}` : ''}
          </span>
        </div>

        {/* Center Switcher: Friends | For You */}
        <nav
          aria-label="Feed switcher"
          className="flex items-center gap-5 pointer-events-auto text-sm sm:text-base font-semibold tracking-tight"
        >
          <button
            type="button"
            onClick={() => setFeedMode('following')}
            className={`relative py-1 transition-opacity cursor-pointer whitespace-nowrap ${
              feedMode === 'following' ? 'text-white' : 'text-white/60 hover:text-white/90'
            }`}
          >
            Following
            {feedMode === 'following' && (
              <span className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 h-0.5 w-6 rounded-full bg-white" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setFeedMode('for-you')}
            className={`relative py-1 transition-opacity cursor-pointer whitespace-nowrap ${
              feedMode === 'for-you' ? 'text-white' : 'text-white/60 hover:text-white/90'
            }`}
          >
            For You
            {feedMode === 'for-you' && (
              <span className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 h-0.5 w-6 rounded-full bg-coral" />
            )}
          </button>
        </nav>

        {/* Right: Reading & Display, Notification Bell, Topic Filter & Quick Settings Bar Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => setOpenAccessibilityDrawer(true)}
            aria-label={copy.accessibility.buttonLabel}
            title={copy.accessibility.buttonLabel}
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-full flex items-center justify-center backdrop-blur-md bg-black/35 text-white hover:bg-black/55 transition-colors cursor-pointer"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <ChildNotificationBell variant="overlay" />
          <button
            type="button"
            onClick={() => setFilterSheetOpen(true)}
            aria-label="Filter approved videos"
            className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
              categoryFilter !== 'All'
                ? 'bg-coral text-white'
                : 'bg-black/35 text-white hover:bg-black/55'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsBarOpen((v) => !v)}
            aria-label="Open settings and adult controls"
            aria-expanded={settingsBarOpen}
            className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
              settingsBarOpen
                ? 'bg-coral text-white'
                : 'bg-black/35 text-white hover:bg-black/55'
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <TopSettingsBar
        open={settingsBarOpen}
        onClose={() => setSettingsBarOpen(false)}
        overlay
      />

      {/* Desktop Side Up/Down Navigation Controls */}
      {feedItems.length > 1 && (
        <div className="hidden lg:flex flex-col items-center gap-3 absolute right-6 top-1/2 -translate-y-1/2 z-20">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => jumpToSlide(activeIndex - 1)}
            aria-label="Previous video"
            className="h-12 w-12 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center disabled:opacity-25 transition-colors cursor-pointer"
          >
            <ChevronUp className="h-6 w-6" />
          </button>
          <span className="text-[11px] font-mono text-white/65 tabular-nums">
            {activeIndex + 1}/{feedItems.length}
          </span>
          <button
            type="button"
            disabled={activeIndex >= feedItems.length - 1}
            onClick={() => jumpToSlide(activeIndex + 1)}
            aria-label="Next video"
            className="h-12 w-12 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center disabled:opacity-25 transition-colors cursor-pointer"
          >
            <ChevronDown className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Empty State */}
      {feedItems.length === 0 ? (
        <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-slate-900 via-slate-950 to-black">
          <div className="h-16 w-16 rounded-3xl bg-white/10 flex items-center justify-center">
            <Play className="h-7 w-7 text-coral ml-0.5" fill="currentColor" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-semibold text-white">
            {feedMode === 'following'
              ? 'No friend posts yet'
              : categoryFilter === 'Favorites'
                ? 'No favorites saved yet'
                : 'Your feed is ready'}
          </h1>
          <p className="mt-2 text-sm text-white/70 max-w-sm leading-relaxed">
            {feedMode === 'following'
              ? 'When you or your approved friends share creations, they will show up right here.'
              : categoryFilter !== 'All'
                ? `No approved videos in ${categoryFilter} yet. Switch back to All to keep watching.`
                : 'Approved videos your grown-up adds will appear automatically in this vertical feed.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {categoryFilter !== 'All' ? (
              <button
                type="button"
                onClick={() => setCategoryFilter('All')}
                className="min-h-[44px] px-5 rounded-full bg-coral text-white text-sm font-semibold cursor-pointer"
              >
                Show All Videos
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSection('create')}
                  className="min-h-[44px] px-5 rounded-full bg-coral text-white text-sm font-semibold cursor-pointer"
                >
                  Create Something
                </button>
                <button
                  type="button"
                  onClick={() => setSection('friends')}
                  className="min-h-[44px] px-5 rounded-full bg-white/15 text-white text-sm font-semibold cursor-pointer"
                >
                  View Friends
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Full-Screen Vertical Snap-Scroll Feed */
        <div
          ref={scrollContainerRef}
          className="relative z-0 isolate h-full w-full overflow-y-scroll snap-y snap-mandatory scrollbar-none overscroll-y-contain"
        >
          {feedItems.map((entry, idx) => {
            const isMedia = entry.kind === 'media';
            const isActive = idx === activeIndex;
            const isPlaying = playingId === entry.id && isActive;
            const descExpanded = expandedDescId === entry.id;

            const title = entry.item.title;
            const creatorName = isMedia ? entry.item.authorName : entry.item.authorName;
            const creatorHandle = makeHandle(creatorName);
            const avatarColor = isMedia
              ? entry.item.platform === 'tiktok'
                ? '#0D9488'
                : entry.item.platform === 'vimeo'
                  ? '#2563EB'
                  : entry.item.platform === 'dailymotion'
                    ? '#D97706'
                    : '#E85D3F'
              : entry.item.authorAvatarColor;

            const isDirectUpload = isMedia && entry.item.sourceType === 'direct_upload';
            const blobInfo = isMedia ? mediaBlobUrls[entry.item.mediaId] : undefined;
            const imageUrl = isMedia
              ? blobInfo?.posterUrl || entry.item.thumbnailUrl
              : entry.item.previewBlobUrl || entry.item.previewImageUrl || '';
            const showPoster = Boolean(imageUrl) && !failedImages[entry.id];

            const isFavOrLiked = isMedia ? entry.item.favorite : Boolean(entry.item.likedByMe);
            const likesDisplay = isMedia ? (entry.item.favorite ? 'Saved' : 'Save') : `${entry.item.likesCount}`;
            const commentCount = isMedia
              ? mediaComments.filter(
                  (c) =>
                    c.mediaId === entry.item.mediaId &&
                    (c.status === 'published' ||
                      (c.status === 'held' && c.authorChildId === activeChild.childId)),
                ).length
              : comments.filter((c) => c.postId === entry.item.postId).length;

            const fallbackGrad = isMedia
              ? FALLBACK_BG[entry.item.platform] || FALLBACK_BG.teal
              : FALLBACK_BG[entry.item.accentTheme] || FALLBACK_BG.teal;

            const isLandscapeMedia = isMedia && entry.item.aspectRatio === '16:9';
            const trustedEmbed =
              isMedia &&
              !isDirectUpload &&
              entry.item.embeddable &&
              isTrustedEmbedUrl(entry.item.embedUrl);

            return (
              <section
                key={entry.id}
                data-index={idx}
                ref={(el) => {
                  if (el) slideRefs.current.set(idx, el as HTMLDivElement);
                  else slideRefs.current.delete(idx);
                }}
                className="relative z-0 isolate h-[100dvh] w-full snap-start snap-always flex items-center justify-center overflow-hidden bg-black"
              >
                {/* Ambient blurred backdrop so landscape/portrait videos fill 100% of any phone, iPad, or desktop */}
                {showPoster ? (
                  <img
                    src={imageUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({...prev, [entry.id]: true}))
                    }
                    className="absolute inset-0 h-full w-full object-cover scale-110 blur-2xl opacity-45 pointer-events-none"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 bg-gradient-to-br ${fallbackGrad} pointer-events-none`}
                  />
                )}

                {/* Main Media Stage */}
                <div
                  className={`relative z-10 w-full h-full flex items-center justify-center ${
                    isLandscapeMedia ? 'lg:max-w-[920px]' : 'lg:max-w-[500px]'
                  }`}
                >
                  {isMedia && isPlaying ? (
                    isDirectUpload ? (
                      !blobInfo?.videoUrl ? (
                        <div className="px-8 text-center space-y-3 max-w-sm">
                          <ShieldCheck className="h-10 w-10 text-amber-400 mx-auto" />
                          <h2 className="text-lg font-semibold text-white">
                            Stored on uploading device
                          </h2>
                          <p className="text-xs text-white/75 leading-relaxed">
                            This uploaded video lives on the device where your grown-up added it.
                          </p>
                        </div>
                      ) : (
                        <div
                          className={`relative z-0 isolate w-full bg-black overflow-hidden lg:rounded-3xl ${
                            isLandscapeMedia
                              ? 'aspect-video max-h-[70dvh]'
                              : 'h-[calc(100dvh-152px)] lg:h-[88dvh] lg:aspect-[9/16]'
                          }`}
                        >
                          <video
                            key={entry.item.mediaId}
                            src={blobInfo.videoUrl}
                            poster={imageUrl || undefined}
                            controls
                            autoPlay
                            playsInline
                            onEnded={() => {
                              if (autoAdvance && activeIndex < feedItems.length - 1) {
                                jumpToSlide(activeIndex + 1);
                              }
                            }}
                            className="w-full h-full object-contain bg-black"
                          />
                        </div>
                      )
                    ) : !isOnline ? (
                      <div className="px-8 text-center space-y-3 max-w-sm">
                        <WifiOff className="h-10 w-10 text-amber-400 mx-auto" />
                        <h2 className="text-lg font-semibold text-white">You are offline</h2>
                        <p className="text-xs text-white/75 leading-relaxed">
                          This video needs internet to stream. Swipe to browse family creations or
                          uploaded videos.
                        </p>
                      </div>
                    ) : !trustedEmbed ? (
                      <div className="px-8 text-center space-y-3 max-w-sm">
                        <ShieldCheck className="h-10 w-10 text-amber-400 mx-auto" />
                        <h2 className="text-lg font-semibold text-white">Cannot play in-app</h2>
                        <p className="text-xs text-white/75 leading-relaxed">
                          {entry.item.embedNote ||
                            'PlayTok keeps viewing safely inside the app without external redirects.'}
                        </p>
                      </div>
                    ) : (
                      <div
                        className={`relative z-0 isolate w-full bg-black overflow-hidden lg:rounded-3xl ${
                          isLandscapeMedia
                            ? 'aspect-video max-h-[70dvh]'
                            : 'h-[calc(100dvh-152px)] lg:h-[88dvh] lg:aspect-[9/16]'
                        }`}
                      >
                        <iframe
                          key={`${entry.item.mediaId}_${autoAdvance ? 'auto' : 'manual'}`}
                          src={buildPlayableEmbedUrl(entry.item.embedUrl, entry.item.platform, {
                            autoplay: true,
                            enableApi: true,
                          })}
                          title={title}
                          onLoad={(e) => {
                            const win = e.currentTarget.contentWindow;
                            if (!win) return;
                            if (entry.item.platform === 'youtube') {
                              win.postMessage(
                                JSON.stringify({event: 'listening', id: entry.item.mediaId}),
                                'https://www.youtube-nocookie.com',
                              );
                              win.postMessage(
                                JSON.stringify({
                                  event: 'command',
                                  func: 'addEventListener',
                                  args: ['onStateChange'],
                                }),
                                'https://www.youtube-nocookie.com',
                              );
                            } else if (entry.item.platform === 'vimeo') {
                              win.postMessage(
                                JSON.stringify({method: 'addEventListener', value: 'finish'}),
                                'https://player.vimeo.com',
                              );
                            }
                          }}
                          className="w-full h-full border-0"
                          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                          sandbox="allow-scripts allow-same-origin allow-presentation"
                        />
                      </div>
                    )
                  ) : (
                    /* Full-Bleed Swipeable Poster Canvas — Tap anywhere to launch video inside app */
                    <button
                      type="button"
                      onClick={() => {
                        if (isMedia) {
                          setSessionActivated(true);
                          setPlayingId(entry.id);
                        } else {
                          setCommentTarget(entry);
                        }
                      }}
                      className="relative w-full h-full flex items-center justify-center text-left cursor-pointer focus:outline-none group"
                      aria-label={isMedia ? `Play ${title}` : `View ${title}`}
                    >
                      {showPoster ? (
                        <img
                          src={imageUrl}
                          alt={title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({...prev, [entry.id]: true}))
                          }
                          className={`w-full ${
                            isLandscapeMedia
                              ? 'max-h-[78dvh] object-contain lg:rounded-3xl'
                              : 'h-full object-cover lg:h-[94dvh] lg:rounded-3xl'
                          }`}
                        />
                      ) : (
                        <div
                          className={`w-full h-full lg:h-[94dvh] lg:rounded-3xl bg-gradient-to-br ${fallbackGrad} flex flex-col items-center justify-center p-10 text-center`}
                        >
                          <span className="font-display text-3xl sm:text-4xl font-semibold text-white/95 max-w-sm leading-tight">
                            {title}
                          </span>
                          <span className="mt-3 text-sm text-white/70">{creatorHandle}</span>
                        </div>
                      )}

                      {/* Play Button Affordance for Videos */}
                      {isMedia && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="h-18 w-18 rounded-full bg-black/45 backdrop-blur-md border border-white/30 text-white flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                            <Play className="h-8 w-8 ml-1" fill="currentColor" />
                          </div>
                        </div>
                      )}
                    </button>
                  )}
                </div>

                {/* Measured Contrast Scrim at bottom so overlay text is always crisp */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[42dvh] bg-gradient-to-t from-black/90 via-black/45 to-transparent z-20"
                />

                {/* Bottom-Left Creator & Description Overlay */}
                <div className="absolute bottom-[78px] lg:bottom-8 left-4 lg:left-6 right-20 lg:right-24 z-30 pointer-events-auto max-w-xl">
                  <div className="flex items-center gap-2.5">
                    <span className="font-display text-base sm:text-lg font-semibold text-white drop-shadow-sm truncate">
                      {creatorHandle}
                    </span>
                    {isMedia && entry.item.pinned && (
                      <span className="text-[11px] font-medium text-amber-300">
                        · Pinned pick
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDescId((prev) => (prev === entry.id ? null : entry.id))
                    }
                    className="mt-1.5 text-left block w-full cursor-pointer"
                  >
                    <p
                      className={`text-sm sm:text-[15px] text-white/95 leading-snug drop-shadow-sm ${
                        descExpanded ? '' : 'line-clamp-2'
                      }`}
                    >
                      {title}
                      {isMedia && entry.item.description
                        ? ` — ${entry.item.description}`
                        : !isMedia && entry.item.caption
                          ? ` — ${entry.item.caption}`
                          : ''}
                    </p>
                  </button>

                  <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-xs text-white/75">
                    {isMedia ? (
                      <>
                        <span>{entry.item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{MEDIA_PLATFORM_LABELS[entry.item.platform]}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {isDirectUpload ? 'Native local player' : copy.forYou.safePlayerNote}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>{copy.forYou.circleNote}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatRelativeTime(entry.item.createdAtMs)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatRemainingTime(entry.item.expiresAtMs, entry.item.isKeepsake)}
                        </span>
                      </>
                    )}
                    <ReadAloudButton
                      text={`${title}${
                        isMedia && entry.item.description
                          ? `. ${entry.item.description}`
                          : !isMedia && entry.item.caption
                            ? `. ${entry.item.caption}`
                            : ''
                      }`}
                      label={copy.forYou.readAloudLabel}
                      overlay
                      compact
                      showHighlightPreview
                    />
                  </div>
                </div>

                {/* Right-Side TikTok-Style Social Action Rail */}
                <div className="absolute bottom-[82px] lg:bottom-8 right-3 lg:right-5 z-30 flex flex-col items-center gap-4">
                  {/* Creator Avatar */}
                  <button
                    type="button"
                    onClick={() => setSection(isMedia ? 'for-you' : 'friends')}
                    aria-label={`Creator ${creatorName}`}
                    className="relative h-12 w-12 rounded-full ring-2 ring-white text-white font-semibold text-base flex items-center justify-center shadow-lg cursor-pointer"
                    style={{backgroundColor: avatarColor}}
                  >
                    {creatorName[0]?.toUpperCase() || '?'}
                  </button>

                  {/* Heart / Like / Favorite */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerPop(entry.id);
                      if (isMedia) toggleCuratedMediaFavorite(entry.item.mediaId);
                      else toggleLikePost(entry.item.postId);
                    }}
                    aria-label={isFavOrLiked ? 'Remove favorite' : 'Favorite'}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <span
                      className={`h-12 w-12 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center transition-colors group-active:scale-90 ${
                        isFavOrLiked ? 'text-coral' : 'text-white hover:bg-black/60'
                      } ${popId === entry.id ? 'animate-heart-pop' : ''}`}
                    >
                      <Heart
                        className="h-6 w-6"
                        fill={isFavOrLiked ? 'currentColor' : 'none'}
                      />
                    </span>
                    <span className="text-[11px] font-semibold text-white drop-shadow tabular-nums">
                      {likesDisplay}
                    </span>
                  </button>

                  {/* Comments (Bottom Sheet) */}
                  <button
                    type="button"
                    onClick={() => setCommentTarget(entry)}
                    aria-label="Open comments"
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <span className="h-12 w-12 rounded-full bg-black/40 backdrop-blur-md text-white hover:bg-black/60 flex items-center justify-center transition-transform group-active:scale-90">
                      <MessageCircle className="h-6 w-6" />
                    </span>
                    <span className="text-[11px] font-semibold text-white drop-shadow tabular-nums">
                      {commentCount}
                    </span>
                  </button>

                  {/* Bookmark / Keepsake (posts only — videos already use Heart/Save) */}
                  {!isMedia && (
                    <button
                      type="button"
                      onClick={() => moderatePost(entry.item.postId, 'keepsake')}
                      aria-label="Save keepsake"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span
                        className={`h-12 w-12 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center transition-colors group-active:scale-90 ${
                          entry.item.isKeepsake
                            ? 'text-amber-400'
                            : 'text-white hover:bg-black/60'
                        }`}
                      >
                        <Bookmark
                          className="h-6 w-6"
                          fill={entry.item.isKeepsake ? 'currentColor' : 'none'}
                        />
                      </span>
                      <span className="text-[11px] font-semibold text-white drop-shadow">
                        {entry.item.isKeepsake ? 'Saved' : 'Keep'}
                      </span>
                    </button>
                  )}

                  {/* Share with Approved Friends (Embeddable online videos & circle posts) */}
                  {(!isMedia || !isDirectUpload) && (
                    <button
                      type="button"
                      onClick={() => setShareTarget(entry)}
                      aria-label="Share with friends"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span className="h-12 w-12 rounded-full bg-black/40 backdrop-blur-md text-white hover:bg-black/60 flex items-center justify-center transition-transform group-active:scale-90">
                        <Share2 className="h-6 w-6" />
                      </span>
                      <span className="text-[11px] font-semibold text-white drop-shadow">Share</span>
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Category Filter Bottom Sheet (Strictly adult-approved library categories) */}
      {filterSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end lg:items-center lg:justify-center p-0 lg:p-4"
          onClick={() => setFilterSheetOpen(false)}
        >
          <div
            className="w-full lg:max-w-sm rounded-t-3xl lg:rounded-3xl bg-white dark:bg-surface-dark text-slate-900 dark:text-white p-5 pb-safe space-y-4 animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lg:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Browse Approved Topics</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Only videos added by your grown-ups
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilterSheetOpen(false)}
                aria-label="Close topics"
                className="min-h-[38px] min-w-[38px] rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['All', 'Favorites', ...usedCategories] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat);
                    setFeedMode('for-you');
                    setFilterSheetOpen(false);
                  }}
                  className={`min-h-[40px] px-4 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-coral text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat === 'Favorites' ? `Favorites (${favoriteCount})` : cat}
                </button>
              ))}
            </div>
            <label className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Auto-play next video on swipe & finish
              </span>
              <input
                type="checkbox"
                checked={autoAdvance}
                onChange={(e) => setAutoAdvance(e.target.checked)}
                className="h-4 w-4 accent-coral cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* Integrated Comments Bottom Sheet */}
      <CommentsBottomSheet
        open={Boolean(commentTarget)}
        onClose={() => setCommentTarget(null)}
        media={commentTarget?.kind === 'media' ? commentTarget.item : null}
        post={commentTarget?.kind === 'post' ? commentTarget.item : null}
      />

      {/* Integrated Share-to-Approved-Friends Bottom Sheet */}
      <ShareToFriendsSheet
        open={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        title={shareTarget?.item.title || ''}
        itemType={shareTarget?.kind === 'media' ? 'video' : 'post'}
        media={shareTarget?.kind === 'media' ? shareTarget.item : undefined}
      />
    </div>
  );
};

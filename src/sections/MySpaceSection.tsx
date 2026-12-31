import React, {useMemo, useState} from 'react';
import {
  Bookmark,
  BookOpen,
  Clock,
  Compass,
  Eye,
  Gamepad2,
  HardDrive,
  Heart,
  Moon,
  Music2,
  Palette,
  Pencil,
  Play,
  PlaySquare,
  Share2,
  Sun,
  Trash2,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {ApprovalStatusBadge} from '../components/ApprovalStatusBadge';
import {formatRemainingTime, MediaArtwork} from '../components/MediaArtwork';
import {StoryContentPreview} from '../components/StoryViewerModal';
import {getReadingCopy} from '../lib/readingCopy';
import {
  MEDIA_PLATFORM_LABELS,
  isCuratedMediaPlayableForChild,
  isFriendshipActive,
  normalizeApprovalStatus,
} from '../types';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MySpaceSection: React.FC = () => {
  const {
    creations,
    sharedPosts,
    curatedMedia,
    mediaBlobUrls,
    friendRequests,
    storageEstimate,
    shareCreationCopy,
    toggleCreationKeepsake,
    deleteLocalCreation,
    editSharedPost,
    withdrawSharedPost,
    setActivePlayerMedia,
    toggleCuratedMediaFavorite,
    activeChild,
    childrenProfiles,
    settings,
    updateSettings,
    setSection,
    myOwnStories,
    openCreateStory,
    openStoryById,
    setEditingStory,
    withdrawStory,
    getChildReviewHistoryForItem,
    setOpenAccessibilityDrawer,
    readingLevel,
  } = useApp();

  const copy = getReadingCopy(readingLevel);

  const [tab, setTab] = useState<'favorites' | 'stories' | 'originals' | 'keepsakes' | 'shared'>('favorites');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const blobUrls = useMemo(() => {
    const map: Record<string, string> = {};
    creations.forEach((c) => {
      if (c.blob) {
        map[c.id] = URL.createObjectURL(c.blob);
      }
    });
    return map;
  }, [creations]);

  const favoriteVideos = curatedMedia.filter(
    (m) => isCuratedMediaPlayableForChild(m) && m.favorite,
  );
  const approvedFriendsCount = friendRequests.filter((f) => isFriendshipActive(f)).length;
  const mySharedCopies = sharedPosts.filter(
    (p) => p.authorChildId === activeChild.childId,
  );
  const keepsakeItems = creations.filter((c) => c.isKeepsake);
  const sharedKeepsakes = sharedPosts.filter(
    (p) => p.approvalStatus === 'approved' && p.isKeepsake,
  );
  const handle = `@${activeChild.displayName.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '') || 'explorer'}`;

  return (
    <div className="space-y-6">
      {/* Personal Profile Header */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 sm:p-8 flex flex-col items-center text-center gap-4">
        <div
          className="h-22 w-22 rounded-full text-white text-3xl font-display font-bold flex items-center justify-center ring-4 ring-slate-100 dark:ring-slate-800 shadow-sm"
          style={{backgroundColor: activeChild.avatarColor}}
        >
          {activeChild.avatarInitial}
        </div>

        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {activeChild.displayName}
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            {handle} · Ages {activeChild.ageGroup}
          </p>
        </div>

        {/* Real Stats Row (Zero vanity metrics!) */}
        <div className="flex items-center justify-center gap-8 sm:gap-12 pt-1">
          <button
            type="button"
            onClick={() => setTab('favorites')}
            className="text-center cursor-pointer"
          >
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {favoriteVideos.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Favorites</div>
          </button>
          <button
            type="button"
            onClick={() => setTab('originals')}
            className="text-center cursor-pointer"
          >
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {creations.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Originals</div>
          </button>
          <button
            type="button"
            onClick={() => setSection('friends')}
            className="text-center cursor-pointer"
          >
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {approvedFriendsCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Friends</div>
          </button>
        </div>

        {/* Quick Actions: Switch Profile / Theme / Protected Adult Section */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {childrenProfiles.length > 1 && (
            <select
              aria-label="Switch child profile"
              value={activeChild.childId}
              onChange={(e) => updateSettings({activeChildId: e.target.value})}
              className="min-h-[40px] rounded-full border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {childrenProfiles.map((c) => (
                <option key={c.childId} value={c.childId}>
                  Switch to {c.displayName}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setSection('create')}
            className="min-h-[40px] px-4 rounded-full bg-coral text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-coral-hover cursor-pointer"
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Create New</span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({theme: settings.theme === 'dark' ? 'light' : 'dark'})}
            aria-label="Toggle theme"
            className="min-h-[40px] px-3.5 rounded-full border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {settings.theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Private Reading & Display Settings Card (never shows reading level publicly) */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-2xl bg-teal-600/12 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {copy.mySpace.readingCardTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {copy.mySpace.readingCardBody}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpenAccessibilityDrawer(true)}
          className="min-h-[40px] px-4 rounded-full bg-ink text-white dark:bg-coral text-xs font-semibold hover:opacity-90 whitespace-nowrap self-start sm:self-center cursor-pointer"
        >
          {copy.mySpace.openReadingBtn}
        </button>
      </section>

      {/* Quick Playground Destinations Strip (Preserves Music, Play, Explore, Watch Storyboards) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {label: 'Play Games', Icon: Gamepad2, sec: 'play' as const, color: 'text-amber-600 dark:text-amber-400'},
          {label: 'Music Studio', Icon: Music2, sec: 'music' as const, color: 'text-cobalt dark:text-sky-400'},
          {label: 'Explore Sites', Icon: Compass, sec: 'explore' as const, color: 'text-teal-600 dark:text-teal-400'},
          {label: 'Story Library', Icon: PlaySquare, sec: 'watch' as const, color: 'text-coral'},
        ].map(({label, Icon, sec, color}) => (
          <button
            key={sec}
            type="button"
            onClick={() => setSection(sec)}
            className="min-h-[54px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark px-4 flex items-center gap-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer"
          >
            <Icon className={`h-4 w-4 shrink-0 ${color}`} />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </section>

      {/* Profile Content Tabs */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-none">
        <div className="flex items-center gap-1">
          {[
            {id: 'favorites' as const, label: `Saved Videos (${favoriteVideos.length})`},
            {id: 'stories' as const, label: `Stories (${myOwnStories.length})`},
            {id: 'originals' as const, label: `Originals (${creations.length})`},
            {id: 'keepsakes' as const, label: `Keepsakes (${keepsakeItems.length + sharedKeepsakes.length})`},
            {id: 'shared' as const, label: `Shared (${mySharedCopies.filter((p) => !p.isKeepsake).length})`},
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative min-h-[44px] px-4 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                tab === t.id
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
              {tab === t.id && (
                <span className="absolute left-3 right-3 bottom-0 h-0.5 rounded-full bg-coral" />
              )}
            </button>
          ))}
        </div>
        <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums shrink-0 pr-1">
          <HardDrive className="h-3.5 w-3.5" />
          <span>{formatBytes(storageEstimate.usedBytes)} local</span>
        </div>
      </div>

      {/* Tab 1: Favorited Vertical Videos Grid */}
      {tab === 'favorites' && (
        favoriteVideos.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark py-12 px-6 text-center space-y-3">
            <Heart className="h-7 w-7 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              No saved videos yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Tap the heart button on any video in For You to save it to your personal profile.
            </p>
            <button
              type="button"
              onClick={() => setSection('for-you')}
              className="min-h-[42px] px-5 rounded-full bg-coral text-white text-xs font-semibold cursor-pointer"
            >
              Watch For You
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {favoriteVideos.map((vid) => (
              <div
                key={vid.mediaId}
                className="group relative aspect-[9/14] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setActivePlayerMedia(vid)}
                  className="absolute inset-0 w-full h-full cursor-pointer text-left"
                  aria-label={`Play ${vid.title}`}
                >
                  {mediaBlobUrls[vid.mediaId]?.posterUrl || vid.thumbnailUrl ? (
                    <img
                      src={mediaBlobUrls[vid.mediaId]?.posterUrl || vid.thumbnailUrl}
                      alt={vid.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-br from-slate-800 to-teal-900 flex items-center justify-center p-4 text-center">
                      <Play className="h-8 w-8 text-white/80" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3">
                    <p className="text-[11px] font-medium text-white/80 truncate">
                      {MEDIA_PLATFORM_LABELS[vid.platform]} · {vid.category}
                    </p>
                    <p className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                      {vid.title}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleCuratedMediaFavorite(vid.mediaId)}
                  aria-label="Remove from favorites"
                  className="absolute top-2.5 right-2.5 h-8 w-8 rounded-full bg-black/50 backdrop-blur-sm text-coral flex items-center justify-center cursor-pointer"
                >
                  <Heart className="h-4 w-4" fill="currentColor" />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {/* Tab 2: My 24h Stories (never displays moderation/pending/declined labels to children) */}
      {tab === 'stories' && (
        myOwnStories.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              You have not created a 24h story yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Share a note, sketch, video, or voice clip with your approved friends.
            </p>
            <button
              type="button"
              onClick={openCreateStory}
              className="min-h-[42px] px-5 rounded-full bg-coral text-white text-xs font-semibold cursor-pointer"
            >
              Create a Story
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your stories expire automatically after 24 hours.
              </p>
              <button
                type="button"
                onClick={openCreateStory}
                className="min-h-[36px] px-4 rounded-full bg-coral text-white text-xs font-semibold cursor-pointer"
              >
                + New Story
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myOwnStories.map((story) => {
                const localUrl = story.localMediaCreationId
                  ? blobUrls[story.localMediaCreationId] || null
                  : null;
                const storyState = normalizeApprovalStatus(story.creatorApprovalStatus);
                const storyHistory = getChildReviewHistoryForItem(story.storyId);
                const isPermanentDecline = storyState === 'rejected' || storyState === 'revoked';
                return (
                  <article
                    key={story.storyId}
                    className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden flex flex-col"
                  >
                    <div className="p-3">
                      <StoryContentPreview story={story} localBlobUrl={localUrl} compact />
                    </div>
                    <div className="px-4 pb-4 flex-1 flex flex-col gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <Clock className="h-3 w-3" />
                        <span>{formatRemainingTime(story.expiresAtMs, false)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{story.format}</span>
                        {story.version > 1 && <span>· v{story.version}</span>}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {story.title}
                      </h3>
                      <ApprovalStatusBadge
                        status={story.creatorApprovalStatus}
                        note={story.reviewerNote}
                        reasonCategory={story.reviewReasonCategory}
                        reviewerName={story.reviewedByAdultName}
                        reviewedAtMs={story.reviewedAtMs}
                        history={storyHistory}
                      />
                      <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openStoryById(story.storyId, false)}
                            className="min-h-[34px] px-3 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View</span>
                          </button>
                          {!isPermanentDecline && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStory(story);
                                setSection('create');
                              }}
                              className={`min-h-[34px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                storyState === 'changes_requested'
                                  ? 'bg-cobalt text-white hover:opacity-90'
                                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Pencil className="h-3 w-3" />
                              <span>
                                {storyState === 'changes_requested'
                                  ? copy.review.reviseBtn
                                  : 'Edit'}
                              </span>
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => withdrawStory(story.storyId)}
                          aria-label="Withdraw or delete story"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-slate-400 hover:text-coral hover:bg-coral/10 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )
      )}

      {/* Tab 3: Local Originals */}
      {tab === 'originals' && (
        creations.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              No original creations saved on this device yet.
            </p>
            <button
              type="button"
              onClick={() => setSection('create')}
              className="min-h-[42px] px-5 rounded-full bg-coral text-white text-xs font-semibold cursor-pointer"
            >
              Create Your First Item
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {creations.map((c) => (
              <article
                key={c.id}
                className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden flex flex-col"
              >
                {c.mediaType === 'video' && blobUrls[c.id] ? (
                  <video
                    src={blobUrls[c.id]}
                    controls
                    className="aspect-[4/3] w-full bg-slate-900 object-cover"
                  />
                ) : c.mediaType === 'audio' && blobUrls[c.id] ? (
                  <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center p-4 gap-3">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Local Audio Recording
                    </span>
                    <audio src={blobUrls[c.id]} controls className="w-full" />
                  </div>
                ) : (
                  <MediaArtwork
                    imageUrl={blobUrls[c.id]}
                    alt={c.title}
                    accentTheme={c.accentTheme}
                    mediaType={c.mediaType}
                  />
                )}
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <p className="text-[11px] text-teal-700 dark:text-teal-400 font-medium">
                    Original · Saved privately on device
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {c.title}
                  </h3>
                  {c.caption && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 flex-1">
                      {c.caption}
                    </p>
                  )}
                  {c.syncedPostId && (
                    <ApprovalStatusBadge
                      status={c.approvalStatus}
                      note={c.reviewerNote}
                      reasonCategory={c.reviewReasonCategory}
                      reviewerName={c.reviewedByAdultName}
                      reviewedAtMs={c.reviewedAtMs}
                      history={getChildReviewHistoryForItem(c.id, c.syncedPostId)}
                    />
                  )}
                  <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => shareCreationCopy(c.id)}
                        disabled={!activeChild.sharingEnabled}
                        className="min-h-[36px] px-3 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCreationKeepsake(c.id)}
                        aria-label="Toggle keepsake"
                        className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full cursor-pointer ${
                          c.isKeepsake
                            ? 'text-amber-600 bg-amber-50 dark:bg-amber-950/40'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Bookmark className="h-4 w-4" fill={c.isKeepsake ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteLocalCreation(c.id)}
                      aria-label="Delete original"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-slate-400 hover:text-coral hover:bg-coral/10 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {/* Tab 3: Keepsakes */}
      {tab === 'keepsakes' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {keepsakeItems.map((c) => (
            <div
              key={c.id}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5"
            >
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Local Keepsake
              </p>
              <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                {c.title}
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{c.caption}</p>
            </div>
          ))}
          {sharedKeepsakes.map((p) => (
            <div
              key={p.postId}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5"
            >
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Circle Keepsake · {p.authorName}
              </p>
              <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                {p.title}
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{p.caption}</p>
            </div>
          ))}
          {keepsakeItems.length === 0 && sharedKeepsakes.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Bookmark any creation or friend post to preserve it as a keepsake.
            </p>
          )}
        </div>
      )}

      {/* Tab 4: Submitted & Shared Copies */}
      {tab === 'shared' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/60 p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Every shared item waits for grown-up approval before friends can see it. Editing an item sends it back for approval. Removing a shared copy never deletes your private original.
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
            {mySharedCopies
              .filter((p) => !p.isKeepsake)
              .map((post) => {
                const isEditing = editingPostId === post.postId;
                const state = normalizeApprovalStatus(post.approvalStatus);
                const postHistory = getChildReviewHistoryForItem(post.postId);
                const isPermanentDecline = state === 'rejected' || state === 'revoked';
                return (
                  <div key={post.postId} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{formatRemainingTime(post.expiresAtMs, post.isKeepsake)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{post.mediaType}</span>
                          {post.version && post.version > 1 && <span>· v{post.version}</span>}
                        </div>
                        <ApprovalStatusBadge
                          status={post.approvalStatus}
                          note={post.reviewerNote}
                          reasonCategory={post.reviewReasonCategory}
                          reviewerName={post.reviewedByAdultName}
                          reviewedAtMs={post.reviewedAtMs}
                          history={postHistory}
                        />
                        {isEditing ? (
                          <div className="space-y-2 pt-2 max-w-md">
                            <input
                              type="text"
                              value={editTitle}
                              maxLength={120}
                              onChange={(e) => setEditTitle(e.target.value)}
                              placeholder="Title"
                              className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                            />
                            <textarea
                              value={editCaption}
                              maxLength={500}
                              rows={2}
                              onChange={(e) => setEditCaption(e.target.value)}
                              placeholder="Update your caption…"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-3 text-xs text-slate-900 dark:text-white"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={async () => {
                                  setSavingEdit(true);
                                  try {
                                    const ok = await editSharedPost(post.postId, {
                                      title: editTitle,
                                      caption: editCaption,
                                    });
                                    if (ok) setEditingPostId(null);
                                  } finally {
                                    setSavingEdit(false);
                                  }
                                }}
                                className="min-h-[36px] px-3.5 rounded-full bg-coral text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {savingEdit ? 'Sending…' : 'Save & Resubmit'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPostId(null)}
                                className="min-h-[36px] px-3 rounded-full border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                              {post.title}
                            </h3>
                            {post.caption && (
                              <p className="text-xs text-slate-600 dark:text-slate-300">{post.caption}</p>
                            )}
                          </>
                        )}
                      </div>
                      {!isEditing && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {!isPermanentDecline && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPostId(post.postId);
                                setEditTitle(post.title);
                                setEditCaption(post.caption);
                              }}
                              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                state === 'changes_requested'
                                  ? 'bg-cobalt text-white hover:opacity-90'
                                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>
                                {state === 'changes_requested'
                                  ? copy.review.reviseBtn
                                  : 'Edit'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => withdrawSharedPost(post.postId)}
                            className="min-h-[36px] px-3.5 rounded-full text-xs font-semibold text-coral hover:bg-coral/10 cursor-pointer"
                          >
                            {state === 'pending_approval' ? 'Withdraw' : 'Remove'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            {mySharedCopies.filter((p) => !p.isKeepsake).length === 0 && (
              <p className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No submitted items right now.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Heart,
  MessageCircle,
  Pencil,
  Reply,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {isTrustedEmbedUrl} from '../lib/mediaResolver';
import {
  isCuratedMediaPlayableForChild,
  MEDIA_PLATFORM_LABELS,
  type ModerationResult,
} from '../types';
import {formatRelativeTime} from './MediaArtwork';
import {ShareToFriendsSheet} from './ShareToFriendsSheet';

export const MediaPlayerModal: React.FC = () => {
  const {
    activePlayerMedia,
    setActivePlayerMedia,
    adultPreviewMedia,
    setAdultPreviewMedia,
    curatedMedia,
    mediaBlobUrls,
    sharedVideoShares,
    reviewSharedVideoShare,
    reviewCuratedMedia,
    adultUnlocked,
    toggleCuratedMediaFavorite,
    isOnline,
    activeChild,
    mediaComments,
    submitMediaComment,
    editMediaComment,
    deleteMediaComment,
    moderationPolicy,
  } = useApp();

  const [showComments, setShowComments] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyToId, setReplyToId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'held' | 'blocked';
    message: string;
  } | null>(null);

  const isAdultPreview = Boolean(adultUnlocked && adultPreviewMedia);
  const displayMedia = isAdultPreview ? adultPreviewMedia : activePlayerMedia;
  const previewShareId = isAdultPreview && adultPreviewMedia?.mediaId.startsWith('preview_')
    ? adultPreviewMedia.mediaId.slice('preview_'.length)
    : '';
  const previewShare = previewShareId
    ? sharedVideoShares.find((s) => s.shareId === previewShareId) || null
    : null;

  const closeModal = () => {
    setShareOpen(false);
    if (isAdultPreview) setAdultPreviewMedia(null);
    else setActivePlayerMedia(null);
  };

  useEffect(() => {
    setDraft('');
    setReplyToId('');
    setEditingId(null);
    setEditDraft('');
    setFeedback(null);
    setShareOpen(false);
  }, [displayMedia?.mediaId]);

  useEffect(() => {
    if (!displayMedia) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (shareOpen) setShareOpen(false);
        else closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayMedia?.mediaId, isAdultPreview, shareOpen]);

  const visibleComments = useMemo(() => {
    if (!displayMedia || isAdultPreview) return [];
    return mediaComments
      .filter(
        (c) =>
          c.mediaId === displayMedia.mediaId &&
          (c.status === 'published' ||
            (c.status === 'held' && c.authorChildId === activeChild.childId)),
      )
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [mediaComments, displayMedia, isAdultPreview, activeChild.childId]);

  if (!displayMedia) return null;

  const isDirectUpload = displayMedia.sourceType === 'direct_upload';
  const blobInfo = mediaBlobUrls[displayMedia.mediaId];

  // Enforce household-level approval & embeddability on child playback (adult preview mode is isolated behind unlocked adult state!)
  const isApprovedInHousehold = isAdultPreview
    ? true
    : curatedMedia.some(
        (m) => m.mediaId === displayMedia.mediaId && isCuratedMediaPlayableForChild(m),
      );

  const canPlayEmbed =
    isApprovedInHousehold &&
    !isDirectUpload &&
    displayMedia.embeddable &&
    isTrustedEmbedUrl(displayMedia.embedUrl);
  const canPlayNative = isApprovedInHousehold && isDirectUpload && Boolean(blobInfo?.videoUrl);
  const isPortrait = displayMedia.aspectRatio === '9:16';
  const platformName = MEDIA_PLATFORM_LABELS[displayMedia.platform];
  const maxLen = moderationPolicy.maxCommentLength || 300;
  const replyTarget = visibleComments.find((c) => c.commentId === replyToId) || null;
  const publishedCount = visibleComments.filter((c) => c.status === 'published').length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || submitting || isAdultPreview || !activePlayerMedia) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result: ModerationResult = await submitMediaComment(
        activePlayerMedia,
        trimmed,
        replyToId,
      );
      if (result.status === 'published') {
        setDraft('');
        setReplyToId('');
        setFeedback({tone: 'ok', message: result.childMessage || 'Comment posted!'});
      } else if (result.status === 'held') {
        setDraft('');
        setReplyToId('');
        setFeedback({tone: 'held', message: result.childMessage});
      } else {
        setFeedback({tone: 'blocked', message: result.childMessage});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await editMediaComment(commentId, trimmed);
      if (result.status === 'published') {
        setEditingId(null);
        setEditDraft('');
        setFeedback({tone: 'ok', message: 'Comment updated!'});
      } else if (result.status === 'held') {
        setEditingId(null);
        setEditDraft('');
        setFeedback({tone: 'held', message: result.childMessage});
      } else {
        setFeedback({tone: 'blocked', message: result.childMessage});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    await deleteMediaComment(commentId);
    if (editingId === commentId) {
      setEditingId(null);
      setEditDraft('');
    }
    setFeedback({tone: 'ok', message: 'Comment removed.'});
  };

  const modalMaxWidth = showComments && !isAdultPreview
    ? isPortrait
      ? 'max-w-4xl'
      : 'max-w-6xl'
    : isPortrait
      ? 'max-w-md'
      : 'max-w-4xl';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-player-title"
      onClick={closeModal}
    >
      <div
        className={`w-full ${modalMaxWidth} max-h-[94vh] overflow-y-auto lg:overflow-hidden rounded-3xl bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400 truncate">
              {isAdultPreview
                ? previewShare
                  ? `Adult Preview · ${platformName} · Shared by ${previewShare.senderChildNickname}`
                  : `Adult Preview · ${isDirectUpload ? 'Direct Upload' : platformName} · ${displayMedia.authorName}`
                : `${displayMedia.category} · ${platformName} · ${displayMedia.authorName}`}
            </p>
            <h2
              id="media-player-title"
              className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate"
            >
              {displayMedia.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAdultPreview && previewShare && previewShare.status === 'pending' && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    await reviewSharedVideoShare(previewShare.shareId, 'approve');
                    setAdultPreviewMedia(null);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await reviewSharedVideoShare(previewShare.shareId, 'decline');
                    setAdultPreviewMedia(null);
                  }}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Decline
                </button>
              </>
            )}

            {isAdultPreview &&
              !previewShare &&
              (displayMedia.approvalStatus || 'pending_approval') === 'pending_approval' &&
              (isDirectUpload || displayMedia.embeddable) && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await reviewCuratedMedia(displayMedia.mediaId, 'approve');
                      setAdultPreviewMedia(null);
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await reviewCuratedMedia(displayMedia.mediaId, 'reject');
                      setAdultPreviewMedia(null);
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                </>
              )}

            {!isAdultPreview && (
              <>
                {!isDirectUpload && (
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    aria-label="Share video with friends"
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                    <span className="hidden sm:inline">Share</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowComments((v) => !v)}
                  aria-label={showComments ? 'Hide comments' : 'Show comments'}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    showComments
                      ? 'bg-ink text-white dark:bg-cobalt'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <MessageCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">Comments</span>
                  <span className="tabular-nums">{publishedCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleCuratedMediaFavorite(displayMedia.mediaId)}
                  aria-label={displayMedia.favorite ? 'Remove from favorites' : 'Add to favorites'}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    displayMedia.favorite
                      ? 'bg-coral/15 text-coral'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Heart
                    className="h-4 w-4"
                    fill={displayMedia.favorite ? 'currentColor' : 'none'}
                  />
                  <span className="hidden sm:inline">
                    {displayMedia.favorite ? 'Favorited' : 'Favorite'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={closeModal}
              aria-label="Close video player"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main Content: Video + Supervised Comments Panel */}
        <div
          className={`flex flex-col ${
            showComments && !isAdultPreview ? 'lg:flex-row' : ''
          } flex-1 min-h-0`}
        >
          {/* Left: Official Sandboxed Player */}
          <div className="flex-1 flex flex-col min-w-0 bg-black">
            <div
              className={`w-full flex-1 flex items-center justify-center ${
                isPortrait ? 'aspect-[9/16] max-h-[62vh] lg:max-h-[76vh] mx-auto' : 'aspect-video'
              }`}
            >
              {isDirectUpload ? (
                !isApprovedInHousehold ? (
                  <div className="p-8 text-center text-white space-y-3 max-w-md">
                    <AlertTriangle className="h-9 w-9 mx-auto text-amber-400" />
                    <h3 className="text-base font-semibold">Waiting for parent approval</h3>
                    <p className="text-xs text-white/80 leading-relaxed">
                      This video is not available in your playground until a parent approves it.
                    </p>
                  </div>
                ) : !canPlayNative ? (
                  <div className="p-8 text-center text-white space-y-3 max-w-md">
                    <AlertTriangle className="h-9 w-9 mx-auto text-amber-400" />
                    <h3 className="text-base font-semibold">Video stored on another device</h3>
                    <p className="text-xs text-white/80 leading-relaxed">
                      This uploaded video is stored in PlayTok’s local media library on the device where your grown-up uploaded it.
                    </p>
                  </div>
                ) : (
                  <video
                    key={displayMedia.mediaId}
                    src={blobInfo?.videoUrl}
                    poster={blobInfo?.posterUrl || displayMedia.thumbnailUrl || undefined}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                )
              ) : !isOnline ? (
                <div className="p-8 text-center text-white space-y-3 max-w-sm">
                  <WifiOff className="h-9 w-9 mx-auto text-amber-400" />
                  <h3 className="text-base font-semibold">You are offline right now</h3>
                  <p className="text-xs text-white/75 leading-relaxed">
                    This {platformName} video needs an internet connection to play inside the app.
                    Try Play, Music, or uploaded videos while offline.
                  </p>
                </div>
              ) : !canPlayEmbed ? (
                <div className="p-8 text-center text-white space-y-3 max-w-md">
                  <AlertTriangle className="h-9 w-9 mx-auto text-amber-400" />
                  <h3 className="text-base font-semibold">Cannot play inside the app</h3>
                  <p className="text-xs text-white/80 leading-relaxed">
                    {displayMedia.embedNote ||
                      'This video is not available inside your playground right now.'}
                  </p>
                </div>
              ) : (
                <iframe
                  key={displayMedia.mediaId}
                  src={displayMedia.embedUrl}
                  title={displayMedia.title}
                  className="w-full h-full border-0"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                />
              )}
            </div>

            {displayMedia.description && (
              <div className="px-4 sm:px-5 py-2.5 bg-white dark:bg-surface-dark border-t border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {displayMedia.description}
              </div>
            )}

            {/* Honest In-App Containment Footer */}
            <div className="px-4 sm:px-5 py-2.5 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {isAdultPreview
                  ? 'Adult preview only — children cannot see or watch this video until you approve it for your household.'
                  : isDirectUpload
                    ? 'Playing locally inside PlayTok’s native video player. No external websites or redirects.'
                    : `Playing inside PlayTok via the official ${platformName} embed player. New tabs, pop-ups, and external redirects are blocked.`}
              </p>
            </div>
          </div>

          {/* Right: Supervised Comments Drawer (hidden in adult preview mode) */}
          {showComments && !isAdultPreview && (
            <aside className="w-full lg:w-[340px] xl:w-[380px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark flex flex-col max-h-[52vh] lg:max-h-[78vh]">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Friend Circle Comments
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Visible only to approved friends · Nicknames only
                  </p>
                </div>
              </div>

              {/* Comments List */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-[140px]">
                {visibleComments.length === 0 ? (
                  <div className="py-8 text-center space-y-1.5">
                    <MessageCircle className="h-6 w-6 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      No comments yet
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Be the first to share a kind thought about this video.
                    </p>
                  </div>
                ) : (
                  visibleComments.map((c) => {
                    const isMine = c.authorChildId === activeChild.childId;
                    const isEditing = editingId === c.commentId;
                    const parentComment = c.replyToId
                      ? visibleComments.find((p) => p.commentId === c.replyToId)
                      : null;

                    return (
                      <div
                        key={c.commentId}
                        className={`rounded-2xl p-3 border text-xs space-y-1.5 ${
                          c.status === 'held'
                            ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/70'
                            : 'bg-slate-50 dark:bg-slate-900/60 border-slate-100 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-6 w-6 rounded-full text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                              style={{backgroundColor: c.authorAvatarColor}}
                            >
                              {c.authorNickname[0]?.toUpperCase() || '?'}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {c.authorNickname}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                              {formatRelativeTime(c.createdAtMs)}
                              {c.edited ? ' · edited' : ''}
                            </span>
                          </div>
                        </div>

                        {parentComment && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 pl-2 border-l-2 border-slate-300 dark:border-slate-600 truncate">
                            Replying to {parentComment.authorNickname}: {parentComment.text}
                          </p>
                        )}

                        {c.status === 'held' && (
                          <p className="text-[10px] font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>Waiting for your grown-up to take a quick look</span>
                          </p>
                        )}

                        {isEditing ? (
                          <div className="space-y-2 pt-1">
                            <textarea
                              rows={2}
                              maxLength={maxLen}
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white resize-none"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft('');
                                }}
                                className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={submitting || !editDraft.trim()}
                                onClick={() => handleSaveEdit(c.commentId)}
                                className="min-h-[30px] px-2.5 rounded-lg bg-teal-600 text-white text-[11px] font-medium flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="h-3 w-3" />
                                <span>Save</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                            {c.text}
                          </p>
                        )}

                        {!isEditing && (
                          <div className="flex items-center gap-3 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {c.status === 'published' && activeChild.commentsEnabled && (
                              <button
                                type="button"
                                onClick={() => setReplyToId(c.commentId)}
                                className="flex items-center gap-1 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                              >
                                <Reply className="h-3 w-3" />
                                <span>Reply</span>
                              </button>
                            )}
                            {isMine && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(c.commentId);
                                    setEditDraft(c.text);
                                    setFeedback(null);
                                  }}
                                  className="flex items-center gap-1 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(c.commentId)}
                                  className="flex items-center gap-1 text-coral/90 hover:text-coral cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Friendly Age-Appropriate Feedback Banner */}
              {feedback && (
                <div
                  className={`mx-4 mb-2 rounded-xl px-3 py-2 text-[11px] leading-snug border flex items-start justify-between gap-2 ${
                    feedback.tone === 'ok'
                      ? 'bg-teal-50 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                      : feedback.tone === 'held'
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        : 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800 text-orange-900 dark:text-orange-200'
                  }`}
                >
                  <span>{feedback.message}</span>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    aria-label="Dismiss message"
                    className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Comment Composer */}
              <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
                {!activeChild.commentsEnabled ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                    Comments are paused right now by your grown-up.
                  </p>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-2">
                    {replyTarget && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-slate-700">
                        <span className="truncate">
                          Replying to <strong>{replyTarget.authorNickname}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setReplyToId('')}
                          aria-label="Cancel reply"
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <div className="flex items-end gap-2">
                      <textarea
                        rows={2}
                        maxLength={maxLen}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`Share a kind comment as ${activeChild.displayName.split(' ')[0]}…`}
                        aria-label="Write a comment"
                        className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting || !draft.trim()}
                        aria-label="Post comment"
                        className="min-h-[42px] min-w-[42px] rounded-xl bg-coral text-white flex items-center justify-center hover:bg-coral-hover disabled:opacity-45 transition-colors cursor-pointer shrink-0"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Keep it kind — never share personal info.</span>
                      <span className="tabular-nums">
                        {draft.length}/{maxLen}
                      </span>
                    </div>
                  </form>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>

      {!isAdultPreview && activePlayerMedia && activePlayerMedia.sourceType !== 'direct_upload' && (
        <ShareToFriendsSheet
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          title={activePlayerMedia.title}
          itemType="video"
          media={activePlayerMedia}
        />
      )}
    </div>
  );
};

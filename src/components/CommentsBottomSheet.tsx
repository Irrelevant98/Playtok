import React, {useEffect, useMemo, useState} from 'react';
import {Check, Clock, MessageCircle, Pencil, Reply, Send, Trash2, X} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import type {CuratedMediaItem, ModerationResult, SharedPost} from '../types';
import {formatRelativeTime} from './MediaArtwork';
import {getReadingCopy} from '../lib/readingCopy';
import {ReadAloudButton} from './ReadAloudButton';
import {VoiceDictationButton} from './VoiceDictationButton';

interface CommentsBottomSheetProps {
  open: boolean;
  onClose: () => void;
  media?: CuratedMediaItem | null;
  post?: SharedPost | null;
}

export const CommentsBottomSheet: React.FC<CommentsBottomSheetProps> = ({
  open,
  onClose,
  media,
  post,
}) => {
  const {
    activeChild,
    mediaComments,
    submitMediaComment,
    editMediaComment,
    deleteMediaComment,
    comments,
    addCommentToPost,
    moderationPolicy,
    readingLevel,
  } = useApp();

  const copy = getReadingCopy(readingLevel);

  const [draft, setDraft] = useState('');
  const [replyToId, setReplyToId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'held' | 'blocked';
    message: string;
  } | null>(null);

  useEffect(() => {
    setDraft('');
    setReplyToId('');
    setEditingId(null);
    setEditDraft('');
    setFeedback(null);
  }, [media?.mediaId, post?.postId, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const visibleMediaComments = useMemo(() => {
    if (!media) return [];
    return mediaComments
      .filter(
        (c) =>
          c.mediaId === media.mediaId &&
          (c.status === 'published' ||
            (c.status === 'held' && c.authorChildId === activeChild.childId)),
      )
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [media, mediaComments, activeChild.childId]);

  const visiblePostComments = useMemo(() => {
    if (!post) return [];
    return comments
      .filter((c) => c.postId === post.postId)
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [post, comments]);

  if (!open || (!media && !post)) return null;

  const isMedia = Boolean(media);
  const maxLen = moderationPolicy.maxCommentLength || 280;
  const count = isMedia
    ? visibleMediaComments.filter((c) => c.status === 'published').length
    : visiblePostComments.length;

  const replyTargetName = isMedia
    ? visibleMediaComments.find((c) => c.commentId === replyToId)?.authorNickname
    : visiblePostComments.find((c) => c.commentId === replyToId)?.authorName;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      if (media) {
        const result: ModerationResult = await submitMediaComment(media, trimmed, replyToId);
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
      } else if (post) {
        const result: ModerationResult = await addCommentToPost(
          post.postId,
          trimmed,
          replyToId,
          false,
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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end lg:items-center lg:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
      onClick={onClose}
    >
      <div
        className="w-full lg:w-[420px] lg:h-[calc(100vh-2rem)] lg:mr-4 max-h-[78dvh] lg:max-h-none rounded-t-3xl lg:rounded-3xl bg-white dark:bg-surface-dark border-t lg:border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle (Mobile) */}
        <div className="lg:hidden pt-2.5 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {count} {count === 1 ? 'comment' : 'comments'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Approved circle only · Nicknames only
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="min-h-[40px] min-w-[40px] rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Thread */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {isMedia && visibleMediaComments.length === 0 && (
            <div className="py-10 text-center space-y-2">
              <MessageCircle className="h-7 w-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No comments yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {copy.comments.emptyText}
              </p>
            </div>
          )}

          {!isMedia && visiblePostComments.length === 0 && (
            <div className="py-10 text-center space-y-2">
              <MessageCircle className="h-7 w-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No comments yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {copy.comments.emptyText}
              </p>
            </div>
          )}

          {isMedia &&
            visibleMediaComments.map((c) => {
              const isMine = c.authorChildId === activeChild.childId;
              const isEditing = editingId === c.commentId;
              const parentComment = c.replyToId
                ? visibleMediaComments.find((p) => p.commentId === c.replyToId)
                : null;

              return (
                <div key={c.commentId} className="flex items-start gap-3">
                  <div
                    className="h-9 w-9 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                    style={{backgroundColor: c.authorAvatarColor}}
                  >
                    {c.authorNickname[0]?.toUpperCase() || '?'}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {c.authorNickname}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatRelativeTime(c.createdAtMs)}
                        {c.edited ? ' · edited' : ''}
                      </span>
                    </div>

                    {parentComment && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Replying to @{parentComment.authorNickname}: {parentComment.text}
                      </p>
                    )}

                    {c.status === 'held' && (
                      <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>Waiting for your grown-up to review</span>
                      </p>
                    )}

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          maxLength={maxLen}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white resize-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <VoiceDictationButton
                            compact
                            label={copy.comments.voiceHint}
                            onTranscript={(spoken) =>
                              setEditDraft((prev) => (prev ? `${prev} ${spoken}` : spoken))
                            }
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft('');
                              }}
                              className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submitting || !editDraft.trim()}
                              onClick={() => handleSaveEdit(c.commentId)}
                              className="min-h-[34px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                        {c.text}
                      </p>
                    )}

                    {!isEditing && (
                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <ReadAloudButton
                          text={`${c.authorNickname} wrote: ${c.text}`}
                          label="Listen"
                          compact
                          showHighlightPreview
                        />
                        {c.status === 'published' && activeChild.commentsEnabled && (
                          <button
                            type="button"
                            onClick={() => setReplyToId(c.commentId)}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" />
                            <span>{copy.comments.replyLabel}</span>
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
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteMediaComment(c.commentId);
                                setFeedback({tone: 'ok', message: 'Comment removed.'});
                              }}
                              className="inline-flex items-center gap-1 text-coral/90 hover:text-coral cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

          {!isMedia &&
            visiblePostComments.map((c) => (
              <div key={c.commentId} className="flex items-start gap-3">
                <div
                  className={`h-9 w-9 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0 ${
                    c.authorKind === 'adult' ? 'bg-ink' : 'bg-teal-600'
                  }`}
                >
                  {c.authorName[0]?.toUpperCase() || '?'}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {c.authorName}
                      {c.authorKind === 'adult' ? ' · Adult' : ''}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatRelativeTime(c.createdAtMs)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                    {c.text}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-0.5">
                    <ReadAloudButton
                      text={`${c.authorName} wrote: ${c.text}`}
                      label="Listen"
                      compact
                      showHighlightPreview
                    />
                    {activeChild.commentsEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyToId(c.commentId);
                          setDraft(`@${c.authorName.split(' ')[0]} `);
                        }}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Reply className="h-3.5 w-3.5" />
                        <span>{copy.comments.replyLabel}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
        </div>

        {/* Friendly Moderation Notice */}
        {feedback && (
          <div
            className={`mx-4 mb-2 rounded-2xl px-3.5 py-2.5 text-xs leading-snug border flex items-start justify-between gap-2 shrink-0 ${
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
              aria-label="Dismiss note"
              className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Pinned Composer */}
        <div className="p-4 pb-safe border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-surface-dark shrink-0">
          {!activeChild.commentsEnabled ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
              {copy.comments.paused}
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2">
              {replyTargetName && (
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl px-3 py-1.5">
                  <span>
                    Replying to <strong>@{replyTargetName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyToId('')}
                    aria-label="Cancel reply"
                    className="cursor-pointer text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <div
                  className="h-9 w-9 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                  style={{backgroundColor: activeChild.avatarColor}}
                >
                  {activeChild.avatarInitial}
                </div>
                <input
                  type="text"
                  maxLength={maxLen}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={copy.comments.placeholder}
                  aria-label="Write a comment"
                  className="flex-1 min-h-[44px] rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                />
                <VoiceDictationButton
                  compact
                  label={copy.comments.voiceHint}
                  onTranscript={(spoken) =>
                    setDraft((prev) => (prev ? `${prev} ${spoken}` : spoken))
                  }
                />
                <button
                  type="submit"
                  disabled={submitting || !draft.trim()}
                  aria-label="Send comment"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-coral text-white flex items-center justify-center hover:bg-coral-hover disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center justify-between px-1 text-[10px] text-slate-400">
                <span>{copy.comments.kindHint}</span>
                <span className="tabular-nums">
                  {draft.length}/{maxLen}
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

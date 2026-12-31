import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Bell, BookOpen, CheckCheck, Heart, MessageCircle, Play, Share2, X} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import type {ChildNotification} from '../types';
import {formatRelativeTime} from './MediaArtwork';
import {getReadingCopy} from '../lib/readingCopy';
import {ReadAloudButton} from './ReadAloudButton';

interface ChildNotificationBellProps {
  /** Use translucent dark overlay styling on top of the full-screen For You feed */
  variant?: 'header' | 'overlay';
}

export const ChildNotificationBell: React.FC<ChildNotificationBellProps> = ({
  variant = 'header',
}) => {
  const {
    visibleChildNotifications,
    unreadChildNotificationCount,
    markChildNotificationRead,
    markAllChildNotificationsRead,
    openSharedVideoNotification,
    openStoryNotification,
    setSection,
    readingLevel,
  } = useApp();

  const copy = getReadingCopy(readingLevel);
  const [open, setOpen] = useState(false);
  const [anchorRect, setAnchorRect] = useState<{top: number; right: number} | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const updateAnchor = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      setAnchorRect({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    updateAnchor();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!dialogRef.current || !dialogRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updateAnchor);
    window.addEventListener('scroll', updateAnchor, true);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updateAnchor);
      window.removeEventListener('scroll', updateAnchor, true);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  const handleOpenNotification = async (notif: ChildNotification) => {
    if (notif.type === 'story_shared' && notif.storyId) {
      setOpen(false);
      await openStoryNotification(notif);
    } else if (notif.type === 'video_shared' || notif.mediaId || notif.postId) {
      setOpen(false);
      await openSharedVideoNotification(notif);
    } else {
      await markChildNotificationRead(notif.notificationId, true);
    }
  };

  const iconForType = (type: ChildNotification['type']) => {
    switch (type) {
      case 'video_liked':
        return {Icon: Heart, ring: 'bg-coral text-white'};
      case 'video_commented':
        return {Icon: MessageCircle, ring: 'bg-cobalt text-white'};
      case 'story_shared':
        return {Icon: BookOpen, ring: 'bg-amber-500 text-white'};
      default:
        return {Icon: Share2, ring: 'bg-teal-600 text-white'};
    }
  };

  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640;

  return (
    <div ref={rootRef} className="relative z-[1]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={
          unreadChildNotificationCount > 0
            ? `Notifications (${unreadChildNotificationCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
          variant === 'overlay'
            ? open
              ? 'bg-coral text-white shadow-lg ring-2 ring-white/30'
              : 'bg-black/60 text-white hover:bg-black/80 border border-white/20 shadow-lg backdrop-blur-md'
            : open
              ? 'bg-coral/15 text-coral'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <Bell className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        {unreadChildNotificationCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-coral text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shadow-sm ring-2 ring-white dark:ring-surface-dark"
          >
            {unreadChildNotificationCount > 99 ? '99+' : unreadChildNotificationCount}
          </span>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* Mobile backdrop */}
            <div
              className="sm:hidden fixed inset-0 z-[70] bg-black/50 backdrop-blur-[1px]"
              onClick={() => setOpen(false)}
            />

            <div
              ref={dialogRef}
              role="dialog"
              aria-label="Notifications"
              style={
                isDesktop && anchorRect
                  ? {top: `${anchorRect.top}px`, right: `${anchorRect.right}px`}
                  : undefined
              }
              className="fixed bottom-0 left-0 right-0 sm:bottom-auto sm:left-auto z-[75] w-full sm:w-[360px] max-h-[75dvh] sm:max-h-[480px] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-surface-dark border-t sm:border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-white animate-sheet-up"
            >
              <div className="sm:hidden flex justify-center pt-2.5">
                <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              </div>

            <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {copy.inbox.notificationsHeading}
                </h2>
                {unreadChildNotificationCount > 0 && (
                  <span className="text-[11px] font-semibold text-coral tabular-nums">
                    {unreadChildNotificationCount} new
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {unreadChildNotificationCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllChildNotificationsRead}
                    className="min-h-[32px] px-2.5 rounded-full text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>{copy.inbox.markAllRead}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="min-h-[32px] min-w-[32px] rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {visibleChildNotifications.length === 0 ? (
                <div className="py-12 px-6 text-center space-y-2">
                  <Bell className="h-7 w-7 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                    {copy.inbox.emptyNotificationsTitle}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.inbox.emptyNotificationsBody}
                  </p>
                </div>
              ) : (
                visibleChildNotifications.map((notif) => {
                  const {Icon, ring} = iconForType(notif.type);
                  const isStory = notif.type === 'story_shared' && Boolean(notif.storyId);
                  const canWatch = notif.type === 'video_shared' || Boolean(notif.mediaId);
                  const canOpen = isStory || canWatch;
                  return (
                    <div
                      key={notif.notificationId}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenNotification(notif)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenNotification(notif);
                        }
                      }}
                      className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer ${
                        !notif.read ? 'bg-coral/[0.05] dark:bg-coral/[0.08]' : ''
                      }`}
                    >
                      <div className="relative shrink-0">
                        <div
                          className="h-10 w-10 rounded-full text-white text-sm font-bold flex items-center justify-center"
                          style={{backgroundColor: notif.actorAvatarColor}}
                        >
                          {notif.actorNickname[0]?.toUpperCase() || '?'}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-surface-dark ${ring}`}
                        >
                          <Icon className="h-2.5 w-2.5" />
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-[13px] font-medium text-slate-900 dark:text-white leading-snug">
                          {notif.message}
                        </p>
                        {notif.title && (
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                            {notif.title}
                          </p>
                        )}
                        <p className="mt-1 text-[10px] text-slate-400 tabular-nums">
                          {formatRelativeTime(notif.createdAtMs)}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0 self-center">
                        <div className="flex items-center gap-1">
                          {!notif.read && (
                            <span
                              className="h-2 w-2 rounded-full bg-coral"
                              aria-label="Unread"
                            />
                          )}
                          <ReadAloudButton
                            text={`${notif.message}${notif.title ? `. ${notif.title}` : ''}`}
                            label="Listen"
                            compact
                          />
                        </div>
                        {canOpen && (
                          <span className="min-h-[28px] px-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1">
                            {isStory ? (
                              <BookOpen className="h-2.5 w-2.5" />
                            ) : (
                              <Play className="h-2.5 w-2.5" fill="currentColor" />
                            )}
                            <span>{isStory ? 'View' : 'Watch'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 shrink-0 pb-safe">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSection('inbox');
                }}
                className="w-full min-h-[34px] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-coral transition-colors cursor-pointer"
              >
                Open {copy.inbox.openInbox.replace(/^Open\s+(full\s+)?/i, '')}
              </button>
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
};

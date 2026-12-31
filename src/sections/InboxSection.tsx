import React, {useMemo, useState} from 'react';
import {
  Ban,
  Bell,
  Bookmark,
  BookOpen,
  Check,
  CheckCheck,
  Heart,
  MessageCircle,
  Play,
  Share2,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {formatRelativeTime} from '../components/MediaArtwork';
import {ReadAloudButton} from '../components/ReadAloudButton';
import {getReadingCopy} from '../lib/readingCopy';
import {
  CHILD_CONSENT_REMINDER,
  getFriendshipDisplayStatus,
  getNormalizedChildConsent,
  isCuratedMediaPlayableForChild,
  type FriendRequest,
} from '../types';

type InboxFilter = 'all' | 'comments' | 'friends' | 'shares';

export const InboxSection: React.FC = () => {
  const {
    adultUser,
    activity,
    mediaComments,
    curatedMedia,
    friendRequests,
    activeChild,
    respondFriendInvitationAsChild,
    withdrawFriendRequest,
    blockFriendAccount,
    setActivePlayerMedia,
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
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [confirmBlockId, setConfirmBlockId] = useState<string | null>(null);

  const myUid = adultUser?.uid || 'local_adult';
  const isOutgoingRequest = (fr: FriendRequest) =>
    (fr.requesterAdultUid === myUid && fr.recipientAdultUid !== myUid) ||
    (fr.requesterAdultUid === fr.recipientAdultUid &&
      fr.requesterChildName.trim().toLowerCase() === activeChild.displayName.trim().toLowerCase());

  const filteredNotifications = useMemo(() => {
    return visibleChildNotifications.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'comments') return n.type === 'video_commented';
      if (filter === 'shares')
        return n.type === 'video_shared' || n.type === 'video_liked' || n.type === 'story_shared';
      return false;
    });
  }, [visibleChildNotifications, filter]);

  const pendingFriends = useMemo(
    () =>
      friendRequests.filter(
        (f) =>
          f.status === 'pending' &&
          !f.blocked &&
          !f.requesterChildWithdrawn &&
          !f.childDeclined &&
          getNormalizedChildConsent(f) !== 'declined',
      ),
    [friendRequests],
  );

  // Recent published comments on playable curated media in the active household (never shows blocked/held items!)
  const recentCircleComments = useMemo(() => {
    const playableMediaIds = new Set(
      curatedMedia.filter((m) => isCuratedMediaPlayableForChild(m)).map((m) => m.mediaId),
    );
    return mediaComments
      .filter((c) => c.status === 'published' && playableMediaIds.has(c.mediaId))
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 12);
  }, [mediaComments, curatedMedia]);

  const filteredActivity = useMemo(() => {
    return activity
      .filter((item) => {
        if (filter === 'all') return true;
        if (filter === 'comments') return item.type === 'comment' || item.type === 'reply';
        if (filter === 'friends') return item.type === 'friend';
        if (filter === 'shares')
          return item.type === 'share' || item.type === 'like' || item.type === 'keepsake';
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [activity, filter]);

  const iconForActivity = (type: (typeof activity)[number]['type']) => {
    switch (type) {
      case 'like':
        return {Icon: Heart, bg: 'bg-coral/15 text-coral'};
      case 'comment':
      case 'reply':
        return {Icon: MessageCircle, bg: 'bg-cobalt/15 text-cobalt dark:text-sky-400'};
      case 'friend':
        return {Icon: Users, bg: 'bg-teal-600/15 text-teal-700 dark:text-teal-400'};
      case 'keepsake':
        return {Icon: Bookmark, bg: 'bg-amber-500/15 text-amber-700 dark:text-amber-400'};
      default:
        return {Icon: Share2, bg: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'};
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">
            {copy.sections.inbox.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {copy.sections.inbox.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSection('friends')}
          className="min-h-[42px] px-4 rounded-full bg-ink text-white dark:bg-coral text-xs font-semibold inline-flex items-center gap-2 self-start cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add Friend via QR</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
        {[
          {id: 'all' as const, label: 'All Activity'},
          {id: 'comments' as const, label: 'Comments & Replies'},
          {id: 'friends' as const, label: `Friends (${pendingFriends.length})`},
          {id: 'shares' as const, label: 'Likes & Shares'},
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-coral text-white'
                : 'bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Pending Friend Invitations Banner (Dual-consent: independent child choice) */}
      {(filter === 'all' || filter === 'friends') && pendingFriends.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {copy.inbox.invitationsHeading}
            </h2>
          </div>
          <div className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/30 px-4 py-2.5 flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <p className="text-xs font-medium text-teal-900 dark:text-teal-200 leading-relaxed">
                {CHILD_CONSENT_REMINDER}
              </p>
            </div>
            <ReadAloudButton text={CHILD_CONSENT_REMINDER} label="Listen" compact />
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
            {pendingFriends.map((fr) => {
              const outgoing = isOutgoingRequest(fr);
              const otherName = outgoing ? fr.recipientChildName : fr.requesterChildName;
              const otherAdultUid = outgoing ? fr.recipientAdultUid : fr.requesterAdultUid;
              const childConsent = getNormalizedChildConsent(fr);
              const statusInfo = getFriendshipDisplayStatus(fr);
              const confirmBlock = confirmBlockId === fr.requestId;
              return (
                <div
                  key={fr.requestId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-full bg-teal-600 text-white font-semibold flex items-center justify-center shrink-0">
                      {otherName[0]?.toUpperCase() || '?'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {otherName}
                        </p>
                        <span className="inline-flex items-center rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          {statusInfo.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {outgoing
                          ? copy.friends.outgoingHint
                          : childConsent === 'accepted'
                            ? copy.friends.acceptedWaitingHint
                            : copy.friends.incomingHint}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <ReadAloudButton
                      text={`${otherName}. ${statusInfo.label}. ${
                        outgoing
                          ? copy.friends.outgoingHint
                          : childConsent === 'accepted'
                            ? copy.friends.acceptedWaitingHint
                            : copy.friends.incomingHint
                      }`}
                      label="Listen"
                      compact
                    />
                    {outgoing ? (
                      <button
                        type="button"
                        onClick={() => withdrawFriendRequest(fr.requestId)}
                        className="min-h-[38px] px-3.5 rounded-full border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{copy.friends.withdrawBtn}</span>
                      </button>
                    ) : (
                      <>
                        {childConsent !== 'accepted' && (
                          <button
                            type="button"
                            onClick={() => respondFriendInvitationAsChild(fr.requestId, 'accept')}
                            className="min-h-[38px] px-3.5 rounded-full bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-teal-700 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{copy.friends.acceptBtn}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => respondFriendInvitationAsChild(fr.requestId, 'decline')}
                          className="min-h-[38px] px-3.5 rounded-full border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{copy.friends.declineBtn}</span>
                        </button>
                      </>
                    )}
                    {confirmBlock ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            blockFriendAccount({
                              targetAdultUid: otherAdultUid,
                              targetLabel: otherName,
                              requestId: fr.requestId,
                            });
                            setConfirmBlockId(null);
                          }}
                          className="min-h-[36px] px-3 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                        >
                          Confirm block
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBlockId(null)}
                          className="min-h-[36px] px-2.5 rounded-full text-xs text-slate-500 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmBlockId(fr.requestId)}
                        className="min-h-[38px] px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label={`Block ${otherName}`}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Block</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Friendly Child Notifications */}
      {filter !== 'friends' && filteredNotifications.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-coral" />
              <span>{copy.inbox.notificationsHeading}</span>
              {unreadChildNotificationCount > 0 && (
                <span className="text-[11px] font-bold text-coral tabular-nums">
                  ({unreadChildNotificationCount} new)
                </span>
              )}
            </h2>
            {unreadChildNotificationCount > 0 && (
              <button
                type="button"
                onClick={markAllChildNotificationsRead}
                className="min-h-[34px] px-3 rounded-full border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>{copy.inbox.markAllRead}</span>
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
            {filteredNotifications.map((n) => {
              const isStory = n.type === 'story_shared' && Boolean(n.storyId);
              const isShare = n.type === 'video_shared';
              const isLike = n.type === 'video_liked';
              const Icon = isStory ? BookOpen : isShare ? Play : isLike ? Heart : MessageCircle;
              const tone = isStory
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                : isShare
                  ? 'bg-coral/15 text-coral'
                  : isLike
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'bg-cobalt/15 text-cobalt dark:text-sky-400';

              const handleClick = () => {
                if (isStory) {
                  openStoryNotification(n);
                } else if (isShare) {
                  openSharedVideoNotification(n);
                } else if (!n.read) {
                  markChildNotificationRead(n.notificationId, true);
                }
              };

              return (
                <div
                  key={n.notificationId}
                  onClick={handleClick}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleClick();
                    }
                  }}
                  className={`p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    !n.read
                      ? 'bg-coral/[0.04] dark:bg-coral/[0.08] hover:bg-coral/[0.08]'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${tone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-slate-900 dark:text-white leading-snug">
                        {!n.read && (
                          <span
                            className="inline-block h-2 w-2 rounded-full bg-coral mr-1.5 align-middle"
                            aria-label="Unread"
                          />
                        )}
                        <span className={!n.read ? 'font-semibold' : 'font-medium'}>
                          {n.message}
                        </span>
                      </p>
                      {n.title && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          {n.title}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeTime(n.createdAtMs)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ReadAloudButton
                      text={`${n.message}${n.title ? `. ${n.title}` : ''}`}
                      label="Listen"
                      compact
                    />
                    {(isShare || isStory) && (
                      <span className="min-h-[34px] px-3 rounded-full bg-coral text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                        {isStory ? (
                          <BookOpen className="h-3 w-3" />
                        ) : (
                          <Play className="h-3 w-3" fill="currentColor" />
                        )}
                        <span>{isStory ? 'View' : 'Watch'}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Video Comments */}
      {(filter === 'all' || filter === 'comments') && recentCircleComments.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Video Comments in Your Circle
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
            {recentCircleComments.map((c) => {
              const targetMedia = curatedMedia.find(
                (m) => m.mediaId === c.mediaId && isCuratedMediaPlayableForChild(m),
              );
              return (
                <div key={c.commentId} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className="h-10 w-10 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                      style={{backgroundColor: c.authorAvatarColor}}
                    >
                      {c.authorNickname[0]?.toUpperCase() || '?'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug">
                        <strong>{c.authorNickname}</strong> commented on{' '}
                        <span className="font-medium">{c.mediaTitle}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        “{c.text}”
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeTime(c.createdAtMs)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ReadAloudButton
                      text={`${c.authorNickname} commented on ${c.mediaTitle}: ${c.text}`}
                      label="Listen"
                      compact
                    />
                    {targetMedia && (
                      <button
                        type="button"
                        onClick={() => setActivePlayerMedia(targetMedia)}
                        className="min-h-[38px] px-3 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 shrink-0 hover:bg-coral hover:text-white transition-colors cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" fill="currentColor" />
                        <span>Watch</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Activity Feed */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Updates</h2>
        {filteredActivity.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark py-12 px-6 text-center">
            <Bell className="h-7 w-7 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              {copy.inbox.emptyActivityTitle}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {copy.inbox.emptyActivityBody}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
            {filteredActivity.map((item) => {
              const {Icon, bg} = iconForActivity(item.type);
              return (
                <div key={item.id} className="p-4 flex items-center gap-3.5">
                  <div
                    className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${bg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug">
                      {item.message}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {formatRelativeTime(item.createdAtMs)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

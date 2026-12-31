import React, {useState} from 'react';
import {
  Ban,
  Check,
  Clock,
  Heart,
  MessageCircle,
  Plus,
  QrCode,
  ScanLine,
  Share2,
  ShieldCheck,
  UserMinus,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {QrCodeCard} from '../components/QrModals';
import {CommentsBottomSheet} from '../components/CommentsBottomSheet';
import {ShareToFriendsSheet} from '../components/ShareToFriendsSheet';
import {ReadAloudButton} from '../components/ReadAloudButton';
import {getReadingCopy} from '../lib/readingCopy';
import {formatRelativeTime, formatRemainingTime, MediaArtwork} from '../components/MediaArtwork';
import {
  AVATAR_COLORS,
  CHILD_CONSENT_REMINDER,
  getFriendshipDisplayStatus,
  getNormalizedChildConsent,
  isContentPublishedApproved,
  isFriendshipActive,
  normalizeApprovalStatus,
  type FriendRequest,
  type InviteType,
  type SharedPost,
} from '../types';

export const FriendsSection: React.FC = () => {
  const {
    adultUser,
    friendRequests,
    invitations,
    sharedPosts,
    comments,
    toggleLikePost,
    activeChild,
    createQrInvite,
    respondFriendInvitationAsChild,
    withdrawFriendRequest,
    endFriendship,
    blockFriendAccount,
    visibleReceivedStories,
    myOwnStories,
    openCreateStory,
    openStoryById,
    setOpenQrScannerModal,
    setSection,
    showToast,
    readingLevel,
  } = useApp();

  const copy = getReadingCopy(readingLevel);

  const [inviteType, setInviteType] = useState<InviteType>('child_to_child');
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [commentPost, setCommentPost] = useState<SharedPost | null>(null);
  const [sharePost, setSharePost] = useState<SharedPost | null>(null);
  const [confirmEndId, setConfirmEndId] = useState<string | null>(null);
  const [confirmBlockId, setConfirmBlockId] = useState<string | null>(null);

  const myUid = adultUser?.uid || 'local_adult';
  const isOutgoingRequest = (fr: FriendRequest) =>
    (fr.requesterAdultUid === myUid && fr.recipientAdultUid !== myUid) ||
    (fr.requesterAdultUid === fr.recipientAdultUid &&
      fr.requesterChildName.trim().toLowerCase() === activeChild.displayName.trim().toLowerCase());
  const getOtherFriendInfo = (fr: FriendRequest) => {
    const outgoing = isOutgoingRequest(fr);
    return {
      outgoing,
      name: outgoing ? fr.recipientChildName : fr.requesterChildName,
      adultUid: outgoing ? fr.recipientAdultUid : fr.requesterAdultUid,
    };
  };

  const approvedFriends = friendRequests.filter((f) => isFriendshipActive(f));
  // Declined, withdrawn, revoked, and blocked requests never reappear here.
  const pendingFriends = friendRequests.filter(
    (f) =>
      f.status === 'pending' &&
      !f.blocked &&
      !f.requesterChildWithdrawn &&
      !f.childDeclined &&
      getNormalizedChildConsent(f) !== 'declined',
  );

  const now = Date.now();
  // Fail closed: ONLY explicitly approved posts appear in the shared circle feed.
  const circlePosts = sharedPosts
    .filter((p) => isContentPublishedApproved(p.approvalStatus) && (p.isKeepsake || p.expiresAtMs > now))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const myNeedsAttentionCount =
    sharedPosts.filter(
      (p) =>
        p.authorChildId === activeChild.childId &&
        normalizeApprovalStatus(p.approvalStatus) !== 'approved',
    ).length +
    myOwnStories.filter(
      (s) => normalizeApprovalStatus(s.creatorApprovalStatus) !== 'approved',
    ).length;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const inv = await createQrInvite(
        inviteType,
        label.trim() || activeChild.displayName,
        24,
      );
      setLabel('');
      showToast(`Created single-use QR invite ${inv.shortCode} (expires in 24h).`, 'success');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">
            {copy.sections.friends.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {copy.sections.friends.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOpenQrScannerModal(true)}
          className="min-h-[42px] px-4 rounded-full bg-coral text-white text-xs font-semibold flex items-center gap-2 hover:bg-coral-hover transition-colors whitespace-nowrap self-start cursor-pointer"
        >
          <ScanLine className="h-4 w-4" />
          <span>{copy.friends.scanQrBtn}</span>
        </button>
      </div>

      {/* Horizontal 24h Stories Strip */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            {copy.friends.storiesHeading}
          </h2>
          <button
            type="button"
            onClick={openCreateStory}
            className="text-xs font-semibold text-coral hover:underline cursor-pointer"
          >
            {copy.friends.shareStoryBtn}
          </button>
        </div>
        <div className="flex items-center gap-4 overflow-x-auto scrollbar-none pb-2">
          {/* Self Avatar -> Create a 24h Story */}
          <button
            type="button"
            onClick={openCreateStory}
            aria-label="Create a 24h story"
            className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 cursor-pointer group"
          >
            <div className="relative">
              <div
                className="h-16 w-16 rounded-full text-white text-xl font-bold flex items-center justify-center ring-2 ring-coral ring-offset-2 ring-offset-canvas dark:ring-offset-canvas-dark group-hover:scale-105 transition-transform"
                style={{backgroundColor: activeChild.avatarColor}}
              >
                {activeChild.avatarInitial}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-full bg-coral text-white flex items-center justify-center ring-2 ring-white dark:ring-surface-dark">
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[68px]">
              Your story
            </span>
          </button>

          {approvedFriends.map((fr, idx) => {
            const name =
              fr.requesterChildName === activeChild.displayName
                ? fr.recipientChildName
                : fr.requesterChildName;
            const first = name.split(' ')[0];
            const friendStories = visibleReceivedStories.filter(
              (s) =>
                s.creatorChildNickname.toLowerCase() === name.toLowerCase() ||
                s.targetFriendRequestIds.includes(fr.requestId),
            );
            const hasStory = friendStories.length > 0;
            const latestStory = friendStories[0];
            return (
              <button
                key={fr.requestId}
                type="button"
                disabled={!hasStory}
                onClick={() => {
                  if (latestStory) openStoryById(latestStory.storyId, false);
                }}
                aria-label={hasStory ? `View ${first}'s story` : first}
                className={`flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 ${
                  hasStory ? 'cursor-pointer group' : 'cursor-default'
                }`}
              >
                <div className="relative">
                  <div
                    className={`h-16 w-16 rounded-full text-white text-xl font-bold flex items-center justify-center ring-offset-2 ring-offset-canvas dark:ring-offset-canvas-dark transition-transform ${
                      hasStory
                        ? 'ring-[3px] ring-coral group-hover:scale-105'
                        : 'ring-2 ring-teal-500/60'
                    }`}
                    style={{backgroundColor: AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length]}}
                  >
                    {first[0]?.toUpperCase() || '?'}
                  </div>
                  {hasStory && friendStories.length > 1 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-coral text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-surface-dark tabular-nums">
                      {friendStories.length}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[68px]">
                  {first}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setOpenQrScannerModal(true)}
            className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 cursor-pointer group"
          >
            <div className="h-16 w-16 rounded-full border-2 border-dashed border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 flex items-center justify-center group-hover:border-coral group-hover:text-coral transition-colors">
              <UserPlus className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Add QR
            </span>
          </button>
        </div>
      </section>

      {/* Friendly Digital Consent Reminder */}
      <div className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/80 dark:bg-teal-950/30 px-4 py-3 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <p className="text-xs font-medium text-teal-900 dark:text-teal-200 leading-relaxed">
            {CHILD_CONSENT_REMINDER}
          </p>
        </div>
        <ReadAloudButton text={CHILD_CONSENT_REMINDER} label="Listen" compact />
      </div>

      {/* Pending Friend Invitations (Dual-consent: independent child choice) */}
      {pendingFriends.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {copy.friends.invitationsHeading} ({pendingFriends.length})
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
            {pendingFriends.map((fr) => {
              const {outgoing, name, adultUid} = getOtherFriendInfo(fr);
              const statusInfo = getFriendshipDisplayStatus(fr);
              const childConsent = getNormalizedChildConsent(fr);
              const confirmBlock = confirmBlockId === fr.requestId;
              return (
                <div
                  key={fr.requestId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {name}
                      </h3>
                      <span className="inline-flex items-center rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        {statusInfo.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {outgoing
                        ? copy.friends.outgoingHint
                        : childConsent === 'accepted'
                          ? copy.friends.acceptedWaitingHint
                          : copy.friends.incomingHint}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <ReadAloudButton
                      text={`${name}. ${statusInfo.label}. ${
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
                              targetAdultUid: adultUid,
                              targetLabel: name,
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
                          className="min-h-[36px] px-2.5 rounded-full text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmBlockId(fr.requestId)}
                        className="min-h-[38px] px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label={`Block ${name}`}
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

      {/* Active Friends Management (End Friendship / Block anytime) */}
      {approvedFriends.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {copy.friends.activeFriendsHeading} ({approvedFriends.length})
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
            {approvedFriends.map((fr, idx) => {
              const {name, adultUid} = getOtherFriendInfo(fr);
              const isConfirmingEnd = confirmEndId === fr.requestId;
              const isConfirmingBlock = confirmBlockId === fr.requestId;
              return (
                <div
                  key={fr.requestId}
                  className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-10 w-10 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0"
                      style={{backgroundColor: AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length]}}
                    >
                      {name[0]?.toUpperCase() || '?'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {name}
                      </p>
                      <p className="text-[11px] text-teal-700 dark:text-teal-400">
                        {getFriendshipDisplayStatus(fr).label}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isConfirmingEnd ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            endFriendship(fr.requestId, 'child');
                            setConfirmEndId(null);
                          }}
                          className="min-h-[34px] px-3 rounded-full bg-coral text-white text-xs font-semibold cursor-pointer"
                        >
                          Yes, end friendship
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmEndId(null)}
                          className="min-h-[34px] px-2.5 rounded-full text-xs text-slate-500 cursor-pointer"
                        >
                          Keep
                        </button>
                      </div>
                    ) : isConfirmingBlock ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            blockFriendAccount({
                              targetAdultUid: adultUid,
                              targetLabel: name,
                              requestId: fr.requestId,
                            });
                            setConfirmBlockId(null);
                          }}
                          className="min-h-[34px] px-3 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                        >
                          Confirm block
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBlockId(null)}
                          className="min-h-[34px] px-2.5 rounded-full text-xs text-slate-500 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmBlockId(null);
                            setConfirmEndId(fr.requestId);
                          }}
                          className="min-h-[34px] px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          <span>{copy.friends.endFriendshipBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmEndId(null);
                            setConfirmBlockId(fr.requestId);
                          }}
                          className="min-h-[34px] px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>{copy.friends.blockBtn}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Own Submission Status Link (never exposes other children's pending items) */}
      {myNeedsAttentionCount > 0 && (
        <button
          type="button"
          onClick={() => setSection('my-space')}
          className="w-full rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-amber-100/70 dark:hover:bg-amber-950/50 transition-colors"
        >
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              You have {myNeedsAttentionCount} {myNeedsAttentionCount === 1 ? 'submission' : 'submissions'} waiting for grown-up approval or feedback
            </span>
          </span>
          <span className="text-xs font-semibold text-amber-900 dark:text-amber-200 shrink-0">
            View →
          </span>
        </button>
      )}

      {/* Circle Creations Feed */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {copy.friends.circleHeading}
          </h2>
          <span className="text-xs text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Closed circle</span>
          </span>
        </div>
        {circlePosts.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
            {copy.friends.emptyCircle}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {circlePosts.map((post) => {
              const postCommentsCount = comments.filter((c) => c.postId === post.postId).length;
              return (
                <article
                  key={post.postId}
                  className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden flex flex-col"
                >
                  <MediaArtwork
                    imageUrl={post.previewBlobUrl || post.previewImageUrl}
                    alt={post.title}
                    accentTheme={post.accentTheme}
                    mediaType={post.mediaType}
                    aspectClass="aspect-[4/3]"
                  />
                  <div className="p-4 flex-1 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="h-9 w-9 rounded-full text-white text-sm font-semibold flex items-center justify-center shrink-0"
                          style={{backgroundColor: post.authorAvatarColor}}
                        >
                          {post.authorName[0]}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {post.authorName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatRelativeTime(post.createdAtMs)} ·{' '}
                            {formatRemainingTime(post.expiresAtMs, post.isKeepsake)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {post.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {post.caption}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleLikePost(post.postId)}
                        className={`min-h-[38px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          post.likedByMe
                            ? 'text-coral bg-coral/10'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Heart className="h-4 w-4" fill={post.likedByMe ? 'currentColor' : 'none'} />
                        <span className="tabular-nums">{post.likesCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommentPost(post)}
                        className="min-h-[38px] px-3 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span className="tabular-nums">{postCommentsCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSharePost(post)}
                        className="min-h-[38px] px-3 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="h-4 w-4" />
                        <span>Share</span>
                      </button>
                      <div className="ml-auto">
                        <ReadAloudButton
                          text={`${post.title}. ${post.caption || ''}`}
                          label="Listen"
                          compact
                          showHighlightPreview
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* QR Invitation Generator */}
      <section className="space-y-4">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <QrCode className="h-5 w-5 text-ink dark:text-white" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {copy.friends.qrCardTitle}
              </h2>
            </div>
            <ReadAloudButton
              text={`${copy.friends.qrCardTitle}. ${copy.friends.qrCardBody}`}
              label="Listen"
              compact
            />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {copy.friends.qrCardBody}
          </p>

          <form
            onSubmit={handleGenerate}
            className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <select
              value={inviteType}
              onChange={(e) => setInviteType(e.target.value as InviteType)}
              className="sm:col-span-4 min-h-[44px] rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="child_to_child">Child-to-Child Friend</option>
              <option value="adult_to_child">Adult-to-Child Family Link</option>
              <option value="adult_to_adult">Adult-to-Adult Household</option>
            </select>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              placeholder={`Label (default: ${activeChild.displayName})`}
              className="sm:col-span-5 min-h-[44px] rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={creating}
              className="sm:col-span-3 min-h-[44px] rounded-full bg-ink text-white dark:bg-coral text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>{creating ? 'Creating…' : 'Create QR'}</span>
            </button>
          </form>
        </div>

        {invitations.length > 0 && (
          <div className="space-y-4">
            {invitations.slice(0, 3).map((inv) => (
              <QrCodeCard key={inv.inviteId} invitation={inv} />
            ))}
          </div>
        )}
      </section>

      <CommentsBottomSheet
        open={Boolean(commentPost)}
        onClose={() => setCommentPost(null)}
        post={commentPost}
      />

      <ShareToFriendsSheet
        open={Boolean(sharePost)}
        onClose={() => setSharePost(null)}
        title={sharePost?.title || ''}
        itemType="post"
      />
    </div>
  );
};

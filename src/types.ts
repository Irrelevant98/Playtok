export type PlaygroundSection =
  | 'for-you'
  | 'watch'
  | 'music'
  | 'play'
  | 'create'
  | 'explore'
  | 'my-space'
  | 'friends'
  | 'inbox'
  | 'adult-section';

export type AppMode = 'playground' | 'companion';

export type MediaType = 'video' | 'audio' | 'drawing' | 'story';

export type CopyKind = 'original' | 'temporary_shared' | 'keepsake';

export type ApprovalStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'pending'
  | 'hidden';

export type SiteCategory =
  | 'Science & Nature'
  | 'Coding & Logic'
  | 'Art & Creativity'
  | 'Games & Puzzles'
  | 'Reading & Stories'
  | 'Space & Discovery';

export type InviteType = 'adult_to_child' | 'child_to_child' | 'adult_to_adult';

export type FriendRequestStatus =
  | 'pending'
  | 'approved'
  | 'declined'
  | 'revoked'
  | 'withdrawn'
  | 'blocked';

export type AdultAuthorizationStatus = 'pending' | 'approved' | 'rejected';

export type ChildConsentStatus = 'pending' | 'accepted' | 'declined';

export type FriendshipEndedBy = '' | 'child_requester' | 'child_recipient' | 'adult';

export type AgeGroup = '6-8' | '9-11' | '12+';

export interface ChildProfile {
  childId: string;
  familyId: string;
  ownerAdultUid: string;
  displayName: string;
  avatarColor: string;
  avatarInitial: string;
  ageGroup: AgeGroup;
  sharingEnabled: boolean;
  commentsEnabled: boolean;
  externalLinksEnabled: boolean;
  defaultExpirationDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocalCreation {
  id: string;
  title: string;
  caption: string;
  mediaType: MediaType;
  copyKind: CopyKind;
  blob?: Blob;
  mimeType?: string;
  durationSec?: number;
  accentTheme: string;
  authorChildId: string;
  authorName: string;
  authorAvatarColor: string;
  isKeepsake: boolean;
  linkedOriginalId?: string;
  createdAtMs: number;
  expiresAtMs?: number;
  approvalStatus: ApprovalStatus;
  syncedPostId?: string;
  textContent?: string;
  bgColor?: string;
  textColor?: string;
  reviewerNote?: string;
  reviewReasonCategory?: ReviewReasonCategory;
  reviewedByAdultUid?: string;
  reviewedByAdultName?: string;
  reviewedAtMs?: number;
}

export interface SharedPost {
  postId: string;
  familyId: string;
  ownerAdultUid: string;
  authorChildId: string;
  authorName: string;
  authorAvatarColor: string;
  title: string;
  caption: string;
  mediaType: MediaType;
  copyKind: 'temporary_shared' | 'keepsake';
  approvalStatus: ApprovalStatus;
  expiresAtMs: number;
  isKeepsake: boolean;
  accentTheme: string;
  likesCount: number;
  commentsCount: number;
  allowedAdultUids: string[];
  createdAtMs: number;
  linkedOriginalId?: string;
  isCloudSynced?: boolean;
  likedByMe?: boolean;
  previewImageUrl?: string;
  previewBlobUrl?: string;
  reviewerNote?: string;
  reviewReasonCategory?: ReviewReasonCategory;
  reviewedByAdultUid?: string;
  reviewedByAdultName?: string;
  reviewedAtMs?: number;
  version?: number;
}

export interface PostComment {
  commentId: string;
  postId: string;
  authorAdultUid: string;
  authorName: string;
  authorKind: 'child' | 'adult';
  text: string;
  replyToId: string;
  createdAtMs: number;
}

export interface ApprovedSite {
  siteId: string;
  familyId: string;
  ownerAdultUid: string;
  title: string;
  url: string;
  domain: string;
  category: SiteCategory;
  description: string;
  embeddable: boolean;
  safeForAges: string;
  createdAtMs: number;
  isDefault?: boolean;
}

export interface QrInvitation {
  inviteId: string;
  inviteType: InviteType;
  shortCode: string;
  createdByAdultUid: string;
  familyId: string;
  label: string;
  used: boolean;
  usedByAdultUid: string;
  expiresAtMs: number;
  createdAtMs: number;
  isCloudSynced?: boolean;
}

export interface FriendRequest {
  requestId: string;
  inviteId: string;
  requesterAdultUid: string;
  requesterChildName: string;
  recipientAdultUid: string;
  recipientChildName: string;
  /** Approval 1: Independent adult authorization flags */
  requesterAdultApproved: boolean;
  recipientAdultApproved: boolean;
  adultAuthorizationStatus?: AdultAuthorizationStatus;
  /** Approval 2: Independent receiving-child consent (never auto-accepted by adults or QR scan) */
  recipientChildConsent?: ChildConsentStatus;
  childDeclined: boolean;
  requesterChildWithdrawn?: boolean;
  endedBy?: FriendshipEndedBy;
  blocked?: boolean;
  status: FriendRequestStatus;
  createdAtMs: number;
  isCloudSynced?: boolean;
}

export interface BlockedAccount {
  blockId: string;
  familyId: string;
  ownerAdultUid: string;
  blockedAdultUid: string;
  blockedLabel: string;
  createdAtMs: number;
  isCloudSynced?: boolean;
}

export const CHILD_CONSENT_REMINDER =
  "You don't have to be friends with someone just because they asked. It's okay to say no.";

export function getNormalizedAdultAuthStatus(req: FriendRequest): AdultAuthorizationStatus {
  if (
    req.adultAuthorizationStatus === 'pending' ||
    req.adultAuthorizationStatus === 'approved' ||
    req.adultAuthorizationStatus === 'rejected'
  ) {
    return req.adultAuthorizationStatus;
  }
  if (req.status === 'approved') return 'approved';
  if (req.requesterAdultApproved && req.recipientAdultApproved) return 'approved';
  if (req.status === 'declined' && !req.childDeclined) return 'rejected';
  if (req.status === 'revoked') return 'rejected';
  return 'pending';
}

export function getNormalizedChildConsent(req: FriendRequest): ChildConsentStatus {
  if (
    req.recipientChildConsent === 'pending' ||
    req.recipientChildConsent === 'accepted' ||
    req.recipientChildConsent === 'declined'
  ) {
    return req.recipientChildConsent;
  }
  if (req.childDeclined || req.status === 'declined') return 'declined';
  if (req.status === 'approved') return 'accepted';
  return 'pending';
}

export function isFriendshipActive(req: FriendRequest): boolean {
  const adultsApproved =
    req.requesterAdultApproved &&
    req.recipientAdultApproved &&
    getNormalizedAdultAuthStatus(req) === 'approved';
  const childAccepted =
    getNormalizedChildConsent(req) === 'accepted' && !req.childDeclined;
  return (
    req.status === 'approved' &&
    adultsApproved &&
    childAccepted &&
    !req.blocked &&
    !req.requesterChildWithdrawn
  );
}

export function getFriendshipDisplayStatus(req: FriendRequest): {
  label: string;
  tone: 'amber' | 'cobalt' | 'teal' | 'neutral' | 'coral';
} {
  if (req.blocked || req.status === 'blocked') {
    return {label: 'Account blocked', tone: 'coral'};
  }
  if (req.requesterChildWithdrawn || req.status === 'withdrawn') {
    return {label: 'Request withdrawn', tone: 'neutral'};
  }
  if (req.status === 'revoked') {
    return {label: 'Friendship ended', tone: 'neutral'};
  }
  const childConsent = getNormalizedChildConsent(req);
  const adultAuth = getNormalizedAdultAuthStatus(req);
  if (childConsent === 'declined' || req.childDeclined || req.status === 'declined' || adultAuth === 'rejected') {
    return {label: 'Invitation declined', tone: 'neutral'};
  }
  if (isFriendshipActive(req)) {
    return {label: 'Friendship approved', tone: 'teal'};
  }
  if (req.requesterAdultApproved && req.recipientAdultApproved && childConsent === 'pending') {
    return {label: 'Awaiting child acceptance', tone: 'cobalt'};
  }
  return {label: 'Awaiting adult approval', tone: 'amber'};
}

export type MediaPlatform =
  | 'youtube'
  | 'tiktok'
  | 'vimeo'
  | 'dailymotion'
  | 'local_upload'
  | 'external_link';

export type MediaSourceType = 'external_url' | 'direct_upload';

export type CuratedMediaApprovalStatus = 'pending_approval' | 'approved' | 'rejected';

export type CuratedMediaCategory =
  | 'Learning'
  | 'Science'
  | 'Music'
  | 'Stories'
  | 'Art & Crafts'
  | 'Funny & Light'
  | 'Movement'
  | 'Tech & Coding';

export interface CuratedMediaItem {
  mediaId: string;
  familyId: string;
  ownerAdultUid: string;
  sourceType: MediaSourceType;
  sourceUrl: string;
  platform: MediaPlatform;
  platformVideoId: string;
  embedUrl: string;
  title: string;
  description: string;
  authorName: string;
  thumbnailUrl: string;
  category: CuratedMediaCategory;
  aspectRatio: '16:9' | '9:16';
  approvalStatus: CuratedMediaApprovalStatus;
  mimeType?: string;
  fileName?: string;
  fileSizeBytes?: number;
  durationSec?: number;
  reviewerNote?: string;
  reviewedAtMs?: number;
  pinned: boolean;
  enabled: boolean;
  favorite: boolean;
  embeddable: boolean;
  embedNote: string;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export interface StoredMediaBlob {
  mediaId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  fileSizeBytes: number;
  posterDataUrl?: string;
  durationSec?: number;
  aspectRatio: '16:9' | '9:16';
  updatedAtMs: number;
}

export function isCuratedMediaPlayableForChild(item: CuratedMediaItem): boolean {
  if (item.approvalStatus !== 'approved' || !item.enabled) return false;
  if (item.sourceType === 'direct_upload') {
    return true;
  }
  return item.embeddable && Boolean(item.embedUrl);
}

export type CommentModerationStatus = 'published' | 'held' | 'blocked';

export interface MediaComment {
  commentId: string;
  mediaId: string;
  mediaTitle: string;
  familyId: string;
  ownerAdultUid: string;
  allowedAdultUids: string[];
  authorChildId: string;
  authorNickname: string;
  authorAvatarColor: string;
  authorKind: 'child' | 'adult';
  text: string;
  replyToId: string;
  status: CommentModerationStatus;
  moderationReason: string;
  moderationFlags: string[];
  edited: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export interface AdultNotification {
  notificationId: string;
  ownerAdultUid: string;
  familyId: string;
  type:
    | 'comment_published'
    | 'comment_edited'
    | 'comment_held'
    | 'comment_blocked'
    | 'friend_request'
    | 'video_share_request'
    | 'story_creator_approval'
    | 'story_share_request'
    | 'content_pending_approval';
  childId: string;
  childNickname: string;
  mediaId: string;
  mediaTitle: string;
  commentId: string;
  commentText: string;
  moderationReason: string;
  read: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export type SharedVideoShareStatus = 'pending' | 'approved' | 'declined' | 'revoked';

export interface SharedVideoShare {
  shareId: string;
  friendRequestId: string;
  senderAdultUid: string;
  senderFamilyId: string;
  senderChildId: string;
  senderChildNickname: string;
  senderAvatarColor: string;
  recipientAdultUid: string;
  recipientFamilyId: string;
  recipientChildName: string;
  videoKey: string;
  sourceMediaId: string;
  sourceUrl: string;
  platform: MediaPlatform;
  platformVideoId: string;
  embedUrl: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
  category: CuratedMediaCategory;
  aspectRatio: '16:9' | '9:16';
  status: SharedVideoShareStatus;
  approvedMediaId: string;
  alreadyApprovedInHousehold: boolean;
  reviewReasonCategory?: ReviewReasonCategory;
  reviewerNote?: string;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export type ChildNotificationType =
  | 'video_shared'
  | 'story_shared'
  | 'video_liked'
  | 'video_commented';

export interface ChildNotification {
  notificationId: string;
  ownerAdultUid: string;
  familyId: string;
  recipientChildId: string;
  type: ChildNotificationType;
  actorNickname: string;
  actorAvatarColor: string;
  title: string;
  message: string;
  mediaId: string;
  postId: string;
  shareId: string;
  storyId: string;
  dedupeKey: string;
  read: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export type StoryFormat = 'text' | 'drawing' | 'video' | 'audio';

export type StoryApprovalStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'revoked'
  | 'pending'
  | 'declined';

export interface FriendStory {
  storyId: string;
  familyId: string;
  creatorAdultUid: string;
  creatorChildId: string;
  creatorChildNickname: string;
  creatorAvatarColor: string;
  format: StoryFormat;
  title: string;
  textContent: string;
  bgColor: string;
  textColor: string;
  /** Compact data URL (<= 450 KB) for Firestore cross-device sync of sketches & short clips */
  mediaDataUrl: string;
  /** Reference to a LocalCreation in IndexedDB when storing a larger local blob */
  localMediaCreationId: string;
  mediaMimeType: string;
  durationSec: number;
  /** Approved friendRequestIds chosen by the creator child */
  targetFriendRequestIds: string[];
  /** Recipient adult UIDs corresponding to targetFriendRequestIds */
  targetRecipientAdultUids: string[];
  /** Populated ONLY once Stage 1 (creator household) approves the story */
  stage1ApprovedRecipientUids: string[];
  creatorApprovalStatus: StoryApprovalStatus;
  keepPrivateCopy: boolean;
  version: number;
  expiresAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
  reviewerNote?: string;
  reviewReasonCategory?: ReviewReasonCategory;
  reviewedByAdultUid?: string;
  reviewedByAdultName?: string;
  reviewedAtMs?: number;
}

export type ApprovalContentType = 'post' | 'story' | 'video_share' | 'story_delivery';

export type ReviewReasonCategory =
  | ''
  | 'privacy'
  | 'personal_info'
  | 'safety'
  | 'inappropriate_content'
  | 'other';

export interface ReviewReasonCategoryMeta {
  id: Exclude<ReviewReasonCategory, ''>;
  label: string;
  adultDescription: string;
  adultSuggestedNotes: string[];
  childFriendlyLabel: Record<CoreReadingLevel, string>;
  childGuidance: Record<CoreReadingLevel, string>;
  badgeClass: string;
}

export const REVIEW_REASON_CATEGORIES: ReviewReasonCategoryMeta[] = [
  {
    id: 'privacy',
    label: 'Privacy',
    adultDescription: 'Protects home, family, or other people’s private spaces and moments.',
    adultSuggestedNotes: [
      'Let’s crop or retake this without showing the background at home.',
      'Please check that everyone in the clip is okay with sharing it first.',
    ],
    childFriendlyLabel: {
      early: 'Keeping Space Private',
      developing: 'Privacy Check',
      confident: 'Privacy',
    },
    childGuidance: {
      early: 'Try making a version that does not show private rooms or other people.',
      developing: 'Try updating it so private places or other people stay off screen.',
      confident: 'You can keep sharing fun while keeping private rooms, backgrounds, or other people out of view.',
    },
    badgeClass: 'bg-sky-50 text-cobalt border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/70',
  },
  {
    id: 'personal_info',
    label: 'Personal Information',
    adultDescription: 'Protects full names, school details, addresses, or contact info.',
    adultSuggestedNotes: [
      'Please take out full names, school names, or street details so it stays safe to share.',
      'Great idea! Remove the phone number or address part and send it back.',
    ],
    childFriendlyLabel: {
      early: 'Keep Details Safe',
      developing: 'Personal Details Check',
      confident: 'Personal Information',
    },
    childGuidance: {
      early: 'Take out real names, your school, or where you live, then try again.',
      developing: 'Remove things like full names, your school, street signs, or phone numbers before sharing.',
      confident: 'Removing personal details like full names, school names, addresses, or contact info helps protect your account.',
    },
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/70',
  },
  {
    id: 'safety',
    label: 'Safety',
    adultDescription: 'Helps keep activities, stunts, or online sharing safe.',
    adultSuggestedNotes: [
      'This activity looks a little risky to share—let’s pick a safer clip or moment.',
      'Let’s adjust this together so it shows a safe way to play and create.',
    ],
    childFriendlyLabel: {
      early: 'Staying Safe',
      developing: 'Safety Check',
      confident: 'Safety',
    },
    childGuidance: {
      early: 'Let’s pick a safe moment or activity to share with friends.',
      developing: 'Pick a safer activity or angle so everyone can enjoy it safely.',
      confident: 'A grown-up wants to make sure what we share shows safe choices and feels good for everyone.',
    },
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70',
  },
  {
    id: 'inappropriate_content',
    label: 'Inappropriate Content',
    adultDescription: 'Not quite right for friendly family & friend sharing.',
    adultSuggestedNotes: [
      'Let’s keep words and jokes kind and friendly before sharing with friends.',
      'This one isn’t the best fit for the friend feed, so we’ll keep it private.',
    ],
    childFriendlyLabel: {
      early: 'Kind & Friendly Fit',
      developing: 'Friendly Content Check',
      confident: 'Friendly Sharing Fit',
    },
    childGuidance: {
      early: 'Try using kind, friendly words or a calm picture that fits PlayTok.',
      developing: 'Try swapping in kind words or a topic that feels welcoming for all friends.',
      confident: 'Adjust the words or topic so it feels respectful, kind, and welcoming for friends.',
    },
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70',
  },
  {
    id: 'other',
    label: 'Other',
    adultDescription: 'Custom family guidance or another helpful reminder.',
    adultSuggestedNotes: [
      'Almost ready! Add a quick title or finish your thought and send it back.',
      'We’ll keep this one just for you in My Space for now.',
    ],
    childFriendlyLabel: {
      early: 'Grown-Up Tip',
      developing: 'Helpful Note',
      confident: 'Grown-Up Note',
    },
    childGuidance: {
      early: 'Read or listen to the note from your grown-up to see what to try next.',
      developing: 'Check your grown-up’s note for ideas on what to update or keep private.',
      confident: 'Read your grown-up’s feedback to see what they shared and what you can try next.',
    },
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700',
  },
];

export function normalizeReviewReasonCategory(
  val: string | undefined | null,
): ReviewReasonCategory {
  switch (val) {
    case 'privacy':
    case 'personal_info':
    case 'safety':
    case 'inappropriate_content':
    case 'other':
      return val;
    default:
      return '';
  }
}

export function getFriendlyReviewReasonMeta(
  category: string | undefined | null,
): ReviewReasonCategoryMeta | null {
  const normalized = normalizeReviewReasonCategory(category);
  if (!normalized) return null;
  return REVIEW_REASON_CATEGORIES.find((item) => item.id === normalized) || null;
}

export type ApprovalHistoryAction =
  | 'submitted'
  | 'resubmitted'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'revoked'
  | 'withdrawn';

export interface ApprovalHistoryEntry {
  entryId: string;
  familyId: string;
  ownerAdultUid: string;
  contentType: ApprovalContentType;
  contentId: string;
  contentTitle: string;
  contentFormat: MediaType | 'text';
  childId: string;
  childName: string;
  action: ApprovalHistoryAction;
  reviewerAdultUid: string;
  reviewerName: string;
  note: string;
  reasonCategory?: ReviewReasonCategory;
  version: number;
  createdAtMs: number;
  isCloudSynced?: boolean;
}

export type NormalizedApprovalState =
  | 'pending_approval'
  | 'approved'
  | 'changes_requested'
  | 'rejected'
  | 'revoked';

/** Fail-closed normalizer: unknown or missing status ALWAYS maps to pending_approval. */
export function normalizeApprovalStatus(status: string | undefined | null): NormalizedApprovalState {
  switch (status) {
    case 'approved':
      return 'approved';
    case 'changes_requested':
      return 'changes_requested';
    case 'rejected':
    case 'declined':
    case 'hidden':
      return 'rejected';
    case 'revoked':
      return 'revoked';
    case 'pending_approval':
    case 'pending':
    default:
      return 'pending_approval';
  }
}

export function isContentPublishedApproved(status: string | undefined | null): boolean {
  return status === 'approved';
}

export function getFriendlyApprovalMeta(status: string | undefined | null): {
  state: NormalizedApprovalState;
  label: string;
  shortLabel: string;
  toneClass: string;
  borderClass: string;
  bgClass: string;
} {
  const state = normalizeApprovalStatus(status);
  switch (state) {
    case 'approved':
      return {
        state,
        label: 'Approved and ready to share',
        shortLabel: 'Approved',
        toneClass: 'text-teal-700 dark:text-teal-300',
        borderClass: 'border-teal-200 dark:border-teal-800/70',
        bgClass: 'bg-teal-50 dark:bg-teal-950/40',
      };
    case 'changes_requested':
      return {
        state,
        label: 'Changes requested',
        shortLabel: 'Changes requested',
        toneClass: 'text-cobalt dark:text-sky-300',
        borderClass: 'border-blue-200 dark:border-blue-800/70',
        bgClass: 'bg-blue-50 dark:bg-blue-950/40',
      };
    case 'rejected':
    case 'revoked':
      return {
        state,
        label: 'Not approved',
        shortLabel: 'Not approved',
        toneClass: 'text-rose-700 dark:text-rose-300',
        borderClass: 'border-rose-200 dark:border-rose-800/70',
        bgClass: 'bg-rose-50 dark:bg-rose-950/40',
      };
    case 'pending_approval':
    default:
      return {
        state: 'pending_approval',
        label: 'Waiting for grown-up approval',
        shortLabel: 'Waiting for approval',
        toneClass: 'text-amber-800 dark:text-amber-300',
        borderClass: 'border-amber-200 dark:border-amber-800/70',
        bgClass: 'bg-amber-50 dark:bg-amber-950/40',
      };
  }
}

export function getSupportiveFeedbackCopy(params: {
  status: string | undefined | null;
  reasonCategory?: ReviewReasonCategory | string | null;
  note?: string;
  readingLevel?: CoreReadingLevel;
}): {
  state: NormalizedApprovalState;
  headline: string;
  encouragement: string;
  categoryLabel: string;
  guidanceTip: string;
  spokenSummary: string;
} {
  const state = normalizeApprovalStatus(params.status);
  const level: CoreReadingLevel = params.readingLevel || 'confident';
  const catMeta = getFriendlyReviewReasonMeta(params.reasonCategory);
  const categoryLabel = catMeta ? catMeta.childFriendlyLabel[level] : '';
  const cleanNote = (params.note || '').trim();

  if (state === 'changes_requested') {
    const headline =
      level === 'early'
        ? 'Let’s make a small change!'
        : level === 'developing'
          ? 'Almost ready — small update asked'
          : 'Changes requested before sharing';
    const encouragement =
      level === 'early'
        ? 'You did a great job creating! Change one small part, then ask a grown-up again.'
        : level === 'developing'
          ? 'Your idea is off to a great start. A quick edit will help get it ready to share with friends.'
          : 'Nothing is wrong — your grown-up just asked for an update before sharing this with friends.';
    const guidanceTip = catMeta
      ? catMeta.childGuidance[level]
      : level === 'early'
        ? 'Tap Revise to fix it and send it again.'
        : 'Update your creation and send it back for another quick look.';
    const spokenParts = [
      headline,
      encouragement,
      categoryLabel ? `Topic: ${categoryLabel}.` : '',
      cleanNote ? `Message from your grown-up: ${cleanNote}` : '',
      guidanceTip,
    ].filter(Boolean);
    return {
      state,
      headline,
      encouragement,
      categoryLabel,
      guidanceTip,
      spokenSummary: spokenParts.join(' '),
    };
  }

  if (state === 'rejected' || state === 'revoked') {
    const headline =
      level === 'early'
        ? 'Kept private just for you'
        : level === 'developing'
          ? 'Kept private — not shared with friends'
          : 'Kept private for now';
    const encouragement =
      level === 'early'
        ? 'You are not in trouble! Sometimes creations stay private to keep everyone safe.'
        : level === 'developing'
          ? 'You did nothing wrong. A grown-up decided to keep this one private instead of posting it.'
          : 'This creation won’t be shared with friends right now, and that’s completely okay. Your work stays safe in My Space.';
    const guidanceTip = catMeta
      ? catMeta.childGuidance[level]
      : level === 'early'
        ? 'You can keep creating new things anytime!'
        : 'You can keep it private here or create something new to share.';
    const spokenParts = [
      headline,
      encouragement,
      categoryLabel ? `Reason: ${categoryLabel}.` : '',
      cleanNote ? `Note from your grown-up: ${cleanNote}` : '',
      guidanceTip,
    ].filter(Boolean);
    return {
      state,
      headline,
      encouragement,
      categoryLabel,
      guidanceTip,
      spokenSummary: spokenParts.join(' '),
    };
  }

  if (state === 'approved') {
    const headline =
      level === 'early' ? 'Ready! Friends can see it!' : 'Approved and ready to share';
    const encouragement =
      level === 'early'
        ? 'Your grown-up said yes!'
        : 'Your grown-up approved this for your friend circle.';
    return {
      state,
      headline,
      encouragement,
      categoryLabel,
      guidanceTip: '',
      spokenSummary: cleanNote ? `${headline}. ${encouragement} ${cleanNote}` : `${headline}. ${encouragement}`,
    };
  }

  const headline =
    level === 'early' ? 'Waiting for a grown-up' : 'Waiting for grown-up approval';
  const encouragement =
    level === 'early'
      ? 'Your creation is safe. A grown-up will look soon!'
      : 'Only you and your household grown-ups can see this while it waits for approval.';
  return {
    state,
    headline,
    encouragement,
    categoryLabel,
    guidanceTip: '',
    spokenSummary: `${headline}. ${encouragement}`,
  };
}

export interface StoryDelivery {
  deliveryId: string;
  storyId: string;
  storyVersion: number;
  friendRequestId: string;
  senderAdultUid: string;
  senderFamilyId: string;
  senderChildId: string;
  senderChildNickname: string;
  senderAvatarColor: string;
  recipientAdultUid: string;
  recipientFamilyId: string;
  recipientChildName: string;
  storyTitle: string;
  storyFormat: StoryFormat;
  status: StoryApprovalStatus;
  creatorRevoked: boolean;
  expiresAtMs: number;
  reviewReasonCategory?: ReviewReasonCategory;
  reviewerNote?: string;
  createdAtMs: number;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export interface ModerationPolicy {
  ownerAdultUid: string;
  customRestrictedWords: string[];
  blockInsults: boolean;
  blockThreats: boolean;
  blockPersonalInfo: boolean;
  useCustomDictionary: boolean;
  autoAction: 'hold' | 'block';
  maxCommentLength: number;
  updatedAtMs: number;
}

export interface ModerationResult {
  status: CommentModerationStatus;
  flags: string[];
  reason: string;
  childMessage: string;
  matchedTerms: string[];
}

export interface NotificationPreferences {
  inAppEnabled: boolean;
  browserPushEnabled: boolean;
  notifyOnNormalComments: boolean;
  notifyOnEdits: boolean;
  notifyOnModerationAlerts: boolean;
}

export interface AuditEvent {
  eventId: string;
  familyId: string;
  ownerAdultUid: string;
  category: 'sharing' | 'friendship' | 'website' | 'moderation' | 'policy' | 'media';
  summary: string;
  actorName: string;
  createdAtMs: number;
}

export interface ActivityEntry {
  id: string;
  type: 'like' | 'comment' | 'reply' | 'friend' | 'share' | 'keepsake';
  message: string;
  createdAtMs: number;
}

export interface HouseholdSettings {
  key: 'main';
  activeChildId: string;
  theme: 'light' | 'dark';
  defaultExpirationDays: number;
  requireContentApproval: boolean;
  allowExternalLinks: boolean;
  allowCameraRecording: boolean;
  familyName: string;
  dailyTimeLimitMinutes?: number;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  adultPasswordHash?: string;
  adultPasswordSalt?: string;
  adultPasscodeHash?: string;
  adultPasscodeSalt?: string;
  moderationPolicy?: ModerationPolicy;
  notificationPrefs?: NotificationPreferences;
  updatedAtMs: number;
}

export interface WatchEpisode {
  id: string;
  title: string;
  series: string;
  durationLabel: string;
  durationSec: number;
  ageGroup: string;
  description: string;
  funFacts: string[];
  imageUrl?: string;
  accentTheme: string;
  chapters: {label: string; timeSec: number}[];
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  mood: string;
  bpm: number;
  durationLabel: string;
  scaleFreqs: number[];
  pattern: number[];
  imageUrl?: string;
  accentTheme: string;
}

export const SITE_CATEGORIES: SiteCategory[] = [
  'Science & Nature',
  'Coding & Logic',
  'Art & Creativity',
  'Games & Puzzles',
  'Reading & Stories',
  'Space & Discovery',
];

export const AVATAR_COLORS = [
  '#E85D3F',
  '#0D9488',
  '#2563EB',
  '#D97706',
  '#7C3AED',
  '#DB2777',
];

export const CURATED_MEDIA_CATEGORIES: CuratedMediaCategory[] = [
  'Learning',
  'Science',
  'Music',
  'Stories',
  'Art & Crafts',
  'Funny & Light',
  'Movement',
  'Tech & Coding',
];

export const MEDIA_PLATFORM_LABELS: Record<MediaPlatform, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  vimeo: 'Vimeo',
  dailymotion: 'Dailymotion',
  local_upload: 'Uploaded Video',
  external_link: 'External Link',
};

export const MAX_TEXT_LENGTHS = {
  displayName: 40,
  familyName: 80,
  title: 120,
  caption: 500,
  comment: 300,
  siteTitle: 80,
  siteUrl: 300,
  siteDescription: 240,
  inviteLabel: 60,
  mediaUrl: 500,
  mediaTitle: 140,
  mediaDescription: 500,
  mediaAuthor: 80,
  mediaFileName: 160,
} as const;

export const ALLOWED_HTTPS_URL_REGEX = /^https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/;

export type ReadingLevel = 'early' | 'developing' | 'confident' | 'custom';
export type CoreReadingLevel = 'early' | 'developing' | 'confident';
export type DyslexiaFont = 'standard' | 'lexend' | 'atkinson';
export type FontSizeLevel = 'standard' | 'large' | 'xlarge';
export type SpacingLevel = 'normal' | 'relaxed' | 'spacious';
export type TtsSpeed = 0.75 | 0.9 | 1 | 1.15 | 1.25;

export interface AccessibilityPreferences {
  childId: string;
  familyId: string;
  ownerAdultUid: string;
  readingLevel: ReadingLevel;
  /** Used when readingLevel === 'custom' to pick vocabulary complexity independently */
  customLanguageLevel: CoreReadingLevel;
  /** Text-to-speech controls */
  ttsEnabled: boolean;
  ttsSpeed: TtsSpeed;
  wordHighlight: boolean;
  /** Visual accessibility */
  dyslexiaFont: DyslexiaFont;
  fontSize: FontSizeLevel;
  lineSpacing: SpacingLevel;
  letterSpacing: SpacingLevel;
  highContrast: boolean;
  reducedMotion: boolean;
  clearIconLabels: boolean;
  pictureSupportedNav: boolean;
  /** Voice input */
  voiceDictationEnabled: boolean;
  updatedAtMs: number;
  isCloudSynced?: boolean;
}

export function createDefaultAccessibilityPreferences(
  childId: string,
  familyId = 'local_family',
  ownerAdultUid = 'local_adult',
): AccessibilityPreferences {
  return {
    childId,
    familyId,
    ownerAdultUid,
    readingLevel: 'confident',
    customLanguageLevel: 'developing',
    ttsEnabled: true,
    ttsSpeed: 1,
    wordHighlight: true,
    dyslexiaFont: 'standard',
    fontSize: 'standard',
    lineSpacing: 'normal',
    letterSpacing: 'normal',
    highContrast: false,
    reducedMotion: false,
    clearIconLabels: false,
    pictureSupportedNav: false,
    voiceDictationEnabled: false,
    updatedAtMs: Date.now(),
  };
}

export function resolveEffectiveReadingLevel(
  prefs?: Partial<AccessibilityPreferences> | null,
): CoreReadingLevel {
  if (!prefs) return 'confident';
  if (prefs.readingLevel === 'early' || prefs.readingLevel === 'developing' || prefs.readingLevel === 'confident') {
    return prefs.readingLevel;
  }
  if (
    prefs.customLanguageLevel === 'early' ||
    prefs.customLanguageLevel === 'developing' ||
    prefs.customLanguageLevel === 'confident'
  ) {
    return prefs.customLanguageLevel;
  }
  return 'developing';
}

export function applyReadingLevelPreset(
  current: AccessibilityPreferences,
  level: ReadingLevel,
): AccessibilityPreferences {
  const now = Date.now();
  if (level === 'early') {
    return {
      ...current,
      readingLevel: 'early',
      ttsEnabled: true,
      ttsSpeed: 0.9,
      wordHighlight: true,
      fontSize: 'large',
      lineSpacing: 'relaxed',
      letterSpacing: 'relaxed',
      clearIconLabels: true,
      pictureSupportedNav: true,
      voiceDictationEnabled: current.voiceDictationEnabled,
      updatedAtMs: now,
    };
  }
  if (level === 'developing') {
    return {
      ...current,
      readingLevel: 'developing',
      ttsEnabled: true,
      ttsSpeed: 1,
      wordHighlight: true,
      fontSize: 'standard',
      lineSpacing: 'relaxed',
      letterSpacing: 'normal',
      clearIconLabels: true,
      pictureSupportedNav: false,
      voiceDictationEnabled: current.voiceDictationEnabled,
      updatedAtMs: now,
    };
  }
  if (level === 'confident') {
    return {
      ...current,
      readingLevel: 'confident',
      ttsEnabled: true,
      ttsSpeed: 1,
      wordHighlight: true,
      fontSize: 'standard',
      lineSpacing: 'normal',
      letterSpacing: 'normal',
      clearIconLabels: false,
      pictureSupportedNav: false,
      voiceDictationEnabled: current.voiceDictationEnabled,
      updatedAtMs: now,
    };
  }
  return {
    ...current,
    readingLevel: 'custom',
    updatedAtMs: now,
  };
}


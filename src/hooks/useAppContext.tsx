import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  auth,
  deleteAdultAuthAccount,
  makeSafeId,
  refreshAdultAuthUser,
  resendAdultEmailVerification,
  signInAdultWithEmail,
  signInAdultWithGoogle,
  signOutAdult,
  signUpAdultWithEmail,
  testConnection,
} from '../lib/firebase';
import {
  getStorageEstimate,
  hashAdultPassword,
  initializeLocalData,
  localStore,
  validateAdultPasswordStrength,
  verifyStoredAdultPassword,
  wipeAllLocalPlaygroundData,
} from '../lib/localDb';
import {
  addCloudComment,
  createCloudQrInvitation,
  deleteAllCloudHouseholdData,
  deleteCloudBlockedAccount,
  deleteCloudChild,
  deleteCloudCuratedMedia,
  deleteCloudMediaComment,
  deleteCloudPost,
  deleteCloudSite,
  deleteCloudStory,
  ensureAdultAccount,
  fetchCloudSnapshot,
  logCloudApprovalHistory,
  logCloudAuditEvent,
  markCloudChildNotificationRead,
  markCloudNotificationRead,
  redeemCloudQrInvitation,
  syncAccessibilityPrefsToCloud,
  syncAdultNotificationToCloud,
  syncApprovedSiteToCloud,
  syncBlockedAccountToCloud,
  syncChildNotificationToCloud,
  syncChildToCloud,
  syncCuratedMediaToCloud,
  syncMediaCommentToCloud,
  syncModerationPolicyToCloud,
  syncSharedPostToCloud,
  syncSharedVideoShareToCloud,
  syncStoryDeliveryToCloud,
  syncStoryToCloud,
  toggleCloudPostLike,
  updateCloudCuratedMedia,
  updateCloudFriendRequest,
  updateCloudMediaComment,
  updateCloudPostContent,
  updateCloudPostModeration,
  updateCloudPostReview,
  updateCloudSharedVideoShare,
  updateCloudStory,
  updateCloudStoryDeliveryByRecipient,
  updateCloudStoryDeliveryBySender,
} from '../lib/cloudSync';
import {extractVideoFileMetadata, isTrustedEmbedUrl, resolveMediaUrl} from '../lib/mediaResolver';
import {checkCommentModeration, DEFAULT_MODERATION_POLICY} from '../lib/moderation';
import {sendBrowserAlertNotification} from '../lib/notifications';
import {DEFAULT_SETTINGS} from '../lib/seedData';
import type {
  AccessibilityPreferences,
  ActivityEntry,
  AdultNotification,
  AppMode,
  ApprovalContentType,
  ApprovalHistoryAction,
  ApprovalHistoryEntry,
  ApprovedSite,
  AuditEvent,
  BlockedAccount,
  ChildNotification,
  ChildProfile,
  CuratedMediaCategory,
  CuratedMediaItem,
  FriendRequest,
  FriendStory,
  HouseholdSettings,
  InviteType,
  LocalCreation,
  MediaComment,
  MediaType,
  ModerationPolicy,
  ModerationResult,
  NotificationPreferences,
  PlaygroundSection,
  PostComment,
  QrInvitation,
  ReviewReasonCategory,
  SharedPost,
  SharedVideoShare,
  SiteCategory,
  StoredMediaBlob,
  StoryDelivery,
  StoryFormat,
} from '../types';
import {
  ALLOWED_HTTPS_URL_REGEX,
  createDefaultAccessibilityPreferences,
  getNormalizedAdultAuthStatus,
  getNormalizedChildConsent,
  isCuratedMediaPlayableForChild,
  isFriendshipActive,
  normalizeApprovalStatus,
  normalizeReviewReasonCategory,
  resolveEffectiveReadingLevel,
} from '../types';
import {useOnlineStatus} from './useOnlineStatus';

const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  inAppEnabled: true,
  browserPushEnabled: false,
  notifyOnNormalComments: true,
  notifyOnEdits: true,
  notifyOnModerationAlerts: true,
};

const SCREEN_TIME_STORAGE_KEY = 'kp_screentime_v1';
const PENDING_PAIR_STORAGE_KEY = 'kp_pending_pair_v1';

interface ScreenTimeUsageState {
  dateKey: string;
  usedSeconds: number;
  bonusMinutes: number;
  quietOverrideDate: string;
}

export interface PendingPairInvite {
  inviteId?: string;
  shortCode?: string;
  childName?: string;
}

function getLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isWithinQuietHours(start = '20:00', end = '07:00', now = new Date()): boolean {
  const parseMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const s = parseMin(start);
  const e = parseMin(end);
  const cur = now.getHours() * 60 + now.getMinutes();
  if (s === e) return false;
  if (s < e) return cur >= s && cur < e;
  return cur >= s || cur < e;
}

function loadScreenTimeUsage(): ScreenTimeUsageState {
  const today = getLocalDateKey();
  try {
    const raw = window.localStorage.getItem(SCREEN_TIME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ScreenTimeUsageState>;
      if (parsed.dateKey === today) {
        return {
          dateKey: today,
          usedSeconds: Math.max(0, Number(parsed.usedSeconds || 0)),
          bonusMinutes: Math.max(0, Number(parsed.bonusMinutes || 0)),
          quietOverrideDate: typeof parsed.quietOverrideDate === 'string' ? parsed.quietOverrideDate : '',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {dateKey: today, usedSeconds: 0, bonusMinutes: 0, quietOverrideDate: ''};
}

function saveScreenTimeUsage(state: ScreenTimeUsageState): void {
  try {
    window.localStorage.setItem(SCREEN_TIME_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function loadPendingPairInvite(): PendingPairInvite | null {
  try {
    const raw = window.localStorage.getItem(PENDING_PAIR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingPairInvite;
    if (parsed.inviteId || parsed.shortCode) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

function persistPendingPairInvite(pair: PendingPairInvite | null): void {
  try {
    if (!pair) window.localStorage.removeItem(PENDING_PAIR_STORAGE_KEY);
    else window.localStorage.setItem(PENDING_PAIR_STORAGE_KEY, JSON.stringify(pair));
  } catch {
    // ignore storage errors
  }
}

function parsePairingInput(rawInput: string): PendingPairInvite {
  const raw = rawInput.trim();
  if (!raw) return {};

  try {
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw) as {t?: string; id?: string; c?: string; ch?: string};
      if (parsed.t === 'kp_invite' && (parsed.id || parsed.c)) {
        return {
          inviteId: parsed.id || undefined,
          shortCode: parsed.c ? parsed.c.toUpperCase() : undefined,
          childName: parsed.ch || undefined,
        };
      }
    }
  } catch {
    // ignore malformed JSON
  }

  try {
    if (raw.startsWith('http://') || raw.startsWith('https://') || raw.includes('?pair=')) {
      const url = new URL(raw.startsWith('http') ? raw : `https://local.invalid/${raw.replace(/^\/+/, '')}`);
      const pair = url.searchParams.get('pair')?.trim();
      const code = url.searchParams.get('code')?.trim().toUpperCase();
      const child = url.searchParams.get('child')?.trim();
      if (pair || code) {
        return {
          inviteId: pair || undefined,
          shortCode: code || undefined,
          childName: child || undefined,
        };
      }
    }
  } catch {
    // ignore invalid URL
  }

  if (/^KP-[A-Z0-9]{4,12}$/i.test(raw)) {
    return {shortCode: raw.toUpperCase()};
  }
  if (/^inv_[a-zA-Z0-9_-]+$/.test(raw)) {
    return {inviteId: raw};
  }
  return {};
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'success' | 'warning';
}

interface AppContextValue {
  ready: boolean;
  isOnline: boolean;
  mode: AppMode;
  setMode: (m: AppMode) => void;
  section: PlaygroundSection;
  setSection: (s: PlaygroundSection) => void;

  // Adult Auth & Session Lock (held strictly in memory!)
  adultUser: User | null;
  authReady: boolean;
  familyId: string;
  adultUnlocked: boolean;
  hasAdultPassword: boolean;
  hasPasscode: boolean;
  signInAdult: () => Promise<void>;
  signUpAdultEmail: (email: string, password: string, displayName: string) => Promise<void>;
  signInAdultEmail: (email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  signOutAdultAccount: () => Promise<void>;
  setupAdultPassword: (password: string) => Promise<void>;
  changeAdultPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  unlockWithPassword: (password: string) => Promise<boolean>;
  verifyAdultPasswordAction: (password: string) => Promise<boolean>;
  setupAdultPasscode: (password: string) => Promise<void>;
  unlockWithPasscode: (password: string) => Promise<boolean>;
  lockAdultSession: () => void;
  deleteHouseholdAccountAndData: (currentPassword: string) => Promise<{authDeleted: boolean; message: string}>;

  // Settings & Profiles
  settings: HouseholdSettings;
  updateSettings: (patch: Partial<HouseholdSettings>) => Promise<void>;
  childrenProfiles: ChildProfile[];
  activeChild: ChildProfile;
  addChildProfile: (name: string, ageGroup: ChildProfile['ageGroup'], color: string) => Promise<void>;
  updateChildProfile: (childId: string, patch: Partial<ChildProfile>) => Promise<void>;
  deleteChildProfile: (childId: string) => Promise<void>;

  // Local-First Creations & Storage
  creations: LocalCreation[];
  storageEstimate: {usedBytes: number; quotaBytes: number};
  saveNewCreation: (input: {
    title: string;
    caption: string;
    mediaType: MediaType;
    blob?: Blob;
    mimeType?: string;
    durationSec?: number;
    accentTheme: string;
    shareImmediately?: boolean;
    textContent?: string;
    bgColor?: string;
    textColor?: string;
  }) => Promise<LocalCreation>;
  shareCreationCopy: (creationId: string, expirationDays?: number) => Promise<void>;
  toggleCreationKeepsake: (creationId: string) => Promise<void>;
  deleteLocalCreation: (creationId: string) => Promise<void>;

  // Closed Social Feed
  sharedPosts: SharedPost[];
  comments: PostComment[];
  activity: ActivityEntry[];
  toggleLikePost: (postId: string) => Promise<void>;
  addCommentToPost: (
    postId: string,
    text: string,
    replyToId?: string,
    asAdult?: boolean,
  ) => Promise<ModerationResult>;
  editSharedPost: (postId: string, patch: {title: string; caption: string}) => Promise<boolean>;
  withdrawSharedPost: (postId: string) => Promise<void>;
  moderatePost: (
    postId: string,
    action: 'approve' | 'reject' | 'request_changes' | 'hide' | 'keepsake' | 'extend' | 'delete',
    noteOrOptions?: string | {note?: string; reasonCategory?: ReviewReasonCategory},
  ) => Promise<void>;
  approvalHistory: ApprovalHistoryEntry[];
  getChildReviewHistoryForItem: (contentId: string, linkedPostId?: string) => ApprovalHistoryEntry[];
  pendingApprovalCount: number;

  // Explore Curated Websites
  approvedSites: ApprovedSite[];
  addApprovedSite: (site: {
    title: string;
    url: string;
    category: SiteCategory;
    description: string;
    embeddable: boolean;
    safeForAges: string;
  }) => Promise<void>;
  removeApprovedSite: (siteId: string) => Promise<void>;

  // Adult-Managed Video Library (External URLs & Direct MP4/WebM Uploads)
  curatedMedia: CuratedMediaItem[];
  mediaBlobUrls: Record<string, {videoUrl: string; posterUrl?: string}>;
  activePlayerMedia: CuratedMediaItem | null;
  setActivePlayerMedia: (item: CuratedMediaItem | null) => void;
  adultPreviewMedia: CuratedMediaItem | null;
  setAdultPreviewMedia: (item: CuratedMediaItem | null) => void;
  previewSharedVideoShare: (share: SharedVideoShare) => void;
  addCuratedMediaFromUrl: (
    url: string,
    optionsOrCategory?:
      | CuratedMediaCategory
      | {
          category?: CuratedMediaCategory;
          title?: string;
          description?: string;
          authorName?: string;
        },
  ) => Promise<CuratedMediaItem>;
  addCuratedMediaFromFile: (input: {
    file: File;
    title?: string;
    description?: string;
    authorName?: string;
    sourceUrl?: string;
    category?: CuratedMediaCategory;
    onProgress?: (percent: number, stage: string) => void;
  }) => Promise<CuratedMediaItem>;
  reviewCuratedMedia: (
    mediaId: string,
    action: 'approve' | 'reject',
    note?: string,
  ) => Promise<void>;
  updateCuratedMedia: (
    mediaId: string,
    patch: Partial<
      Pick<
        CuratedMediaItem,
        | 'title'
        | 'description'
        | 'authorName'
        | 'sourceUrl'
        | 'category'
        | 'aspectRatio'
        | 'pinned'
        | 'enabled'
      >
    >,
  ) => Promise<void>;
  toggleCuratedMediaFavorite: (mediaId: string) => Promise<void>;
  removeCuratedMedia: (mediaId: string) => Promise<void>;

  // Supervised Media Comments, Adult Notifications & Moderation
  mediaComments: MediaComment[];
  submitMediaComment: (
    media: CuratedMediaItem,
    text: string,
    replyToId?: string,
  ) => Promise<ModerationResult>;
  editMediaComment: (commentId: string, newText: string) => Promise<ModerationResult>;
  deleteMediaComment: (commentId: string) => Promise<void>;
  moderateMediaComment: (commentId: string, action: 'approve' | 'hide' | 'delete') => Promise<void>;
  adultNotifications: AdultNotification[];
  unreadNotificationCount: number;
  markNotificationRead: (notificationId: string, read?: boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  moderationPolicy: ModerationPolicy;
  updateModerationPolicy: (patch: Partial<ModerationPolicy>) => Promise<void>;
  notificationPrefs: NotificationPreferences;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => Promise<void>;

  // Friend-to-Friend Shared Videos & Child Notification Bell (Separate from adult system!)
  sharedVideoShares: SharedVideoShare[];
  pendingIncomingVideoShares: SharedVideoShare[];
  reviewSharedVideoShare: (
    shareId: string,
    action: 'approve' | 'decline' | 'revoke',
    noteOrOptions?: string | {note?: string; reasonCategory?: ReviewReasonCategory},
  ) => Promise<void>;
  childNotifications: ChildNotification[];
  visibleChildNotifications: ChildNotification[];
  unreadChildNotificationCount: number;
  markChildNotificationRead: (notificationId: string, read?: boolean) => Promise<void>;
  markAllChildNotificationsRead: () => Promise<void>;
  openSharedVideoNotification: (notif: ChildNotification) => Promise<boolean>;

  // Two-Stage Family-Approved 24h Stories
  stories: FriendStory[];
  storyDeliveries: StoryDelivery[];
  visibleReceivedStories: FriendStory[];
  myOwnStories: FriendStory[];
  pendingCreatorStories: FriendStory[];
  pendingIncomingStoryDeliveries: StoryDelivery[];
  activeViewerStory: {story: FriendStory; isAdultPreview: boolean} | null;
  setActiveViewerStory: (v: {story: FriendStory; isAdultPreview: boolean} | null) => void;
  createInitialMode: 'creation' | 'story';
  setCreateInitialMode: (mode: 'creation' | 'story') => void;
  openCreateStory: () => void;
  editingStory: FriendStory | null;
  setEditingStory: (s: FriendStory | null) => void;
  createFriendStory: (input: {
    format: StoryFormat;
    title: string;
    textContent?: string;
    bgColor?: string;
    textColor?: string;
    blob?: Blob;
    mediaDataUrl?: string;
    mimeType?: string;
    durationSec?: number;
    targetFriendRequestIds: string[];
    keepPrivateCopy: boolean;
  }) => Promise<FriendStory | null>;
  editFriendStory: (
    storyId: string,
    patch: {
      title?: string;
      textContent?: string;
      bgColor?: string;
      textColor?: string;
      blob?: Blob;
      mediaDataUrl?: string;
      mimeType?: string;
      durationSec?: number;
      targetFriendRequestIds?: string[];
      keepPrivateCopy?: boolean;
    },
  ) => Promise<boolean>;
  deleteFriendStory: (storyId: string) => Promise<void>;
  withdrawStory: (storyId: string) => Promise<void>;
  reviewStoryCreatorApproval: (
    storyId: string,
    action: 'approve' | 'reject' | 'request_changes' | 'decline' | 'revoke',
    noteOrOptions?: string | {note?: string; reasonCategory?: ReviewReasonCategory},
  ) => Promise<void>;
  reviewStoryDelivery: (
    deliveryId: string,
    action: 'approve' | 'decline' | 'revoke',
    noteOrOptions?: string | {note?: string; reasonCategory?: ReviewReasonCategory},
  ) => Promise<void>;
  openStoryNotification: (notif: ChildNotification) => Promise<boolean>;
  openStoryById: (storyId: string, isAdultPreview?: boolean) => boolean;

  // QR Invitations & Dual-Consent Friend Requests
  invitations: QrInvitation[];
  friendRequests: FriendRequest[];
  blockedAccounts: BlockedAccount[];
  createQrInvite: (inviteType: InviteType, label: string, ttlHours?: number) => Promise<QrInvitation>;
  createChildDevicePairInvite: (childId: string) => Promise<QrInvitation>;
  pendingPairInvite: PendingPairInvite | null;
  clearPendingPairInvite: () => void;
  redeemQrCode: (payloadOrCode: string) => Promise<{ok: boolean; message: string}>;
  respondFriendRequest: (requestId: string, action: 'approve' | 'decline' | 'revoke') => Promise<void>;
  respondFriendInvitationAsChild: (requestId: string, decision: 'accept' | 'decline') => Promise<void>;
  withdrawFriendRequest: (requestId: string) => Promise<void>;
  endFriendship: (requestId: string, by?: 'child' | 'adult') => Promise<void>;
  blockFriendAccount: (input: {targetAdultUid: string; targetLabel: string; requestId?: string}) => Promise<void>;
  unblockFriendAccount: (blockId: string) => Promise<void>;
  shareItemWithFriends: (input: {
    itemTitle: string;
    itemType: 'video' | 'post';
    friendNames: string[];
    friendRequestIds?: string[];
    media?: CuratedMediaItem;
  }) => Promise<{sentCount: number; duplicateCount: number}>;

  // Screen Time & Quiet Hours
  dailyUsedSeconds: number;
  dailyUsedMinutes: number;
  dailyLimitMinutes: number;
  effectiveDailyLimitMinutes: number;
  remainingPlaygroundMinutes: number | null;
  isDailyLimitReached: boolean;
  isQuietHoursActive: boolean;
  playgroundLockReason: 'daily-limit' | 'quiet-hours' | null;
  grantExtraPlaygroundMinutes: (minutes: number, password?: string) => Promise<boolean>;
  overrideQuietHoursForToday: (password?: string) => Promise<boolean>;
  resetDailyPlaygroundTime: () => void;

  // Audit & Sync
  auditEvents: AuditEvent[];
  syncNow: () => Promise<void>;
  isSyncing: boolean;
  lastSyncedAtMs: number | null;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  openQrScannerModal: boolean;
  setOpenQrScannerModal: (v: boolean) => void;
  // Private Accessibility & Literacy Preferences (never shared publicly)
  accessibilityPrefsMap: Record<string, AccessibilityPreferences>;
  activeAccessibilityPrefs: AccessibilityPreferences;
  readingLevel: 'early' | 'developing' | 'confident';
  updateAccessibilityPrefs: (
    patch: Partial<AccessibilityPreferences>,
    targetChildId?: string,
  ) => Promise<void>;
  getAccessibilityPrefsForChild: (childId: string) => AccessibilityPreferences;
  openAccessibilityDrawer: boolean;
  setOpenAccessibilityDrawer: (v: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const isOnline = useOnlineStatus();
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<AppMode>('playground');
  const [section, setSection] = useState<PlaygroundSection>('for-you');
  const [adultUser, setAdultUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [familyId, setFamilyId] = useState('local_family');
  const [adultUnlocked, setAdultUnlocked] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);
  const [openQrScannerModal, setOpenQrScannerModal] = useState(false);
  const [openAccessibilityDrawer, setOpenAccessibilityDrawer] = useState(false);
  const [accessibilityPrefsMap, setAccessibilityPrefsMap] = useState<
    Record<string, AccessibilityPreferences>
  >({});
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [settings, setSettings] = useState<HouseholdSettings>(DEFAULT_SETTINGS);
  const [childrenProfiles, setChildrenProfiles] = useState<ChildProfile[]>([]);
  const [creations, setCreations] = useState<LocalCreation[]>([]);
  const [sharedPosts, setSharedPosts] = useState<SharedPost[]>([]);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [approvedSites, setApprovedSites] = useState<ApprovedSite[]>([]);
  const [curatedMedia, setCuratedMedia] = useState<CuratedMediaItem[]>([]);
  const [mediaBlobs, setMediaBlobs] = useState<StoredMediaBlob[]>([]);
  const [mediaComments, setMediaComments] = useState<MediaComment[]>([]);
  const [adultNotifications, setAdultNotifications] = useState<AdultNotification[]>([]);
  const [sharedVideoShares, setSharedVideoShares] = useState<SharedVideoShare[]>([]);
  const [childNotifications, setChildNotifications] = useState<ChildNotification[]>([]);
  const [stories, setStories] = useState<FriendStory[]>([]);
  const [storyDeliveries, setStoryDeliveries] = useState<StoryDelivery[]>([]);
  const [activeViewerStory, setActiveViewerStory] = useState<{
    story: FriendStory;
    isAdultPreview: boolean;
  } | null>(null);
  const [createInitialMode, setCreateInitialMode] = useState<'creation' | 'story'>('creation');
  const [editingStory, setEditingStory] = useState<FriendStory | null>(null);
  const [activePlayerMedia, setActivePlayerMedia] = useState<CuratedMediaItem | null>(null);
  const [adultPreviewMedia, setAdultPreviewMedia] = useState<CuratedMediaItem | null>(null);
  const [pendingDeepLink, setPendingDeepLink] = useState<{
    mediaId?: string;
    shareId?: string;
    storyId?: string;
  } | null>(null);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [blockedAccounts, setBlockedAccounts] = useState<BlockedAccount[]>([]);
  const [invitations, setInvitations] = useState<QrInvitation[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ApprovalHistoryEntry[]>([]);
  const [storageEstimate, setStorageEstimate] = useState({usedBytes: 0, quotaBytes: 0});
  const [screenTime, setScreenTime] = useState<ScreenTimeUsageState>(() => loadScreenTimeUsage());
  const [clockTick, setClockTick] = useState(() => Date.now());
  const [pendingPairInvite, setPendingPairInvite] = useState<PendingPairInvite | null>(() =>
    loadPendingPairInvite(),
  );
  const pairingInFlightRef = React.useRef(false);

  const isVerifiedCloudReady = Boolean(adultUser && adultUser.emailVerified && isOnline);

  const moderationPolicy = useMemo<ModerationPolicy>(
    () => settings.moderationPolicy || {...DEFAULT_MODERATION_POLICY, ownerAdultUid: adultUser?.uid || 'local_adult'},
    [settings.moderationPolicy, adultUser?.uid],
  );

  const notificationPrefs = useMemo<NotificationPreferences>(
    () => settings.notificationPrefs || DEFAULT_NOTIFICATION_PREFS,
    [settings.notificationPrefs],
  );

  const unreadNotificationCount = useMemo(
    () => adultNotifications.filter((n) => !n.read).length,
    [adultNotifications],
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = `${Date.now()}`;
    setToast({id, text, tone});
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  // Read URL launch parameters (PWA shortcuts / mode links / two-device pairing links)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('mode');
    const paramSection = params.get('section') as PlaygroundSection | null;
    if (paramMode === 'companion') setMode('companion');
    if (
      paramSection &&
      [
        'for-you',
        'watch',
        'music',
        'play',
        'create',
        'explore',
        'my-space',
        'friends',
        'inbox',
        'adult-section',
      ].includes(paramSection)
    ) {
      setSection(paramSection);
    }
    const watchParam = params.get('watch')?.trim();
    const shareParam = params.get('share')?.trim();
    const storyParam = params.get('story')?.trim();
    if (watchParam || shareParam || storyParam) {
      setPendingDeepLink({
        mediaId: watchParam || undefined,
        shareId: shareParam || undefined,
        storyId: storyParam || undefined,
      });
    }

    const pairParam = params.get('pair')?.trim();
    const codeParam = params.get('code')?.trim().toUpperCase();
    const childParam = params.get('child')?.trim();
    if (pairParam || codeParam) {
      const pairObj: PendingPairInvite = {
        inviteId: pairParam || undefined,
        shortCode: codeParam || undefined,
        childName: childParam || undefined,
      };
      setPendingPairInvite(pairObj);
      persistPendingPairInvite(pairObj);
      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        setSection('adult-section');
      }
      // Clean pairing params from address bar so reloads don't re-parse stale links
      params.delete('pair');
      params.delete('code');
      params.delete('child');
      const remaining = params.toString();
      const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  // Boot local-first IndexedDB immediately (zero account required!)
  useEffect(() => {
    let active = true;
    const safetyTimer = window.setTimeout(() => {
      if (active) setReady(true);
    }, 3500);

    (async () => {
      try {
        const data = await initializeLocalData();
        if (!active) return;
        setSettings(data.settings);
        setChildrenProfiles(data.children);
        setCreations(data.creations);
        setSharedPosts(data.sharedPosts);
        setComments(data.comments);
        setApprovedSites(data.approvedSites);
        setCuratedMedia(
          data.curatedMedia.map((m) => {
            const sourceType =
              m.sourceType === 'direct_upload' ? 'direct_upload' : 'external_url';
            const approvalStatus =
              m.approvalStatus === 'approved' ||
              m.approvalStatus === 'rejected' ||
              m.approvalStatus === 'pending_approval'
                ? m.approvalStatus
                : m.enabled && (m.embeddable || sourceType === 'direct_upload')
                  ? 'approved'
                  : 'pending_approval';
            return {
              ...m,
              sourceType,
              description: m.description || '',
              mimeType: m.mimeType || '',
              fileName: m.fileName || '',
              fileSizeBytes: Number(m.fileSizeBytes || 0),
              durationSec: Number(m.durationSec || 0),
              approvalStatus,
              enabled: approvalStatus === 'approved' ? Boolean(m.enabled) : false,
              reviewerNote: m.reviewerNote || '',
              reviewedAtMs: Number(m.reviewedAtMs || 0),
            };
          }),
        );
        setMediaBlobs(data.mediaBlobs || []);
        setMediaComments(data.mediaComments);
        setAdultNotifications(data.adultNotifications);
        setSharedVideoShares(data.sharedVideoShares);
        setChildNotifications(data.childNotifications);
        setStories(data.stories || []);
        setStoryDeliveries(data.storyDeliveries || []);
        setFriendRequests(data.friendRequests);
        setBlockedAccounts(data.blockedAccounts || []);
        const a11yRecord: Record<string, AccessibilityPreferences> = {};
        (data.accessibilityPreferences || []).forEach((p) => {
          a11yRecord[p.childId] = p;
        });
        setAccessibilityPrefsMap(a11yRecord);
        setInvitations(data.invitations);
        setActivity(data.activity);
        setAuditEvents(data.auditEvents);
        setApprovalHistory(data.approvalHistory || []);

        // Sync theme class
        if (data.settings.theme === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }

        try {
          const est = await getStorageEstimate();
          if (active) setStorageEstimate(est);
        } catch {
          // ignore storage estimate errors
        }
      } catch (err) {
        console.error('Failed to initialize local playground storage:', err);
      } finally {
        window.clearTimeout(safetyTimer);
        if (active) setReady(true);
      }
    })();

    try {
      testConnection();
    } catch {
      // ignore offline/connection check error
    }

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
    };
  }, []);

  // Subscribe to Firebase Adult Auth state (persists cloud sync without bypassing PIN lock)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAdultUser(user);
      setAuthReady(true);
      if (user) {
        if (user.emailVerified) {
          try {
            const fid = await ensureAdultAccount(user);
            setFamilyId(fid);
          } catch {
            setFamilyId(`fam_${user.uid.slice(0, 18)}`);
          }
        } else {
          setFamilyId(`fam_${user.uid.slice(0, 18)}`);
        }
      } else {
        setFamilyId('local_family');
      }
    });
    return unsub;
  }, []);

  // Automatically re-lock protected controls as soon as the user returns to kid screens
  useEffect(() => {
    if (section !== 'adult-section' && mode !== 'companion') {
      setAdultUnlocked(false);
      setAdultPreviewMedia(null);
    }
  }, [section, mode]);

  const recordAudit = useCallback(
    async (category: AuditEvent['category'], summary: string, actorName = 'Adult Guardian') => {
      const ev: AuditEvent = {
        eventId: makeSafeId('aud'),
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        category,
        summary: summary.slice(0, 200),
        actorName: actorName.slice(0, 40),
        createdAtMs: Date.now(),
      };
      await localStore.saveAuditEvent(ev);
      setAuditEvents((prev) => [ev, ...prev]);
      if (isVerifiedCloudReady && adultUser) {
        logCloudAuditEvent(ev).catch(() => undefined);
      }
    },
    [adultUser, familyId, isVerifiedCloudReady],
  );

  const recordApprovalHistory = useCallback(
    async (input: {
      contentType: ApprovalContentType;
      contentId: string;
      contentTitle: string;
      contentFormat: ApprovalHistoryEntry['contentFormat'];
      childId: string;
      childName: string;
      action: ApprovalHistoryAction;
      note?: string;
      reasonCategory?: ReviewReasonCategory;
      version?: number;
      reviewerAdultUid?: string;
      reviewerName?: string;
    }) => {
      const isChildAction =
        input.action === 'submitted' ||
        input.action === 'resubmitted' ||
        input.action === 'withdrawn';
      const entry: ApprovalHistoryEntry = {
        entryId: makeSafeId('ah'),
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        contentType: input.contentType,
        contentId: input.contentId,
        contentTitle: input.contentTitle.slice(0, 140) || 'Untitled',
        contentFormat: input.contentFormat,
        childId: input.childId,
        childName: input.childName.slice(0, 40) || 'Explorer',
        action: input.action,
        reviewerAdultUid: isChildAction ? '' : input.reviewerAdultUid ?? '',
        reviewerName: (input.reviewerName ?? '').slice(0, 80),
        note: (input.note ?? '').trim().slice(0, 400),
        reasonCategory: isChildAction ? '' : normalizeReviewReasonCategory(input.reasonCategory),
        version: Math.max(1, input.version ?? 1),
        createdAtMs: Date.now(),
      };
      await localStore.saveApprovalHistory(entry);
      setApprovalHistory((prev) => [entry, ...prev]);
      if (isVerifiedCloudReady && adultUser) {
        logCloudApprovalHistory(entry).catch(() => undefined);
      }
    },
    [adultUser, familyId, isVerifiedCloudReady],
  );

  const recordActivity = useCallback(
    async (type: ActivityEntry['type'], message: string) => {
      const entry: ActivityEntry = {
        id: makeSafeId('act'),
        type,
        message,
        createdAtMs: Date.now(),
      };
      await localStore.saveActivity(entry);
      setActivity((prev) => [entry, ...prev]);
    },
    [],
  );

  const syncNow = useCallback(async () => {
    if (!adultUser || !isOnline) {
      if (!isOnline) showToast('Offline — changes are saved safely on this device.', 'warning');
      return;
    }
    if (!adultUser.emailVerified) {
      showToast('Verify your email address first to enable cloud sync across devices.', 'warning');
      return;
    }
    setIsSyncing(true);
    try {
      const cloud = await fetchCloudSnapshot(adultUser.uid);

      const cloudChildIds = new Set(cloud.children.map((c) => c.childId));
      if (cloud.children.length > 0) {
        for (const c of cloud.children) await localStore.saveChild(c);
        setChildrenProfiles((prev) => {
          const map = new Map(
            prev
              .filter((x) => x.ownerAdultUid === 'local_adult' || cloudChildIds.has(x.childId))
              .map((x) => [x.childId, x]),
          );
          cloud.children.forEach((c) => map.set(c.childId, c));
          return Array.from(map.values());
        });
      }

      const cloudPostIds = new Set(cloud.sharedPosts.map((p) => p.postId));
      for (const p of cloud.sharedPosts) await localStore.saveSharedPost(p);
      setSharedPosts((prev) => {
        const next: SharedPost[] = [];
        const existingMap = new Map(prev.map((x) => [x.postId, x]));
        for (const x of prev) {
          if (x.isCloudSynced && !cloudPostIds.has(x.postId)) {
            localStore.deleteSharedPost(x.postId).catch(() => undefined);
          } else if (!x.isCloudSynced && !cloudPostIds.has(x.postId)) {
            next.push(x);
          }
        }
        cloud.sharedPosts.forEach((p) => next.push({...existingMap.get(p.postId), ...p}));
        return next.sort((a, b) => b.createdAtMs - a.createdAtMs);
      });

      const cloudSiteIds = new Set(cloud.approvedSites.map((s) => s.siteId));
      if (cloud.approvedSites.length > 0) {
        for (const s of cloud.approvedSites) await localStore.saveSite(s);
        setApprovedSites((prev) => {
          const map = new Map(
            prev
              .filter((x) => x.isDefault || x.ownerAdultUid === 'local_adult' || cloudSiteIds.has(x.siteId))
              .map((x) => [x.siteId, x]),
          );
          cloud.approvedSites.forEach((s) => map.set(s.siteId, s));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      }

      const cloudInvIds = new Set(cloud.invitations.map((i) => i.inviteId));
      for (const i of cloud.invitations) await localStore.saveInvitation(i);
      setInvitations((prev) => {
        const map = new Map<string, QrInvitation>();
        for (const x of prev) {
          if (x.isCloudSynced && !cloudInvIds.has(x.inviteId)) {
            localStore.deleteInvitation(x.inviteId).catch(() => undefined);
          } else if (!x.isCloudSynced) {
            map.set(x.inviteId, x);
          }
        }
        cloud.invitations.forEach((i) => map.set(i.inviteId, i));
        return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
      });

      const cloudFrIds = new Set(cloud.friendRequests.map((f) => f.requestId));
      for (const fr of cloud.friendRequests) await localStore.saveFriendRequest(fr);
      setFriendRequests((prev) => {
        const map = new Map<string, FriendRequest>();
        for (const x of prev) {
          if (x.isCloudSynced && !cloudFrIds.has(x.requestId)) {
            localStore.deleteFriendRequest(x.requestId).catch(() => undefined);
          } else if (!x.isCloudSynced) {
            map.set(x.requestId, x);
          }
        }
        cloud.friendRequests.forEach((fr) => map.set(fr.requestId, fr));
        return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
      });

      const cloudBlockIds = new Set(cloud.blockedAccounts.map((b) => b.blockId));
      for (const b of cloud.blockedAccounts) await localStore.saveBlockedAccount(b);
      setBlockedAccounts((prev) => {
        const map = new Map<string, BlockedAccount>();
        for (const x of prev) {
          if (x.isCloudSynced && !cloudBlockIds.has(x.blockId)) {
            localStore.deleteBlockedAccount(x.blockId).catch(() => undefined);
          } else if (!x.isCloudSynced) {
            map.set(x.blockId, x);
          }
        }
        cloud.blockedAccounts.forEach((b) => map.set(b.blockId, b));
        return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
      });

      if (cloud.accessibilityPreferences.length > 0) {
        for (const p of cloud.accessibilityPreferences) {
          await localStore.saveAccessibilityPrefs(p);
        }
        setAccessibilityPrefsMap((prev) => {
          const next = {...prev};
          cloud.accessibilityPreferences.forEach((p) => {
            next[p.childId] = p;
          });
          return next;
        });
      }
      if (cloud.auditEvents.length > 0) {
        for (const ev of cloud.auditEvents) await localStore.saveAuditEvent(ev);
        setAuditEvents((prev) => {
          const map = new Map(prev.map((x) => [x.eventId, x]));
          cloud.auditEvents.forEach((ev) => map.set(ev.eventId, ev));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      }

      const cloudMediaIds = new Set(cloud.curatedMedia.map((m) => m.mediaId));
      for (const m of cloud.curatedMedia) await localStore.saveCuratedMedia(m);
      setCuratedMedia((prev) => {
        const map = new Map<string, CuratedMediaItem>();
        for (const x of prev) {
          if (x.isCloudSynced && !cloudMediaIds.has(x.mediaId)) {
            localStore.deleteCuratedMedia(x.mediaId).catch(() => undefined);
            localStore.deleteMediaBlob(x.mediaId).catch(() => undefined);
          } else if (!x.isCloudSynced) {
            map.set(x.mediaId, x);
          }
        }
        cloud.curatedMedia.forEach((m) => map.set(m.mediaId, m));
        const nextList = Array.from(map.values()).sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAtMs - a.createdAtMs,
        );
        const validIds = new Set(nextList.map((m) => m.mediaId));
        setMediaBlobs((blobs) => blobs.filter((b) => validIds.has(b.mediaId)));
        return nextList;
      });
      if (cloud.mediaComments.length > 0) {
        for (const mc of cloud.mediaComments) await localStore.saveMediaComment(mc);
        setMediaComments((prev) => {
          const map = new Map(prev.map((x) => [x.commentId, x]));
          cloud.mediaComments.forEach((mc) => map.set(mc.commentId, mc));
          return Array.from(map.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
        });
      }
      if (cloud.adultNotifications.length > 0) {
        for (const n of cloud.adultNotifications) await localStore.saveAdultNotification(n);
        setAdultNotifications((prev) => {
          const map = new Map(prev.map((x) => [x.notificationId, x]));
          cloud.adultNotifications.forEach((n) => map.set(n.notificationId, n));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      }
      if (cloud.sharedVideoShares.length > 0) {
        for (const s of cloud.sharedVideoShares) await localStore.saveSharedVideoShare(s);
        setSharedVideoShares((prev) => {
          const map = new Map(prev.map((x) => [x.shareId, x]));
          cloud.sharedVideoShares.forEach((s) => map.set(s.shareId, s));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });

        // Surface any newly received pending friend-shared videos into the receiving adult's own notification center
        const existingShareIds = new Set(
          [...cloud.adultNotifications].filter((n) => n.type === 'video_share_request').map((n) => n.commentId),
        );
        const incomingPending = cloud.sharedVideoShares.filter(
          (s) => s.recipientAdultUid === adultUser.uid && s.status === 'pending' && !existingShareIds.has(s.shareId),
        );
        for (const share of incomingPending) {
          const nowTs = Date.now();
          const notifId = makeSafeId('notif');
          const notif: AdultNotification = {
            notificationId: notifId,
            ownerAdultUid: adultUser.uid,
            familyId: `fam_${adultUser.uid.slice(0, 18)}`,
            type: 'video_share_request',
            childId: share.senderChildId,
            childNickname: share.senderChildNickname.slice(0, 40),
            mediaId: share.sourceMediaId,
            mediaTitle: share.title.slice(0, 140),
            commentId: share.shareId,
            commentText: `${share.senderChildNickname} shared "${share.title}" with ${share.recipientChildName}. Preview and approve or decline for your household.`,
            moderationReason: 'Receiving household approval required before the child can watch or see a notification.',
            read: false,
            createdAtMs: nowTs,
            updatedAtMs: nowTs,
          };
          await localStore.saveAdultNotification(notif);
          setAdultNotifications((prev) => {
            if (prev.some((p) => p.type === 'video_share_request' && p.commentId === share.shareId)) {
              return prev;
            }
            return [notif, ...prev];
          });
          syncAdultNotificationToCloud(notif).catch(() => undefined);
        }
      }
      if (cloud.childNotifications.length > 0) {
        for (const cn of cloud.childNotifications) await localStore.saveChildNotification(cn);
        setChildNotifications((prev) => {
          const map = new Map(prev.map((x) => [x.notificationId, x]));
          cloud.childNotifications.forEach((cn) => map.set(cn.notificationId, cn));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      }
      if (cloud.stories.length > 0) {
        for (const st of cloud.stories) await localStore.saveStory(st);
        setStories((prev) => {
          const map = new Map(prev.map((x) => [x.storyId, x]));
          cloud.stories.forEach((st) => map.set(st.storyId, st));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      }
      if (cloud.storyDeliveries.length > 0) {
        for (const deliv of cloud.storyDeliveries) await localStore.saveStoryDelivery(deliv);
        setStoryDeliveries((prev) => {
          const map = new Map(prev.map((x) => [x.deliveryId, x]));
          cloud.storyDeliveries.forEach((d) => map.set(d.deliveryId, d));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });

        // Surface newly received pending Stage 2 story deliveries into the receiving adult's notification center
        const existingDelivIds = new Set(
          [...cloud.adultNotifications]
            .filter((n) => n.type === 'story_share_request')
            .map((n) => n.commentId),
        );
        const incomingDelivs = cloud.storyDeliveries.filter(
          (d) =>
            d.recipientAdultUid === adultUser.uid &&
            normalizeApprovalStatus(d.status) === 'pending_approval' &&
            !d.creatorRevoked &&
            d.expiresAtMs > Date.now() &&
            !existingDelivIds.has(d.deliveryId),
        );
        for (const d of incomingDelivs) {
          const nowTs = Date.now();
          const notif: AdultNotification = {
            notificationId: makeSafeId('notif'),
            ownerAdultUid: adultUser.uid,
            familyId: `fam_${adultUser.uid.slice(0, 18)}`,
            type: 'story_share_request',
            childId: d.senderChildId,
            childNickname: d.senderChildNickname.slice(0, 40),
            mediaId: d.storyId,
            mediaTitle: d.storyTitle.slice(0, 140),
            commentId: d.deliveryId,
            commentText: `${d.senderChildNickname} shared a ${d.storyFormat} story "${d.storyTitle}" with ${d.recipientChildName}. Preview and approve or decline for your household.`,
            moderationReason: 'Stage 2: Your household independently decides whether your child sees this story.',
            read: false,
            createdAtMs: nowTs,
            updatedAtMs: nowTs,
          };
          await localStore.saveAdultNotification(notif);
          setAdultNotifications((prev) => {
            if (prev.some((p) => p.type === 'story_share_request' && p.commentId === d.deliveryId)) {
              return prev;
            }
            return [notif, ...prev];
          });
          syncAdultNotificationToCloud(notif).catch(() => undefined);
        }
      }
      if (cloud.approvalHistory && cloud.approvalHistory.length > 0) {
        for (const entry of cloud.approvalHistory) await localStore.saveApprovalHistory(entry);
        setApprovalHistory((prev) => {
          const map = new Map(prev.map((x) => [x.entryId, x]));
          cloud.approvalHistory.forEach((e) => map.set(e.entryId, e));
          return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
        });
      }
      if (cloud.moderationPolicy || cloud.notificationPrefs || cloud.screenTimeSettings) {
        const st = cloud.screenTimeSettings;
        const today = getLocalDateKey();
        if (st?.screenTimeDateKey === today) {
          setScreenTime((prev) => {
            const base =
              prev.dateKey === today
                ? prev
                : {dateKey: today, usedSeconds: 0, bonusMinutes: 0, quietOverrideDate: ''};
            const mergedUsage: ScreenTimeUsageState = {
              dateKey: today,
              usedSeconds: Math.max(base.usedSeconds, st.screenTimeUsedSeconds || 0),
              bonusMinutes: Math.max(base.bonusMinutes, st.screenTimeBonusMinutes || 0),
              quietOverrideDate:
                base.quietOverrideDate === today || st.screenTimeQuietOverrideDate === today
                  ? today
                  : '',
            };
            saveScreenTimeUsage(mergedUsage);
            return mergedUsage;
          });
        }
        setSettings((prev) => {
          const merged: HouseholdSettings = {
            ...prev,
            moderationPolicy: cloud.moderationPolicy || prev.moderationPolicy,
            notificationPrefs: cloud.notificationPrefs || prev.notificationPrefs,
            ...(st
              ? {
                  dailyTimeLimitMinutes: st.dailyTimeLimitMinutes,
                  quietHoursEnabled: st.quietHoursEnabled,
                  quietHoursStart: st.quietHoursStart,
                  quietHoursEnd: st.quietHoursEnd,
                }
              : {}),
            updatedAtMs: Date.now(),
          };
          localStore.saveSettings(merged).catch(() => undefined);
          return merged;
        });
      }
      setLastSyncedAtMs(Date.now());
      showToast('Synced with your family cloud.', 'success');
    } catch {
      showToast('Could not reach cloud right now — using local copy.', 'warning');
    } finally {
      setIsSyncing(false);
    }
  }, [adultUser, isOnline, showToast]);

  // Automatic initial cloud pull once verified adult signs in
  useEffect(() => {
    if (adultUser?.emailVerified && isOnline && ready) {
      syncNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adultUser?.uid, adultUser?.emailVerified]);

  const activeChild = useMemo(() => {
    return (
      childrenProfiles.find((c) => c.childId === settings.activeChildId) ||
      childrenProfiles[0] || {
        childId: 'child_local_maya',
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        displayName: 'Explorer',
        avatarColor: '#E85D3F',
        avatarInitial: 'E',
        ageGroup: '9-11' as const,
        sharingEnabled: true,
        commentsEnabled: true,
        externalLinksEnabled: false,
        defaultExpirationDays: 3,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );
  }, [childrenProfiles, settings.activeChildId, familyId, adultUser]);

  const getAccessibilityPrefsForChild = useCallback(
    (childId: string): AccessibilityPreferences => {
      const existing = accessibilityPrefsMap[childId];
      if (existing) return existing;
      return createDefaultAccessibilityPreferences(
        childId,
        familyId,
        adultUser?.uid || 'local_adult',
      );
    },
    [accessibilityPrefsMap, familyId, adultUser?.uid],
  );

  const activeAccessibilityPrefs = useMemo(
    () => getAccessibilityPrefsForChild(activeChild.childId),
    [getAccessibilityPrefsForChild, activeChild.childId],
  );

  const readingLevel = useMemo(
    () => resolveEffectiveReadingLevel(activeAccessibilityPrefs),
    [activeAccessibilityPrefs],
  );

  const updateAccessibilityPrefs = useCallback(
    async (patch: Partial<AccessibilityPreferences>, targetChildId?: string) => {
      const cid = targetChildId || activeChild.childId;
      const base = getAccessibilityPrefsForChild(cid);
      const next: AccessibilityPreferences = {
        ...base,
        ...patch,
        childId: cid,
        familyId: base.familyId || familyId,
        ownerAdultUid: adultUser?.uid || base.ownerAdultUid || 'local_adult',
        updatedAtMs: Date.now(),
      };
      setAccessibilityPrefsMap((prev) => ({...prev, [cid]: next}));
      await localStore.saveAccessibilityPrefs(next);
      if (isVerifiedCloudReady && adultUser) {
        syncAccessibilityPrefsToCloud(next).catch(() => undefined);
      }
    },
    [activeChild.childId, getAccessibilityPrefsForChild, familyId, adultUser, isVerifiedCloudReady],
  );

  // Sync visual accessibility settings onto documentElement (instant, zero flicker)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.a11yFont = activeAccessibilityPrefs.dyslexiaFont;
    root.dataset.a11ySize = activeAccessibilityPrefs.fontSize;
    root.dataset.a11yLeading = activeAccessibilityPrefs.lineSpacing;
    root.dataset.a11yTracking = activeAccessibilityPrefs.letterSpacing;
    root.dataset.a11yContrast = activeAccessibilityPrefs.highContrast ? 'high' : 'normal';
    root.dataset.a11yMotion = activeAccessibilityPrefs.reducedMotion ? 'reduced' : 'normal';
  }, [activeAccessibilityPrefs]);

  // Separate child-facing notifications (never includes pending, declined, revoked, expired, or unapproved items!)
  const visibleChildNotifications = useMemo(() => {
    const nowMs = clockTick;
    return childNotifications
      .filter((n) => {
        if (isVerifiedCloudReady && n.ownerAdultUid !== adultUser?.uid) return false;
        if (n.recipientChildId && n.recipientChildId !== activeChild.childId) return false;

        if (n.type === 'video_shared' && n.shareId) {
          const share = sharedVideoShares.find((s) => s.shareId === n.shareId);
          if (share) {
            if (share.status !== 'approved') return false;
            const fr = friendRequests.find((f) => f.requestId === share.friendRequestId);
            if (fr && !isFriendshipActive(fr)) return false;
          }
          if (n.mediaId) {
            const media = curatedMedia.find((m) => m.mediaId === n.mediaId);
            if (media && !isCuratedMediaPlayableForChild(media)) return false;
          }
        }

        if (n.type === 'story_shared' && n.storyId) {
          const story = stories.find((s) => s.storyId === n.storyId);
          if (!story || story.creatorApprovalStatus !== 'approved' || story.expiresAtMs <= nowMs) {
            return false;
          }
          const deliv = storyDeliveries.find(
            (d) =>
              d.storyId === n.storyId &&
              (!isVerifiedCloudReady || d.recipientAdultUid === adultUser?.uid),
          );
          if (!deliv || deliv.status !== 'approved' || deliv.creatorRevoked || deliv.storyVersion !== story.version) {
            return false;
          }
          const fr = friendRequests.find((f) => f.requestId === deliv.friendRequestId);
          if (!fr || !isFriendshipActive(fr)) return false;
        }

        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [
    childNotifications,
    isVerifiedCloudReady,
    adultUser?.uid,
    activeChild.childId,
    sharedVideoShares,
    friendRequests,
    curatedMedia,
    stories,
    storyDeliveries,
    clockTick,
  ]);

  const unreadChildNotificationCount = useMemo(
    () => visibleChildNotifications.filter((n) => !n.read).length,
    [visibleChildNotifications],
  );

  // Pending friend-shared videos strictly for this household's adult account (local mode also lets single-device testers review!)
  const pendingIncomingVideoShares = useMemo(() => {
    return sharedVideoShares
      .filter((s) => s.status === 'pending')
      .filter((s) => {
        if (isVerifiedCloudReady && adultUser) {
          return s.recipientAdultUid === adultUser.uid;
        }
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [sharedVideoShares, isVerifiedCloudReady, adultUser]);

  // Active stories received and approved by BOTH households (with unexpired timer and active friendship!)
  const visibleReceivedStories = useMemo(() => {
    const nowMs = clockTick;
    return stories
      .filter((st) => st.creatorApprovalStatus === 'approved' && st.expiresAtMs > nowMs)
      .filter((st) => {
        const matchDelivery = storyDeliveries.find((d) => {
          if (d.storyId !== st.storyId) return false;
          if (d.status !== 'approved' || d.creatorRevoked) return false;
          if (d.storyVersion !== st.version) return false;
          if (d.expiresAtMs <= nowMs) return false;
          if (isVerifiedCloudReady && adultUser && d.recipientAdultUid !== adultUser.uid) {
            return false;
          }
          const fr = friendRequests.find((f) => f.requestId === d.friendRequestId);
          if (!fr || !isFriendshipActive(fr)) return false;
          return true;
        });
        return Boolean(matchDelivery);
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [stories, storyDeliveries, friendRequests, isVerifiedCloudReady, adultUser, clockTick]);

  // Active child's own stories (never exposes rejection/moderation status wording in child UI)
  const myOwnStories = useMemo(() => {
    const nowMs = clockTick;
    return stories
      .filter((st) => st.creatorChildId === activeChild.childId)
      .filter((st) => st.expiresAtMs > nowMs || st.keepPrivateCopy)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [stories, activeChild.childId, clockTick]);

  // Stage 1: Stories awaiting creator household approval
  const pendingCreatorStories = useMemo(() => {
    return stories
      .filter(
        (st) =>
          normalizeApprovalStatus(st.creatorApprovalStatus) === 'pending_approval' &&
          st.expiresAtMs > clockTick,
      )
      .filter((st) => !isVerifiedCloudReady || !adultUser || st.creatorAdultUid === adultUser.uid)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [stories, isVerifiedCloudReady, adultUser, clockTick]);

  // Stage 2: Incoming friend stories awaiting THIS household's independent approval
  const pendingIncomingStoryDeliveries = useMemo(() => {
    const nowMs = clockTick;
    return storyDeliveries
      .filter(
        (d) =>
          normalizeApprovalStatus(d.status) === 'pending_approval' &&
          !d.creatorRevoked &&
          d.expiresAtMs > nowMs,
      )
      .filter((d) => {
        if (isVerifiedCloudReady && adultUser && d.recipientAdultUid !== adultUser.uid) {
          return false;
        }
        const st = stories.find((s) => s.storyId === d.storyId);
        if (!st || st.creatorApprovalStatus !== 'approved' || st.expiresAtMs <= nowMs) return false;
        if (d.storyVersion !== st.version) return false;
        const fr = friendRequests.find((f) => f.requestId === d.friendRequestId);
        if (!fr || !isFriendshipActive(fr)) return false;
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [storyDeliveries, stories, friendRequests, isVerifiedCloudReady, adultUser, clockTick]);

  const pendingApprovalCount = useMemo(() => {
    const pendingPosts = sharedPosts.filter(
      (p) =>
        normalizeApprovalStatus(p.approvalStatus) === 'pending_approval' &&
        (!isVerifiedCloudReady || !adultUser || p.ownerAdultUid === adultUser.uid),
    ).length;
    const pendingLibraryMedia = curatedMedia.filter(
      (m) =>
        (m.approvalStatus || 'pending_approval') === 'pending_approval' &&
        (!isVerifiedCloudReady || !adultUser || m.ownerAdultUid === adultUser.uid),
    ).length;
    return (
      pendingPosts +
      pendingLibraryMedia +
      pendingCreatorStories.length +
      pendingIncomingVideoShares.length +
      pendingIncomingStoryDeliveries.length
    );
  }, [
    sharedPosts,
    curatedMedia,
    pendingCreatorStories.length,
    pendingIncomingVideoShares.length,
    pendingIncomingStoryDeliveries.length,
    isVerifiedCloudReady,
    adultUser,
  ]);

  const openCreateStory = useCallback(() => {
    setEditingStory(null);
    setCreateInitialMode('story');
    setSection('create');
  }, []);

  const openStoryById = useCallback(
    (storyId: string, isAdultPreview = false): boolean => {
      const st = stories.find((s) => s.storyId === storyId);
      if (!st) {
        showToast('That story is no longer available.');
        return false;
      }
      if (isAdultPreview) {
        const ownsAsCreator = !isVerifiedCloudReady || st.creatorAdultUid === adultUser?.uid;
        const hasDelivery = storyDeliveries.some(
          (d) => d.storyId === storyId && (!isVerifiedCloudReady || d.recipientAdultUid === adultUser?.uid),
        );
        if (ownsAsCreator || hasDelivery) {
          setActiveViewerStory({story: st, isAdultPreview: true});
          return true;
        }
        showToast('You do not have permission to preview this story.', 'warning');
        return false;
      }
      // Child access: allow if own story OR strictly passes Stage 1 + Stage 2 + unexpired + active friendship!
      const isOwn = st.creatorChildId === activeChild.childId;
      const isApprovedReceived = visibleReceivedStories.some((vs) => vs.storyId === storyId);
      if (isOwn || isApprovedReceived) {
        setActiveViewerStory({story: st, isAdultPreview: false});
        return true;
      }
      showToast('That story is not available right now.');
      return false;
    },
    [
      stories,
      storyDeliveries,
      isVerifiedCloudReady,
      adultUser?.uid,
      activeChild.childId,
      visibleReceivedStories,
      showToast,
    ],
  );

  // Guard direct URL deep links (?watch=<mediaId>, ?share=<shareId>, or ?story=<storyId>) so children can never bypass household approval
  useEffect(() => {
    if (!ready || !pendingDeepLink) return;
    const {mediaId, shareId, storyId} = pendingDeepLink;
    setPendingDeepLink(null);

    if (storyId) {
      if (!openStoryById(storyId, false)) {
        setSection('friends');
      }
      return;
    }

    if (shareId) {
      const share = sharedVideoShares.find((s) => s.shareId === shareId);
      const householdOwns = !isVerifiedCloudReady || share?.recipientAdultUid === adultUser?.uid;
      const friendActive =
        !share ||
        !friendRequests.some((f) => f.requestId === share.friendRequestId) ||
        friendRequests.some((f) => f.requestId === share.friendRequestId && isFriendshipActive(f));
      if (share && share.status === 'approved' && householdOwns && friendActive && share.approvedMediaId) {
        const media = curatedMedia.find(
          (m) => m.mediaId === share.approvedMediaId && isCuratedMediaPlayableForChild(m),
        );
        if (media) {
          setActivePlayerMedia(media);
          return;
        }
      }
      setSection('for-you');
      showToast('That video is not available in your feed right now.');
      return;
    }

    if (mediaId) {
      const media = curatedMedia.find(
        (m) => m.mediaId === mediaId && isCuratedMediaPlayableForChild(m),
      );
      if (media) {
        setActivePlayerMedia(media);
      } else {
        setSection('for-you');
        showToast('That video is not available in your feed right now.');
      }
    }
  }, [ready, pendingDeepLink, sharedVideoShares, curatedMedia, friendRequests, isVerifiedCloudReady, adultUser, openStoryById, showToast]);

  const mediaBlobUrlCacheRef = React.useRef<
    Map<string, {blob: Blob; videoUrl: string; posterUrl?: string}>
  >(new Map());
  const mediaBlobUrls = useMemo(() => {
    const cache = mediaBlobUrlCacheRef.current;
    const nextMap: Record<string, {videoUrl: string; posterUrl?: string}> = {};
    const activeIds = new Set<string>();
    for (const entry of mediaBlobs) {
      activeIds.add(entry.mediaId);
      const existing = cache.get(entry.mediaId);
      if (existing && existing.blob === entry.blob) {
        nextMap[entry.mediaId] = {
          videoUrl: existing.videoUrl,
          posterUrl: entry.posterDataUrl || existing.posterUrl,
        };
      } else {
        if (existing) {
          URL.revokeObjectURL(existing.videoUrl);
        }
        const videoUrl = URL.createObjectURL(entry.blob);
        cache.set(entry.mediaId, {
          blob: entry.blob,
          videoUrl,
          posterUrl: entry.posterDataUrl,
        });
        nextMap[entry.mediaId] = {
          videoUrl,
          posterUrl: entry.posterDataUrl,
        };
      }
    }
    for (const [id, cached] of cache.entries()) {
      if (!activeIds.has(id)) {
        URL.revokeObjectURL(cached.videoUrl);
        cache.delete(id);
      }
    }
    return nextMap;
  }, [mediaBlobs]);

  useEffect(() => {
    const cache = mediaBlobUrlCacheRef.current;
    return () => {
      cache.forEach((v) => URL.revokeObjectURL(v.videoUrl));
      cache.clear();
    };
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<HouseholdSettings>) => {
      const next: HouseholdSettings = {...settings, ...patch, updatedAtMs: Date.now()};
      setSettings(next);
      await localStore.saveSettings(next);
      if (patch.theme) {
        if (patch.theme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
      }
      if (
        isVerifiedCloudReady &&
        adultUser &&
        (patch.dailyTimeLimitMinutes !== undefined ||
          patch.quietHoursEnabled !== undefined ||
          patch.quietHoursStart !== undefined ||
          patch.quietHoursEnd !== undefined)
      ) {
        syncModerationPolicyToCloud(
          adultUser.uid,
          next.moderationPolicy || moderationPolicy,
          next.notificationPrefs || notificationPrefs,
          {
            dailyTimeLimitMinutes: next.dailyTimeLimitMinutes,
            quietHoursEnabled: next.quietHoursEnabled,
            quietHoursStart: next.quietHoursStart,
            quietHoursEnd: next.quietHoursEnd,
          },
        ).catch(() => undefined);
      }
    },
    [settings, isVerifiedCloudReady, adultUser, moderationPolicy, notificationPrefs],
  );

  // Screen-Time & Quiet-Hours computations
  const todayDateKey = getLocalDateKey(new Date(clockTick));
  const dailyUsedSeconds = screenTime.dateKey === todayDateKey ? screenTime.usedSeconds : 0;
  const bonusMinutes = screenTime.dateKey === todayDateKey ? screenTime.bonusMinutes : 0;
  const dailyUsedMinutes = Math.floor(dailyUsedSeconds / 60);
  const dailyLimitMinutes = Math.max(0, Number(settings.dailyTimeLimitMinutes || 0));
  const effectiveDailyLimitMinutes = dailyLimitMinutes > 0 ? dailyLimitMinutes + bonusMinutes : 0;
  const remainingPlaygroundMinutes =
    effectiveDailyLimitMinutes > 0
      ? Math.max(0, Math.ceil((effectiveDailyLimitMinutes * 60 - dailyUsedSeconds) / 60))
      : null;
  const isDailyLimitReached =
    effectiveDailyLimitMinutes > 0 && dailyUsedSeconds >= effectiveDailyLimitMinutes * 60;
  const isQuietHoursActive =
    Boolean(settings.quietHoursEnabled) &&
    isWithinQuietHours(settings.quietHoursStart || '20:00', settings.quietHoursEnd || '07:00', new Date(clockTick)) &&
    screenTime.quietOverrideDate !== todayDateKey;
  const playgroundLockReason: 'daily-limit' | 'quiet-hours' | null = isQuietHoursActive
    ? 'quiet-hours'
    : isDailyLimitReached
      ? 'daily-limit'
      : null;

  // Keep quiet-hours schedule accurate on the minute
  useEffect(() => {
    const id = window.setInterval(() => setClockTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Active usage second counter while child is actively using Playground
  useEffect(() => {
    if (!ready || mode !== 'playground' || section === 'adult-section' || adultUnlocked || playgroundLockReason) {
      return;
    }
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const nowKey = getLocalDateKey();
      setScreenTime((prev) => {
        const next: ScreenTimeUsageState =
          prev.dateKey === nowKey
            ? {...prev, usedSeconds: prev.usedSeconds + 1}
            : {dateKey: nowKey, usedSeconds: 1, bonusMinutes: 0, quietOverrideDate: ''};
        if (next.usedSeconds % 5 === 0) saveScreenTimeUsage(next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [ready, mode, section, adultUnlocked, playgroundLockReason]);

  // Immediately stop any active media modal when playground locks
  useEffect(() => {
    if (playgroundLockReason && activePlayerMedia) {
      setActivePlayerMedia(null);
    }
  }, [playgroundLockReason, activePlayerMedia]);

  const hasAdultPassword = Boolean(
    (settings.adultPasswordHash && settings.adultPasswordSalt) ||
      (settings.adultPasscodeHash && settings.adultPasscodeSalt),
  );

  const verifyAdultPasswordAction = useCallback(
    async (password: string): Promise<boolean> => {
      if (!hasAdultPassword) return false;
      const {valid, needsMigration} = await verifyStoredAdultPassword(password, settings);
      if (valid && needsMigration) {
        try {
          const {hash, salt} = await hashAdultPassword(password);
          await updateSettings({
            adultPasswordHash: hash,
            adultPasswordSalt: salt,
            adultPasscodeHash: undefined,
            adultPasscodeSalt: undefined,
          });
        } catch {
          // Non-fatal if migration save fails transiently
        }
      }
      return valid;
    },
    [hasAdultPassword, settings, updateSettings],
  );

  const syncScreenTimeToCloud = useCallback(
    (nextUsage: ScreenTimeUsageState) => {
      if (!isVerifiedCloudReady || !adultUser) return;
      syncModerationPolicyToCloud(adultUser.uid, moderationPolicy, notificationPrefs, {
        dailyTimeLimitMinutes: settings.dailyTimeLimitMinutes,
        quietHoursEnabled: settings.quietHoursEnabled,
        quietHoursStart: settings.quietHoursStart,
        quietHoursEnd: settings.quietHoursEnd,
        screenTimeDateKey: nextUsage.dateKey,
        screenTimeUsedSeconds: nextUsage.usedSeconds,
        screenTimeBonusMinutes: nextUsage.bonusMinutes,
        screenTimeQuietOverrideDate: nextUsage.quietOverrideDate,
      }).catch(() => undefined);
    },
    [
      isVerifiedCloudReady,
      adultUser,
      moderationPolicy,
      notificationPrefs,
      settings.dailyTimeLimitMinutes,
      settings.quietHoursEnabled,
      settings.quietHoursStart,
      settings.quietHoursEnd,
    ],
  );

  // Periodically persist screen-time usage to cloud while verified (at most once per 60s)
  useEffect(() => {
    if (!isVerifiedCloudReady || !adultUser || !ready) return;
    if (dailyLimitMinutes <= 0 && !settings.quietHoursEnabled) return;
    const id = window.setInterval(() => {
      syncScreenTimeToCloud(loadScreenTimeUsage());
    }, 60000);
    return () => window.clearInterval(id);
  }, [isVerifiedCloudReady, adultUser, ready, dailyLimitMinutes, settings.quietHoursEnabled, syncScreenTimeToCloud]);

  const grantExtraPlaygroundMinutes = useCallback(
    async (minutes: number, password?: string): Promise<boolean> => {
      if (!adultUnlocked) {
        if (!hasAdultPassword || !password) return false;
        const ok = await verifyAdultPasswordAction(password);
        if (!ok) return false;
      }
      const nowKey = getLocalDateKey();
      let computed: ScreenTimeUsageState = {
        dateKey: nowKey,
        usedSeconds: 0,
        bonusMinutes: Math.max(1, minutes),
        quietOverrideDate: '',
      };
      setScreenTime((prev) => {
        const base =
          prev.dateKey === nowKey
            ? prev
            : {dateKey: nowKey, usedSeconds: 0, bonusMinutes: 0, quietOverrideDate: ''};
        const next = {...base, bonusMinutes: base.bonusMinutes + Math.max(1, minutes)};
        computed = next;
        saveScreenTimeUsage(next);
        return next;
      });
      syncScreenTimeToCloud(computed);
      showToast(`Added +${minutes} extra minutes for today.`, 'success');
      return true;
    },
    [adultUnlocked, hasAdultPassword, verifyAdultPasswordAction, syncScreenTimeToCloud, showToast],
  );

  const overrideQuietHoursForToday = useCallback(
    async (password?: string): Promise<boolean> => {
      if (!adultUnlocked) {
        if (!hasAdultPassword || !password) return false;
        const ok = await verifyAdultPasswordAction(password);
        if (!ok) return false;
      }
      const nowKey = getLocalDateKey();
      let computed: ScreenTimeUsageState = {
        dateKey: nowKey,
        usedSeconds: 0,
        bonusMinutes: 0,
        quietOverrideDate: nowKey,
      };
      setScreenTime((prev) => {
        const base =
          prev.dateKey === nowKey
            ? prev
            : {dateKey: nowKey, usedSeconds: 0, bonusMinutes: 0, quietOverrideDate: ''};
        const next = {...base, quietOverrideDate: nowKey};
        computed = next;
        saveScreenTimeUsage(next);
        return next;
      });
      syncScreenTimeToCloud(computed);
      showToast('Quiet hours paused for today.', 'success');
      return true;
    },
    [adultUnlocked, hasAdultPassword, verifyAdultPasswordAction, syncScreenTimeToCloud, showToast],
  );

  const resetDailyPlaygroundTime = useCallback(() => {
    const next: ScreenTimeUsageState = {
      dateKey: getLocalDateKey(),
      usedSeconds: 0,
      bonusMinutes: 0,
      quietOverrideDate: '',
    };
    setScreenTime(next);
    saveScreenTimeUsage(next);
    syncScreenTimeToCloud(next);
    showToast('Reset today’s playground timer.');
  }, [syncScreenTimeToCloud, showToast]);

  const setupAdultPassword = useCallback(
    async (password: string) => {
      const check = validateAdultPasswordStrength(password);
      if (!check.valid) {
        throw new Error(check.message || 'Password does not meet security requirements.');
      }
      const {hash, salt} = await hashAdultPassword(password);
      await updateSettings({
        adultPasswordHash: hash,
        adultPasswordSalt: salt,
        adultPasscodeHash: undefined,
        adultPasscodeSalt: undefined,
      });
      setAdultUnlocked(true);
      await recordAudit('policy', 'Configured adult password protection.');
      showToast('Adult password saved securely on this device.', 'success');
    },
    [updateSettings, recordAudit, showToast],
  );

  const changeAdultPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (hasAdultPassword) {
        const validCurrent = await verifyAdultPasswordAction(currentPassword);
        if (!validCurrent) {
          throw new Error('Current adult password is incorrect.');
        }
      }
      const check = validateAdultPasswordStrength(newPassword);
      if (!check.valid) {
        throw new Error(check.message || 'New password does not meet security requirements.');
      }
      const {hash, salt} = await hashAdultPassword(newPassword);
      await updateSettings({
        adultPasswordHash: hash,
        adultPasswordSalt: salt,
        adultPasscodeHash: undefined,
        adultPasscodeSalt: undefined,
      });
      setAdultUnlocked(true);
      await recordAudit('policy', 'Updated adult password.');
      showToast('Adult password updated.', 'success');
    },
    [hasAdultPassword, verifyAdultPasswordAction, updateSettings, recordAudit, showToast],
  );

  const unlockWithPassword = useCallback(
    async (password: string): Promise<boolean> => {
      const ok = await verifyAdultPasswordAction(password);
      if (ok) {
        setAdultUnlocked(true);
        showToast('Adult section unlocked for this session.', 'success');
      }
      return ok;
    },
    [verifyAdultPasswordAction, showToast],
  );

  const lockAdultSession = useCallback(() => {
    setAdultUnlocked(false);
    showToast('Adult section locked.');
  }, [showToast]);

  const signInAdult = useCallback(async () => {
    try {
      await signInAdultWithGoogle();
      if (!hasAdultPassword) {
        setAdultUnlocked(true);
      }
      showToast('Signed in as adult guardian.', 'success');
    } catch {
      showToast('Sign-in was cancelled or unavailable.', 'warning');
    }
  }, [hasAdultPassword, showToast]);

  const signUpAdultEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      await signUpAdultWithEmail(email, password, displayName);
      if (!hasAdultPassword) {
        setAdultUnlocked(true);
      }
      showToast('Account created! Check your inbox to verify your email for cloud sync.', 'success');
    },
    [hasAdultPassword, showToast],
  );

  const signInAdultEmail = useCallback(
    async (email: string, password: string) => {
      const user = await signInAdultWithEmail(email, password);
      if (!hasAdultPassword) {
        setAdultUnlocked(true);
      }
      showToast(
        user.emailVerified
          ? 'Signed in as supervising adult.'
          : 'Signed in. Verify your email to enable cloud sync.',
        user.emailVerified ? 'success' : 'warning',
      );
    },
    [hasAdultPassword, showToast],
  );

  const resendVerificationEmail = useCallback(async () => {
    await resendAdultEmailVerification();
    showToast('Verification email sent. Check your inbox and spam folder.', 'success');
  }, [showToast]);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    const refreshed = await refreshAdultAuthUser();
    if (!refreshed) return false;
    setAdultUser({...refreshed} as User);
    if (refreshed.emailVerified) {
      try {
        const fid = await ensureAdultAccount(refreshed);
        setFamilyId(fid);
      } catch {
        // Fallback keeps local state working
      }
      showToast('Email verified! Cloud sync is now active.', 'success');
      return true;
    }
    showToast('Email not verified yet. Click the link in your inbox and retry.', 'warning');
    return false;
  }, [showToast]);

  const signOutAdultAccount = useCallback(async () => {
    await signOutAdult();
    setAdultUnlocked(false);
    showToast('Signed out of adult cloud account.');
  }, [showToast]);

  const addChildProfile = useCallback(
    async (name: string, ageGroup: ChildProfile['ageGroup'], color: string) => {
      const cleanName = name.trim().slice(0, 40);
      if (!cleanName) return;
      const child: ChildProfile = {
        childId: makeSafeId('child'),
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        displayName: cleanName,
        avatarColor: color,
        avatarInitial: cleanName[0].toUpperCase(),
        ageGroup,
        sharingEnabled: true,
        commentsEnabled: true,
        externalLinksEnabled: false,
        defaultExpirationDays: settings.defaultExpirationDays,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await localStore.saveChild(child);
      setChildrenProfiles((prev) => [...prev, child]);
      await recordAudit('policy', `Added child profile "${cleanName}" (${ageGroup}).`);
      if (isVerifiedCloudReady) {
        syncChildToCloud(child).catch(() => undefined);
      }
      showToast(`${cleanName} added to your family.`, 'success');
    },
    [familyId, adultUser, isVerifiedCloudReady, settings.defaultExpirationDays, recordAudit, showToast],
  );

  const updateChildProfile = useCallback(
    async (childId: string, patch: Partial<ChildProfile>) => {
      const target = childrenProfiles.find((c) => c.childId === childId);
      if (!target) return;
      const updated: ChildProfile = {
        ...target,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      await localStore.saveChild(updated);
      setChildrenProfiles((prev) => prev.map((c) => (c.childId === childId ? updated : c)));
      await recordAudit('policy', `Updated permissions for ${updated.displayName}.`);
      if (isVerifiedCloudReady) {
        syncChildToCloud(updated).catch(() => undefined);
      }
    },
    [childrenProfiles, isVerifiedCloudReady, recordAudit],
  );

  const deleteChildProfile = useCallback(
    async (childId: string) => {
      if (!adultUnlocked) {
        showToast('Unlock Adult Controls to remove a child profile.', 'warning');
        return;
      }
      if (childrenProfiles.length <= 1) {
        showToast('Keep at least one child profile, or use Delete All Household Data below.', 'warning');
        return;
      }
      const target = childrenProfiles.find((c) => c.childId === childId);
      if (!target) return;
      const remaining = childrenProfiles.filter((c) => c.childId !== childId);
      await localStore.deleteChild(childId);
      setChildrenProfiles(remaining);
      setAccessibilityPrefsMap((prev) => {
        const next = {...prev};
        delete next[childId];
        return next;
      });
      if (settings.activeChildId === childId && remaining[0]) {
        await updateSettings({activeChildId: remaining[0].childId});
      }
      if (isVerifiedCloudReady) {
        await deleteCloudChild(childId).catch(() => undefined);
      }
      await recordAudit('policy', `Deleted child profile "${target.displayName}".`);
      showToast(`Removed profile for ${target.displayName}.`, 'success');
    },
    [
      adultUnlocked,
      childrenProfiles,
      settings.activeChildId,
      updateSettings,
      isVerifiedCloudReady,
      recordAudit,
      showToast,
    ],
  );

  const deleteHouseholdAccountAndData = useCallback(
    async (currentPassword: string): Promise<{authDeleted: boolean; message: string}> => {
      if (hasAdultPassword) {
        const ok = await verifyAdultPasswordAction(currentPassword);
        if (!ok) {
          throw new Error('Incorrect adult password.');
        }
      }
      if (isVerifiedCloudReady && adultUser) {
        await deleteAllCloudHouseholdData(adultUser.uid, familyId);
      }
      await wipeAllLocalPlaygroundData();
      let authDeleted = true;
      let message = 'All household profiles, creations, media, and cloud records have been permanently deleted.';
      if (adultUser) {
        try {
          await deleteAdultAuthAccount();
        } catch (err) {
          authDeleted = false;
          const errMsg = err instanceof Error ? err.message : '';
          if (errMsg.includes('requires-recent-login')) {
            message =
              'All household data and cloud records were deleted. Sign back in once if you also wish to delete your login credential.';
          }
          await signOutAdult().catch(() => undefined);
        }
      }
      setAdultUnlocked(false);
      setAdultPreviewMedia(null);
      setActivePlayerMedia(null);
      setMode('playground');
      setSection('for-you');
      const fresh = await initializeLocalData();
      setSettings(fresh.settings);
      setChildrenProfiles(fresh.children);
      setCreations(fresh.creations);
      setSharedPosts(fresh.sharedPosts);
      setComments(fresh.comments);
      setApprovedSites(fresh.approvedSites);
      setFriendRequests(fresh.friendRequests);
      setInvitations(fresh.invitations);
      setActivity(fresh.activity);
      setAuditEvents(fresh.auditEvents);
      setCuratedMedia(fresh.curatedMedia);
      setMediaBlobs(fresh.mediaBlobs);
      setMediaComments(fresh.mediaComments);
      setAdultNotifications(fresh.adultNotifications);
      setSharedVideoShares(fresh.sharedVideoShares);
      setChildNotifications(fresh.childNotifications);
      setStories(fresh.stories);
      setStoryDeliveries(fresh.storyDeliveries);
      setApprovalHistory(fresh.approvalHistory);
      setBlockedAccounts(fresh.blockedAccounts);
      setAccessibilityPrefsMap(
        Object.fromEntries(fresh.accessibilityPreferences.map((p) => [p.childId, p])),
      );
      setScreenTime(loadScreenTimeUsage());
      showToast(message, authDeleted ? 'success' : 'warning');
      return {authDeleted, message};
    },
    [
      hasAdultPassword,
      verifyAdultPasswordAction,
      isVerifiedCloudReady,
      adultUser,
      familyId,
      showToast,
    ],
  );

  const shareCreationCopy = useCallback(
    async (creationId: string, expirationDays?: number) => {
      const orig = creations.find((c) => c.id === creationId);
      if (!orig) return;
      const days = Math.min(
        14,
        Math.max(1, expirationDays ?? activeChild.defaultExpirationDays ?? settings.defaultExpirationDays),
      );
      const now = Date.now();
      const postId = makeSafeId('post');
      // Mandatory parental approval: NEVER publish immediately regardless of any client setting.
      const approvalStatus = 'pending_approval' as const;
      const expiresAtMs = now + days * 24 * 60 * 60 * 1000;

      const approvedFriendAdultUids = friendRequests
        .filter((fr) => isFriendshipActive(fr))
        .flatMap((fr) => [fr.requesterAdultUid, fr.recipientAdultUid]);
      const allowedSet = Array.from(
        new Set([adultUser?.uid || 'local_adult', ...approvedFriendAdultUids]),
      ).slice(0, 20);

      const post: SharedPost = {
        postId,
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        authorChildId: orig.authorChildId,
        authorName: orig.authorName,
        authorAvatarColor: orig.authorAvatarColor,
        title: orig.title,
        caption: orig.caption,
        mediaType: orig.mediaType,
        copyKind: 'temporary_shared',
        approvalStatus,
        expiresAtMs,
        isKeepsake: false,
        accentTheme: orig.accentTheme,
        likesCount: 0,
        commentsCount: 0,
        allowedAdultUids: allowedSet,
        reviewerNote: '',
        reviewedByAdultUid: '',
        reviewedByAdultName: '',
        reviewedAtMs: 0,
        version: 1,
        createdAtMs: now,
        linkedOriginalId: orig.id,
        previewBlobUrl: orig.blob ? URL.createObjectURL(orig.blob) : undefined,
      };

      await localStore.saveSharedPost(post);
      setSharedPosts((prev) => [post, ...prev]);
      const updatedOrig: LocalCreation = {
        ...orig,
        syncedPostId: postId,
        approvalStatus,
        reviewerNote: '',
      };
      await localStore.saveCreation(updatedOrig);
      setCreations((prev) => prev.map((c) => (c.id === orig.id ? updatedOrig : c)));

      const adultNotif: AdultNotification = {
        notificationId: makeSafeId('notif'),
        ownerAdultUid: adultUser?.uid || 'local_adult',
        familyId,
        type: 'content_pending_approval',
        childId: orig.authorChildId,
        childNickname: orig.authorName.slice(0, 40),
        mediaId: postId,
        mediaTitle: orig.title.slice(0, 140),
        commentId: postId,
        commentText: `${orig.authorName} submitted a ${orig.mediaType} "${orig.title}" for grown-up approval before publishing.`,
        moderationReason: 'Mandatory parental approval is required for all child-generated content.',
        read: false,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await localStore.saveAdultNotification(adultNotif);
      setAdultNotifications((prev) => [adultNotif, ...prev]);
      if (isVerifiedCloudReady && adultUser) {
        syncAdultNotificationToCloud(adultNotif).catch(() => undefined);
      }

      await recordApprovalHistory({
        contentType: 'post',
        contentId: postId,
        contentTitle: orig.title,
        contentFormat: orig.mediaType,
        childId: orig.authorChildId,
        childName: orig.authorName,
        action: 'submitted',
        version: 1,
        note: `Submitted for grown-up approval (${days}-day copy).`,
      });
      await recordActivity(
        'share',
        `"${orig.title}" is waiting for grown-up approval before sharing.`,
      );
      await recordAudit(
        'sharing',
        `Submitted ${orig.mediaType} "${orig.title}" by ${orig.authorName} for mandatory parental approval.`,
        orig.authorName,
      );

      if (adultUser && isOnline) {
        try {
          await syncSharedPostToCloud(post);
          const synced = {...post, isCloudSynced: true};
          await localStore.saveSharedPost(synced);
          setSharedPosts((prev) => prev.map((p) => (p.postId === postId ? synced : p)));
        } catch {
          showToast('Saved locally. Cloud sync will retry when online.', 'warning');
        }
      }
      showToast('Sent! Waiting for grown-up approval before friends can see it.', 'success');
    },
    [
      creations,
      activeChild.defaultExpirationDays,
      settings.defaultExpirationDays,
      friendRequests,
      adultUser,
      familyId,
      isOnline,
      isVerifiedCloudReady,
      recordApprovalHistory,
      recordActivity,
      recordAudit,
      showToast,
    ],
  );

  const saveNewCreation = useCallback(
    async (input: {
      title: string;
      caption: string;
      mediaType: MediaType;
      blob?: Blob;
      mimeType?: string;
      durationSec?: number;
      accentTheme: string;
      shareImmediately?: boolean;
      textContent?: string;
      bgColor?: string;
      textColor?: string;
    }): Promise<LocalCreation> => {
      const now = Date.now();
      const creation: LocalCreation = {
        id: makeSafeId('orig'),
        title: input.title.trim().slice(0, 120) || 'Untitled Creation',
        caption: input.caption.trim().slice(0, 500),
        mediaType: input.mediaType,
        copyKind: 'original',
        blob: input.blob,
        mimeType: input.mimeType,
        durationSec: input.durationSec,
        accentTheme: input.accentTheme,
        authorChildId: activeChild.childId,
        authorName: activeChild.displayName,
        authorAvatarColor: activeChild.avatarColor,
        isKeepsake: false,
        createdAtMs: now,
        // Fail closed: private originals start as pending_approval until reviewed
        approvalStatus: 'pending_approval',
        textContent: input.textContent,
        bgColor: input.bgColor,
        textColor: input.textColor,
      };
      await localStore.saveCreation(creation);
      setCreations((prev) => [creation, ...prev]);
      const est = await getStorageEstimate();
      setStorageEstimate(est);

      if (input.shareImmediately) {
        const days = Math.min(14, Math.max(1, activeChild.defaultExpirationDays || settings.defaultExpirationDays));
        const postId = makeSafeId('post');
        const approvedFriendAdultUids = friendRequests
          .filter((fr) => isFriendshipActive(fr))
          .flatMap((fr) => [fr.requesterAdultUid, fr.recipientAdultUid]);
        const allowedSet = Array.from(
          new Set([adultUser?.uid || 'local_adult', ...approvedFriendAdultUids]),
        ).slice(0, 20);

        const post: SharedPost = {
          postId,
          familyId,
          ownerAdultUid: adultUser?.uid || 'local_adult',
          authorChildId: creation.authorChildId,
          authorName: creation.authorName,
          authorAvatarColor: creation.authorAvatarColor,
          title: creation.title,
          caption: creation.caption,
          mediaType: creation.mediaType,
          copyKind: 'temporary_shared',
          // Mandatory parental approval: ALWAYS pending_approval on submission
          approvalStatus: 'pending_approval',
          expiresAtMs: now + days * 24 * 60 * 60 * 1000,
          isKeepsake: false,
          accentTheme: creation.accentTheme,
          likesCount: 0,
          commentsCount: 0,
          allowedAdultUids: allowedSet,
          reviewerNote: '',
          reviewedByAdultUid: '',
          reviewedByAdultName: '',
          reviewedAtMs: 0,
          version: 1,
          createdAtMs: now,
          linkedOriginalId: creation.id,
          previewBlobUrl: creation.blob ? URL.createObjectURL(creation.blob) : undefined,
        };
        await localStore.saveSharedPost(post);
        setSharedPosts((prev) => [post, ...prev]);
        const linkedCreation: LocalCreation = {...creation, syncedPostId: postId};
        await localStore.saveCreation(linkedCreation);
        setCreations((prev) => prev.map((c) => (c.id === creation.id ? linkedCreation : c)));

        const adultNotif: AdultNotification = {
          notificationId: makeSafeId('notif'),
          ownerAdultUid: adultUser?.uid || 'local_adult',
          familyId,
          type: 'content_pending_approval',
          childId: creation.authorChildId,
          childNickname: creation.authorName.slice(0, 40),
          mediaId: postId,
          mediaTitle: creation.title.slice(0, 140),
          commentId: postId,
          commentText: `${creation.authorName} submitted a ${creation.mediaType} "${creation.title}" for grown-up approval before publishing.`,
          moderationReason: 'Mandatory parental approval is required for all child-generated content.',
          read: false,
          createdAtMs: now,
          updatedAtMs: now,
        };
        await localStore.saveAdultNotification(adultNotif);
        setAdultNotifications((prev) => [adultNotif, ...prev]);
        if (isVerifiedCloudReady && adultUser) {
          syncAdultNotificationToCloud(adultNotif).catch(() => undefined);
          syncSharedPostToCloud(post)
            .then(async () => {
              const synced = {...post, isCloudSynced: true};
              await localStore.saveSharedPost(synced);
              setSharedPosts((prev) => prev.map((p) => (p.postId === postId ? synced : p)));
            })
            .catch(() => undefined);
        }
        await recordApprovalHistory({
          contentType: 'post',
          contentId: postId,
          contentTitle: creation.title,
          contentFormat: creation.mediaType,
          childId: creation.authorChildId,
          childName: creation.authorName,
          action: 'submitted',
          version: 1,
          note: `Submitted for grown-up approval (${days}-day copy).`,
        });
        await recordActivity(
          'share',
          `"${creation.title}" is waiting for grown-up approval.`,
        );
        await recordAudit(
          'sharing',
          `Submitted ${creation.mediaType} "${creation.title}" by ${creation.authorName} for mandatory parental approval.`,
          creation.authorName,
        );
        showToast('Sent! Waiting for grown-up approval before friends can see it.', 'success');
      } else {
        showToast('Saved privately in My Space!', 'success');
      }

      return creation;
    },
    [
      activeChild,
      settings.defaultExpirationDays,
      friendRequests,
      familyId,
      adultUser,
      isVerifiedCloudReady,
      recordApprovalHistory,
      recordActivity,
      recordAudit,
      showToast,
    ],
  );

  const toggleCreationKeepsake = useCallback(
    async (creationId: string) => {
      const target = creations.find((c) => c.id === creationId);
      if (!target) return;
      const next: LocalCreation = {
        ...target,
        isKeepsake: !target.isKeepsake,
        copyKind: !target.isKeepsake ? 'keepsake' : 'original',
      };
      await localStore.saveCreation(next);
      setCreations((prev) => prev.map((c) => (c.id === creationId ? next : c)));
      if (next.isKeepsake) {
        await recordActivity('keepsake', `Saved "${next.title}" to Keepsakes.`);
      }
      showToast(next.isKeepsake ? 'Saved to Keepsakes!' : 'Moved back to Originals.');
    },
    [creations, recordActivity, showToast],
  );

  const deleteLocalCreation = useCallback(
    async (creationId: string) => {
      await localStore.deleteCreation(creationId);
      setCreations((prev) => prev.filter((c) => c.id !== creationId));
      const est = await getStorageEstimate();
      setStorageEstimate(est);
      showToast('Removed local original from this device.');
    },
    [showToast],
  );

  const dispatchChildNotification = useCallback(
    async (input: {
      recipientChildId?: string;
      type: ChildNotification['type'];
      actorNickname: string;
      actorAvatarColor?: string;
      title: string;
      message: string;
      mediaId?: string;
      postId?: string;
      shareId?: string;
      storyId?: string;
      dedupeKey: string;
    }) => {
      const cleanDedupe = input.dedupeKey.slice(0, 180);
      const existsAlready = childNotifications.some((n) => n.dedupeKey === cleanDedupe);
      if (existsAlready) return;

      const now = Date.now();
      const notif: ChildNotification = {
        notificationId: makeSafeId('cnotif'),
        ownerAdultUid: adultUser?.uid || 'local_adult',
        familyId,
        recipientChildId: (input.recipientChildId || '').slice(0, 128),
        type: input.type,
        actorNickname: input.actorNickname.trim().split(' ')[0].slice(0, 40) || 'Friend',
        actorAvatarColor: (input.actorAvatarColor || '#0D9488').slice(0, 20),
        title: input.title.slice(0, 140),
        message: input.message.slice(0, 220),
        mediaId: (input.mediaId || '').slice(0, 128),
        postId: (input.postId || '').slice(0, 128),
        shareId: (input.shareId || '').slice(0, 128),
        storyId: (input.storyId || '').slice(0, 128),
        dedupeKey: cleanDedupe,
        read: false,
        createdAtMs: now,
        updatedAtMs: now,
      };

      await localStore.saveChildNotification(notif);
      setChildNotifications((prev) => {
        if (prev.some((p) => p.dedupeKey === cleanDedupe)) return prev;
        return [notif, ...prev];
      });
      if (isVerifiedCloudReady && adultUser) {
        syncChildNotificationToCloud(notif).catch(() => undefined);
      }
    },
    [childNotifications, adultUser, familyId, isVerifiedCloudReady],
  );

  const toggleLikePost = useCallback(
    async (postId: string) => {
      const target = sharedPosts.find((p) => p.postId === postId);
      if (!target) return;
      const nextLiked = !target.likedByMe;
      const actorFirst = activeChild.displayName.split(' ')[0] || 'Friend';
      const updated: SharedPost = {
        ...target,
        likedByMe: nextLiked,
        likesCount: Math.max(0, target.likesCount + (nextLiked ? 1 : -1)),
      };
      await localStore.saveSharedPost(updated);
      setSharedPosts((prev) => prev.map((p) => (p.postId === postId ? updated : p)));
      if (isVerifiedCloudReady && adultUser && target.isCloudSynced) {
        toggleCloudPostLike(postId, adultUser.uid, actorFirst, nextLiked).catch(() => undefined);
      }
      if (nextLiked) {
        await recordActivity('like', `You liked "${target.title}".`);
        if (target.authorChildId && target.authorChildId !== activeChild.childId) {
          await dispatchChildNotification({
            recipientChildId: target.authorChildId,
            type: 'video_liked',
            actorNickname: actorFirst,
            actorAvatarColor: activeChild.avatarColor,
            title: target.title,
            message: `${actorFirst} liked your video!`,
            postId: target.postId,
            dedupeKey: `like_${target.postId}_${activeChild.childId}`,
          });
        }
      }
    },
    [
      sharedPosts,
      activeChild,
      isVerifiedCloudReady,
      adultUser,
      recordActivity,
      dispatchChildNotification,
    ],
  );

  const addCommentToPost = useCallback(
    async (
      postId: string,
      text: string,
      replyToId = '',
      asAdult = false,
    ): Promise<ModerationResult> => {
      const clean = text.trim().slice(0, 300);
      const target = sharedPosts.find((p) => p.postId === postId);
      const commentId = makeSafeId('cmt');
      const authorNickname = asAdult
        ? (adultUser?.displayName || 'Adult Guardian').split(' ')[0].slice(0, 40)
        : activeChild.displayName.split(' ')[0].slice(0, 40) || 'Explorer';

      if (!asAdult) {
        const modResult = await checkCommentModeration(clean, moderationPolicy);
        if (modResult.status === 'blocked' || modResult.status === 'held') {
          await dispatchAdultNotification({
            type: modResult.status === 'blocked' ? 'comment_blocked' : 'comment_held',
            childId: activeChild.childId,
            childNickname: authorNickname,
            mediaId: postId,
            mediaTitle: target?.title || 'Shared post',
            commentId,
            commentText: clean || '[empty]',
            moderationReason: modResult.reason,
          });
          await recordAudit(
            'moderation',
            `${modResult.status === 'blocked' ? 'Blocked' : 'Held'} post comment from ${authorNickname} on "${target?.title || 'post'}" (${modResult.flags.join(', ')}).`,
          );
          return modResult;
        }
      } else if (!clean) {
        return {
          status: 'blocked',
          flags: ['empty'],
          reason: 'Comment is empty.',
          childMessage: 'Please type a short message first.',
          matchedTerms: [],
        };
      }

      const comment: PostComment = {
        commentId,
        postId,
        authorAdultUid: adultUser?.uid || 'local_adult',
        authorName: asAdult
          ? (adultUser?.displayName || 'Adult Guardian').slice(0, 40)
          : authorNickname,
        authorKind: asAdult ? 'adult' : 'child',
        text: clean,
        replyToId,
        createdAtMs: Date.now(),
      };
      await localStore.saveComment(comment);
      setComments((prev) => [...prev, comment]);
      if (target) {
        const updated = {...target, commentsCount: target.commentsCount + 1};
        await localStore.saveSharedPost(updated);
        setSharedPosts((prev) => prev.map((p) => (p.postId === postId ? updated : p)));
        await recordActivity(
          replyToId ? 'reply' : 'comment',
          `${comment.authorName} commented on "${target.title}".`,
        );
        if (!asAdult) {
          await dispatchAdultNotification({
            type: 'comment_published',
            childId: activeChild.childId,
            childNickname: authorNickname,
            mediaId: postId,
            mediaTitle: target.title,
            commentId,
            commentText: clean,
            moderationReason: 'Published post comment within household safety policy.',
          });
          if (target.authorChildId && target.authorChildId !== activeChild.childId) {
            await dispatchChildNotification({
              recipientChildId: target.authorChildId,
              type: 'video_commented',
              actorNickname: authorNickname,
              actorAvatarColor: activeChild.avatarColor,
              title: target.title,
              message: `${authorNickname} commented on your video!`,
              postId: target.postId,
              dedupeKey: `cmt_${comment.commentId}`,
            });
          }
        }
        if (adultUser && isOnline && target.isCloudSynced) {
          addCloudComment(postId, comment).catch(() => undefined);
        }
      }
      return {
        status: 'published',
        flags: [],
        reason: 'Approved by family safety policy.',
        childMessage: 'Comment posted!',
        matchedTerms: [],
      };
    },
    [
      adultUser,
      activeChild,
      sharedPosts,
      moderationPolicy,
      isOnline,
      recordActivity,
      recordAudit,
      dispatchChildNotification,
    ],
  );

  const editSharedPost = useCallback(
    async (postId: string, patch: {title: string; caption: string}): Promise<boolean> => {
      const target = sharedPosts.find((p) => p.postId === postId);
      if (!target) return false;
      if (
        target.authorChildId !== activeChild.childId &&
        (!isVerifiedCloudReady || target.ownerAdultUid !== adultUser?.uid)
      ) {
        showToast('You can only edit your own submissions.', 'warning');
        return false;
      }

      const now = Date.now();
      const nextVersion = Math.max(1, target.version || 1) + 1;
      const cleanTitle = patch.title.trim().slice(0, 120) || target.title;
      const cleanCaption = patch.caption.trim().slice(0, 500);

      const updated: SharedPost = {
        ...target,
        title: cleanTitle,
        caption: cleanCaption,
        approvalStatus: 'pending_approval',
        version: nextVersion,
        reviewerNote: '',
        reviewReasonCategory: '',
        reviewedByAdultUid: '',
        reviewedByAdultName: '',
        reviewedAtMs: 0,
      };
      await localStore.saveSharedPost(updated);
      setSharedPosts((prev) => prev.map((p) => (p.postId === postId ? updated : p)));

      if (target.linkedOriginalId) {
        const orig = creations.find((c) => c.id === target.linkedOriginalId);
        if (orig) {
          const updatedOrig: LocalCreation = {
            ...orig,
            title: cleanTitle,
            caption: cleanCaption,
            approvalStatus: 'pending_approval',
            reviewerNote: '',
            reviewReasonCategory: '',
          };
          await localStore.saveCreation(updatedOrig);
          setCreations((prev) => prev.map((c) => (c.id === orig.id ? updatedOrig : c)));
        }
      }

      if (isVerifiedCloudReady && target.isCloudSynced) {
        updateCloudPostContent(postId, {
          title: cleanTitle,
          caption: cleanCaption,
          version: nextVersion,
        }).catch(() => undefined);
      }

      const adultNotif: AdultNotification = {
        notificationId: makeSafeId('notif'),
        ownerAdultUid: adultUser?.uid || 'local_adult',
        familyId,
        type: 'content_pending_approval',
        childId: target.authorChildId,
        childNickname: target.authorName.slice(0, 40),
        mediaId: postId,
        mediaTitle: cleanTitle,
        commentId: postId,
        commentText: `${target.authorName} edited "${cleanTitle}" (v${nextVersion}) and resubmitted it for approval.`,
        moderationReason: 'Editing content always resets approval until a grown-up reviews it again.',
        read: false,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await localStore.saveAdultNotification(adultNotif);
      setAdultNotifications((prev) => [adultNotif, ...prev]);
      if (isVerifiedCloudReady && adultUser) {
        syncAdultNotificationToCloud(adultNotif).catch(() => undefined);
      }

      await recordApprovalHistory({
        contentType: 'post',
        contentId: postId,
        contentTitle: cleanTitle,
        contentFormat: target.mediaType,
        childId: target.authorChildId,
        childName: target.authorName,
        action: 'resubmitted',
        version: nextVersion,
        note: 'Edited submission — sent back for grown-up approval.',
      });
      await recordAudit(
        'sharing',
        `Edited "${cleanTitle}" (v${nextVersion}) — invalidated prior approval and reset to pending_approval.`,
        target.authorName,
      );
      showToast('Updated and sent back for grown-up approval!', 'success');
      return true;
    },
    [
      sharedPosts,
      creations,
      activeChild.childId,
      isVerifiedCloudReady,
      adultUser,
      familyId,
      recordApprovalHistory,
      recordAudit,
      showToast,
    ],
  );

  const withdrawSharedPost = useCallback(
    async (postId: string) => {
      const target = sharedPosts.find((p) => p.postId === postId);
      if (!target) return;
      if (
        target.authorChildId !== activeChild.childId &&
        (!isVerifiedCloudReady || target.ownerAdultUid !== adultUser?.uid)
      ) {
        showToast('You can only withdraw your own submissions.', 'warning');
        return;
      }
      await localStore.deleteSharedPost(postId);
      setSharedPosts((prev) => prev.filter((p) => p.postId !== postId));
      if (target.linkedOriginalId) {
        const orig = creations.find((c) => c.id === target.linkedOriginalId);
        if (orig) {
          const resetOrig: LocalCreation = {
            ...orig,
            syncedPostId: undefined,
            approvalStatus: 'pending_approval',
            reviewerNote: '',
          };
          await localStore.saveCreation(resetOrig);
          setCreations((prev) => prev.map((c) => (c.id === orig.id ? resetOrig : c)));
        }
      }
      if (isVerifiedCloudReady && target.isCloudSynced) {
        deleteCloudPost(postId).catch(() => undefined);
      }
      await recordApprovalHistory({
        contentType: 'post',
        contentId: postId,
        contentTitle: target.title,
        contentFormat: target.mediaType,
        childId: target.authorChildId,
        childName: target.authorName,
        action: 'withdrawn',
        version: target.version || 1,
        note: 'Withdrawn by child before publishing. Local original kept safe.',
      });
      await recordAudit(
        'sharing',
        `Withdrew "${target.title}" from sharing queue. Local original kept safe.`,
        target.authorName,
      );
      showToast('Removed from review. Your original stays safe in My Space.');
    },
    [
      sharedPosts,
      creations,
      activeChild.childId,
      isVerifiedCloudReady,
      adultUser,
      recordApprovalHistory,
      recordAudit,
      showToast,
    ],
  );

  const markNotificationRead = useCallback(
    async (notificationId: string, read = true) => {
      const target = adultNotifications.find((n) => n.notificationId === notificationId);
      if (!target) return;
      const updated = {...target, read, updatedAtMs: Date.now()};
      await localStore.saveAdultNotification(updated);
      setAdultNotifications((prev) =>
        prev.map((n) => (n.notificationId === notificationId ? updated : n)),
      );
      if (isVerifiedCloudReady && target.isCloudSynced) {
        markCloudNotificationRead(notificationId, read).catch(() => undefined);
      }
    },
    [adultNotifications, isVerifiedCloudReady],
  );

  const moderatePost = useCallback(
    async (
      postId: string,
      action: 'approve' | 'reject' | 'request_changes' | 'hide' | 'keepsake' | 'extend' | 'delete',
      noteOrOptions: string | {note?: string; reasonCategory?: ReviewReasonCategory} = '',
    ) => {
      if (!adultUnlocked) {
        showToast('Unlock Adult Controls first to review or manage shared posts.', 'warning');
        return;
      }
      const target = sharedPosts.find((p) => p.postId === postId);
      if (!target) return;
      if (isVerifiedCloudReady && adultUser && target.ownerAdultUid !== adultUser.uid) {
        showToast('Only an authorized adult for this child can review this submission.', 'warning');
        return;
      }

      const now = Date.now();
      const reviewerUid = adultUser?.uid || 'local_adult';
      const reviewerName = (adultUser?.displayName || 'Adult Guardian').slice(0, 80);
      const rawNote =
        typeof noteOrOptions === 'string' ? noteOrOptions : noteOrOptions.note || '';
      const rawCategory =
        typeof noteOrOptions === 'string' ? '' : noteOrOptions.reasonCategory || '';
      const cleanNote = rawNote.trim().slice(0, 400);
      const cleanCategory =
        action === 'approve' ? '' : normalizeReviewReasonCategory(rawCategory);

      if (action === 'delete') {
        await localStore.deleteSharedPost(postId);
        setSharedPosts((prev) => prev.filter((p) => p.postId !== postId));
        if (adultUser && isOnline && target.isCloudSynced) {
          deleteCloudPost(postId).catch(() => undefined);
        }
        await recordAudit(
          'moderation',
          `Deleted temporary shared copy "${target.title}". Local original unaffected.`,
        );
        showToast('Shared copy deleted. Original local creation was kept safe.');
        return;
      }

      const linkedNotifs = adultNotifications.filter(
        (n) => n.type === 'content_pending_approval' && n.commentId === postId && !n.read,
      );

      if (
        action === 'approve' ||
        action === 'reject' ||
        action === 'request_changes' ||
        action === 'hide'
      ) {
        const nextStatus: SharedPost['approvalStatus'] =
          action === 'approve'
            ? 'approved'
            : action === 'request_changes'
              ? 'changes_requested'
              : 'rejected';
        const historyAction: ApprovalHistoryAction =
          action === 'approve'
            ? 'approved'
            : action === 'request_changes'
              ? 'changes_requested'
              : 'rejected';
        const defaultNote =
          action === 'reject' || action === 'hide'
            ? 'Kept private for now so only you and your household grown-ups can see it.'
            : action === 'request_changes'
              ? 'Let’s make a small update together and send it back for another look!'
              : '';
        const finalNote = cleanNote || defaultNote;
        // Approved posts never keep rejection/change notes on the shared doc; history stores full trail privately.
        const postVisibleNote = action === 'approve' ? '' : finalNote;
        const postVisibleCategory: ReviewReasonCategory = action === 'approve' ? '' : cleanCategory;

        const updated: SharedPost = {
          ...target,
          approvalStatus: nextStatus,
          reviewerNote: postVisibleNote,
          reviewReasonCategory: postVisibleCategory,
          reviewedByAdultUid: reviewerUid,
          reviewedByAdultName: reviewerName,
          reviewedAtMs: now,
        };
        await localStore.saveSharedPost(updated);
        setSharedPosts((prev) => prev.map((p) => (p.postId === postId ? updated : p)));

        if (target.linkedOriginalId) {
          const orig = creations.find((c) => c.id === target.linkedOriginalId);
          if (orig) {
            const syncedOrig: LocalCreation = {
              ...orig,
              approvalStatus: nextStatus,
              reviewerNote: postVisibleNote,
              reviewReasonCategory: postVisibleCategory,
              reviewedByAdultUid: reviewerUid,
              reviewedByAdultName: reviewerName,
              reviewedAtMs: now,
            };
            await localStore.saveCreation(syncedOrig);
            setCreations((prev) => prev.map((c) => (c.id === orig.id ? syncedOrig : c)));
          }
        }

        if (isVerifiedCloudReady && target.isCloudSynced) {
          updateCloudPostReview(postId, {
            approvalStatus: nextStatus,
            reviewerNote: postVisibleNote,
            reviewReasonCategory: postVisibleCategory,
            reviewedByAdultUid: reviewerUid,
            reviewedByAdultName: reviewerName,
            reviewedAtMs: now,
            version: Math.max(1, target.version || 1),
          }).catch(() => undefined);
        }

        for (const ln of linkedNotifs) {
          await markNotificationRead(ln.notificationId, true);
        }

        await recordApprovalHistory({
          contentType: 'post',
          contentId: postId,
          contentTitle: target.title,
          contentFormat: target.mediaType,
          childId: target.authorChildId,
          childName: target.authorName,
          action: historyAction,
          note: finalNote,
          reasonCategory: cleanCategory,
          version: target.version || 1,
          reviewerAdultUid: reviewerUid,
          reviewerName,
        });
        await recordAudit(
          'moderation',
          `${historyAction} "${target.title}" by ${target.authorName}.`,
          reviewerName,
        );
        showToast(
          action === 'approve'
            ? 'Approved! Now visible to approved friends.'
            : action === 'request_changes'
              ? 'Sent back to child with your change request.'
              : 'Kept unpublished and private with your supportive note.',
          'success',
        );
        return;
      }

      const patch: Partial<SharedPost> = {};
      if (action === 'keepsake') {
        patch.isKeepsake = true;
        patch.copyKind = 'keepsake';
        patch.expiresAtMs = now + 13.5 * 24 * 60 * 60 * 1000;
      }
      if (action === 'extend') {
        patch.expiresAtMs = Math.min(
          now + 13.5 * 24 * 60 * 60 * 1000,
          Math.max(now, target.expiresAtMs) + 3 * 24 * 60 * 60 * 1000,
        );
      }
      const updated = {...target, ...patch};
      await localStore.saveSharedPost(updated);
      setSharedPosts((prev) => prev.map((p) => (p.postId === postId ? updated : p)));
      if (adultUser && isOnline && target.isCloudSynced) {
        updateCloudPostModeration(postId, {
          isKeepsake: updated.isKeepsake,
          copyKind: updated.copyKind,
          expiresAtMs: updated.expiresAtMs,
          version: Math.max(1, updated.version || 1),
          reviewerNote: updated.reviewerNote || '',
          reviewReasonCategory: normalizeReviewReasonCategory(updated.reviewReasonCategory),
          reviewedByAdultUid: updated.reviewedByAdultUid || '',
          reviewedByAdultName: updated.reviewedByAdultName || '',
          reviewedAtMs: Number(updated.reviewedAtMs || 0),
        }).catch(() => undefined);
      }
      await recordAudit('moderation', `Applied "${action}" to shared post "${target.title}".`);
      showToast(
        action === 'keepsake' ? 'Marked as a saved keepsake.' : 'Extended expiration by 3 days.',
        'success',
      );
    },
    [
      adultUnlocked,
      sharedPosts,
      creations,
      adultNotifications,
      adultUser,
      isOnline,
      isVerifiedCloudReady,
      markNotificationRead,
      recordApprovalHistory,
      recordAudit,
      showToast,
    ],
  );

  const addApprovedSite = useCallback(
    async (input: {
      title: string;
      url: string;
      category: SiteCategory;
      description: string;
      embeddable: boolean;
      safeForAges: string;
    }) => {
      const trimmedUrl = input.url.trim();
      if (!ALLOWED_HTTPS_URL_REGEX.test(trimmedUrl)) {
        showToast('Please enter a valid https:// website address.', 'warning');
        return;
      }
      let domain = trimmedUrl;
      try {
        domain = new URL(trimmedUrl).hostname.replace(/^www\./, '');
      } catch {
        showToast('Could not parse website URL.', 'warning');
        return;
      }
      const site: ApprovedSite = {
        siteId: makeSafeId('site'),
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        title: input.title.trim().slice(0, 80),
        url: trimmedUrl.slice(0, 300),
        domain: domain.slice(0, 120),
        category: input.category,
        description: input.description.trim().slice(0, 240),
        embeddable: input.embeddable,
        safeForAges: input.safeForAges.slice(0, 20) || 'Ages 6–12',
        createdAtMs: Date.now(),
      };
      await localStore.saveSite(site);
      setApprovedSites((prev) => [site, ...prev]);
      if (adultUser && isOnline) {
        syncApprovedSiteToCloud(site).catch(() => undefined);
      }
      await recordAudit('website', `Approved website "${site.title}" (${site.domain}).`);
      showToast(`${site.title} added to Explore.`, 'success');
    },
    [familyId, adultUser, isOnline, recordAudit, showToast],
  );

  const removeApprovedSite = useCallback(
    async (siteId: string) => {
      const target = approvedSites.find((s) => s.siteId === siteId);
      await localStore.deleteSite(siteId);
      setApprovedSites((prev) => prev.filter((s) => s.siteId !== siteId));
      if (adultUser && isOnline) {
        deleteCloudSite(siteId).catch(() => undefined);
      }
      if (target) {
        await recordAudit('website', `Removed "${target.title}" from approved Explore sites.`);
      }
      showToast('Website removed from approved library.');
    },
    [approvedSites, adultUser, isOnline, recordAudit, showToast],
  );

  const addCuratedMediaFromUrl = useCallback(
    async (
      rawUrl: string,
      optionsOrCategory:
        | CuratedMediaCategory
        | {
            category?: CuratedMediaCategory;
            title?: string;
            description?: string;
            authorName?: string;
          } = 'Learning',
    ): Promise<CuratedMediaItem> => {
      const opts =
        typeof optionsOrCategory === 'string'
          ? {category: optionsOrCategory}
          : optionsOrCategory;
      const category: CuratedMediaCategory = opts.category || 'Learning';
      const resolved = await resolveMediaUrl(rawUrl);

      const duplicate = curatedMedia.find(
        (item) =>
          item.sourceType === 'external_url' &&
          (item.sourceUrl === resolved.sourceUrl ||
            (resolved.platformVideoId &&
              item.platform === resolved.platform &&
              item.platformVideoId === resolved.platformVideoId)),
      );
      if (duplicate) {
        throw new Error('This media link is already in your video library.');
      }

      const customTitle = opts.title?.trim().slice(0, 140);
      const customDescription = opts.description?.trim().slice(0, 500) || '';
      const customAuthor = opts.authorName?.trim().slice(0, 80);

      const now = Date.now();
      const item: CuratedMediaItem = {
        mediaId: makeSafeId('med'),
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        sourceType: 'external_url',
        sourceUrl: resolved.sourceUrl,
        platform: resolved.platform,
        platformVideoId: resolved.platformVideoId,
        embedUrl: resolved.embeddable ? resolved.embedUrl : '',
        title: customTitle || resolved.title,
        description: customDescription,
        authorName: customAuthor || resolved.authorName || 'Creator',
        thumbnailUrl: resolved.thumbnailUrl,
        category,
        aspectRatio: resolved.aspectRatio,
        mimeType: '',
        fileName: '',
        fileSizeBytes: 0,
        durationSec: 0,
        pinned: false,
        enabled: false,
        favorite: false,
        embeddable: resolved.embeddable,
        embedNote: resolved.embedNote,
        approvalStatus: 'pending_approval',
        reviewerNote: '',
        reviewedAtMs: 0,
        createdAtMs: now,
        updatedAtMs: now,
      };

      await localStore.saveCuratedMedia(item);
      setCuratedMedia((prev) => [item, ...prev]);

      if (isVerifiedCloudReady) {
        try {
          await syncCuratedMediaToCloud(item);
          const synced = {...item, isCloudSynced: true};
          await localStore.saveCuratedMedia(synced);
          setCuratedMedia((prev) => prev.map((m) => (m.mediaId === item.mediaId ? synced : m)));
        } catch {
          showToast('Saved on this device. Cloud sync will retry when online.', 'warning');
        }
      }

      await recordAudit(
        'media',
        item.embeddable
          ? `Submitted ${item.platform} link "${item.title}" to library (awaiting parent approval).`
          : `Checked ${item.platform} link "${item.title}" (not embeddable inside app).`,
      );
      showToast(
        item.embeddable
          ? `"${item.title}" added to the library — approve it when ready for kids.`
          : 'This URL cannot be embedded inside PlayTok. See the explanation below.',
        item.embeddable ? 'success' : 'warning',
      );
      return item;
    },
    [curatedMedia, familyId, adultUser, isVerifiedCloudReady, recordAudit, showToast],
  );

  const addCuratedMediaFromFile = useCallback(
    async (input: {
      file: File;
      title?: string;
      description?: string;
      authorName?: string;
      sourceUrl?: string;
      category?: CuratedMediaCategory;
      onProgress?: (percent: number, stage: string) => void;
    }): Promise<CuratedMediaItem> => {
      const cleanSourceUrl = (input.sourceUrl || '').trim();
      if (cleanSourceUrl) {
        if (cleanSourceUrl.length > 500 || !ALLOWED_HTTPS_URL_REGEX.test(cleanSourceUrl)) {
          throw new Error('Optional source URL must be a valid https:// address under 500 characters.');
        }
      }

      const meta = await extractVideoFileMetadata(input.file, input.onProgress);
      const mediaId = makeSafeId('med');
      const now = Date.now();

      const storedBlob: StoredMediaBlob = {
        mediaId,
        blob: input.file,
        mimeType: meta.mimeType,
        fileName: (input.file.name || 'video.mp4').slice(0, 160),
        fileSizeBytes: input.file.size,
        posterDataUrl: meta.posterDataUrl,
        durationSec: meta.durationSec,
        aspectRatio: meta.aspectRatio,
        updatedAtMs: now,
      };

      await localStore.saveMediaBlob(storedBlob);
      setMediaBlobs((prev) => [storedBlob, ...prev.filter((b) => b.mediaId !== mediaId)]);
      input.onProgress?.(88, 'Creating library entry for parent approval...');

      const cleanTitle = (input.title || '').trim().slice(0, 140) || meta.cleanTitle;
      const cleanDescription = (input.description || '').trim().slice(0, 500);
      const cleanAuthor = (input.authorName || '').trim().slice(0, 80) || 'Family Upload';

      const item: CuratedMediaItem = {
        mediaId,
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        sourceType: 'direct_upload',
        sourceUrl: cleanSourceUrl,
        platform: 'local_upload',
        platformVideoId: '',
        embedUrl: '',
        title: cleanTitle,
        description: cleanDescription,
        authorName: cleanAuthor,
        thumbnailUrl: '',
        category: input.category || 'Learning',
        aspectRatio: meta.aspectRatio,
        mimeType: meta.mimeType,
        fileName: storedBlob.fileName,
        fileSizeBytes: input.file.size,
        durationSec: meta.durationSec,
        pinned: false,
        enabled: false,
        favorite: false,
        embeddable: false,
        embedNote:
          'Uploaded directly from device storage and plays inside PlayTok’s native HTML5 video player.',
        approvalStatus: 'pending_approval',
        reviewerNote: '',
        reviewedAtMs: 0,
        createdAtMs: now,
        updatedAtMs: now,
      };

      await localStore.saveCuratedMedia(item);
      setCuratedMedia((prev) => [item, ...prev]);

      if (isVerifiedCloudReady) {
        try {
          await syncCuratedMediaToCloud(item);
          const synced = {...item, isCloudSynced: true};
          await localStore.saveCuratedMedia(synced);
          setCuratedMedia((prev) => prev.map((m) => (m.mediaId === mediaId ? synced : m)));
        } catch {
          showToast('Saved on this device. Cloud metadata sync will retry when online.', 'warning');
        }
      }

      try {
        const est = await getStorageEstimate();
        setStorageEstimate(est);
      } catch {
        // ignore estimate error
      }

      input.onProgress?.(100, 'Saved and waiting for parent approval');
      await recordAudit(
        'media',
        `Uploaded ${meta.mimeType === 'video/webm' ? 'WebM' : 'MP4'} video "${item.title}" (awaiting parent approval).`,
      );
      showToast(`"${item.title}" uploaded — approve it to share in kids’ feeds.`, 'success');
      return item;
    },
    [familyId, adultUser, isVerifiedCloudReady, recordAudit, showToast],
  );

  const reviewCuratedMedia = useCallback(
    async (mediaId: string, action: 'approve' | 'reject', note = '') => {
      const target = curatedMedia.find((m) => m.mediaId === mediaId);
      if (!target) return;

      if (action === 'approve' && target.sourceType !== 'direct_upload' && !target.embeddable) {
        showToast(
          'Non-embeddable external links cannot be approved for kids’ feeds.',
          'warning',
        );
        return;
      }

      const now = Date.now();
      const cleanNote = action === 'approve' ? '' : note.trim().slice(0, 400);
      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      const nextEnabled = action === 'approve';

      const next: CuratedMediaItem = {
        ...target,
        approvalStatus: nextStatus,
        enabled: nextEnabled,
        reviewerNote: cleanNote,
        reviewedAtMs: now,
        updatedAtMs: now,
      };

      await localStore.saveCuratedMedia(next);
      setCuratedMedia((prev) =>
        prev
          .map((m) => (m.mediaId === mediaId ? next : m))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAtMs - a.createdAtMs),
      );

      if (activePlayerMedia?.mediaId === mediaId && !nextEnabled) {
        setActivePlayerMedia(null);
      }
      if (adultPreviewMedia?.mediaId === mediaId) {
        setAdultPreviewMedia(next);
      }

      if (isVerifiedCloudReady && target.isCloudSynced) {
        updateCloudCuratedMedia(
          mediaId,
          {
            approvalStatus: nextStatus,
            enabled: nextEnabled,
            reviewerNote: cleanNote,
            reviewedAtMs: now,
          },
          next,
        ).catch(() => undefined);
      }

      await recordAudit(
        'media',
        action === 'approve'
          ? `Approved video "${next.title}" for kids’ playground feeds.`
          : `Rejected video "${next.title}" (kept out of kids’ feeds).`,
      );
      showToast(
        action === 'approve'
          ? `"${next.title}" approved and live in kids’ feeds.`
          : `"${next.title}" rejected and hidden from kids.`,
        action === 'approve' ? 'success' : 'neutral',
      );
    },
    [
      curatedMedia,
      activePlayerMedia,
      adultPreviewMedia,
      isVerifiedCloudReady,
      recordAudit,
      showToast,
    ],
  );

  const updateCuratedMedia = useCallback(
    async (
      mediaId: string,
      patch: Partial<
        Pick<
          CuratedMediaItem,
          | 'title'
          | 'description'
          | 'authorName'
          | 'sourceUrl'
          | 'category'
          | 'aspectRatio'
          | 'pinned'
          | 'enabled'
        >
      >,
    ) => {
      const target = curatedMedia.find((m) => m.mediaId === mediaId);
      if (!target) return;

      if (patch.enabled === true) {
        if (target.sourceType !== 'direct_upload' && !target.embeddable) {
          showToast('Non-embeddable links cannot be published to the child player.', 'warning');
          return;
        }
        if ((target.approvalStatus || 'pending_approval') !== 'approved') {
          showToast('Approve this video first before turning it on for kids.', 'warning');
          return;
        }
      }

      const cleanPatch: typeof patch = {...patch};
      if (typeof cleanPatch.title === 'string') {
        const t = cleanPatch.title.trim().slice(0, 140);
        if (!t) {
          showToast('Title cannot be empty.', 'warning');
          return;
        }
        cleanPatch.title = t;
      }
      if (typeof cleanPatch.description === 'string') {
        cleanPatch.description = cleanPatch.description.trim().slice(0, 500);
      }
      if (typeof cleanPatch.authorName === 'string') {
        cleanPatch.authorName = cleanPatch.authorName.trim().slice(0, 80) || 'Creator';
      }
      if (typeof cleanPatch.sourceUrl === 'string') {
        if (target.sourceType !== 'direct_upload') {
          delete cleanPatch.sourceUrl;
        } else {
          const s = cleanPatch.sourceUrl.trim().slice(0, 500);
          if (s && !ALLOWED_HTTPS_URL_REGEX.test(s)) {
            showToast('Optional source URL must start with https://.', 'warning');
            return;
          }
          cleanPatch.sourceUrl = s;
        }
      }

      const next: CuratedMediaItem = {
        ...target,
        ...cleanPatch,
        updatedAtMs: Date.now(),
      };
      await localStore.saveCuratedMedia(next);
      setCuratedMedia((prev) =>
        prev
          .map((m) => (m.mediaId === mediaId ? next : m))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAtMs - a.createdAtMs),
      );
      if (activePlayerMedia?.mediaId === mediaId) {
        setActivePlayerMedia(isCuratedMediaPlayableForChild(next) ? next : null);
      }
      if (adultPreviewMedia?.mediaId === mediaId) {
        setAdultPreviewMedia(next);
      }
      if (isVerifiedCloudReady && target.isCloudSynced) {
        updateCloudCuratedMedia(mediaId, cleanPatch, next).catch(() => undefined);
      }
      await recordAudit('media', `Updated "${next.title}" video library entry.`);
    },
    [
      curatedMedia,
      activePlayerMedia,
      adultPreviewMedia,
      isVerifiedCloudReady,
      recordAudit,
      showToast,
    ],
  );

  const toggleCuratedMediaFavorite = useCallback(
    async (mediaId: string) => {
      const target = curatedMedia.find((m) => m.mediaId === mediaId);
      if (!target) return;
      const nextFav = !target.favorite;
      const next: CuratedMediaItem = {
        ...target,
        favorite: nextFav,
        updatedAtMs: Date.now(),
      };
      await localStore.saveCuratedMedia(next);
      setCuratedMedia((prev) => prev.map((m) => (m.mediaId === mediaId ? next : m)));
      if (activePlayerMedia?.mediaId === mediaId) {
        setActivePlayerMedia(next);
      }
      if (isVerifiedCloudReady && target.isCloudSynced) {
        updateCloudCuratedMedia(mediaId, {favorite: nextFav}, next).catch(() => undefined);
      }
    },
    [curatedMedia, activePlayerMedia, isVerifiedCloudReady],
  );

  const removeCuratedMedia = useCallback(
    async (mediaId: string) => {
      const target = curatedMedia.find((m) => m.mediaId === mediaId);
      await localStore.deleteCuratedMedia(mediaId);
      await localStore.deleteMediaBlob(mediaId);
      setCuratedMedia((prev) => prev.filter((m) => m.mediaId !== mediaId));
      setMediaBlobs((prev) => prev.filter((b) => b.mediaId !== mediaId));
      if (activePlayerMedia?.mediaId === mediaId) {
        setActivePlayerMedia(null);
      }
      if (adultPreviewMedia?.mediaId === mediaId) {
        setAdultPreviewMedia(null);
      }
      if (isVerifiedCloudReady && target?.isCloudSynced) {
        deleteCloudCuratedMedia(mediaId).catch(() => undefined);
      }
      try {
        const est = await getStorageEstimate();
        setStorageEstimate(est);
      } catch {
        // ignore estimate error
      }
      if (target) {
        await recordAudit('media', `Removed "${target.title}" from the video library.`);
      }
      showToast('Video removed from the library.');
    },
    [
      curatedMedia,
      activePlayerMedia,
      adultPreviewMedia,
      isVerifiedCloudReady,
      recordAudit,
      showToast,
    ],
  );

  // ---- Supervised Adult Notification Dispatcher ----
  const dispatchAdultNotification = useCallback(
    async (input: {
      type: AdultNotification['type'];
      childId: string;
      childNickname: string;
      mediaId: string;
      mediaTitle: string;
      commentId: string;
      commentText: string;
      moderationReason: string;
    }) => {
      if (
        input.type === 'video_share_request' &&
        adultNotifications.some(
          (existing) => existing.type === 'video_share_request' && existing.commentId === input.commentId,
        )
      ) {
        return;
      }

      const isModeration = input.type === 'comment_held' || input.type === 'comment_blocked';
      const isEdit = input.type === 'comment_edited';
      const isNormal = input.type === 'comment_published';

      const shouldStore =
        isModeration
          ? notificationPrefs.notifyOnModerationAlerts
          : isEdit
            ? notificationPrefs.notifyOnEdits
            : isNormal
              ? notificationPrefs.notifyOnNormalComments
              : true;

      if (!shouldStore) return;

      const now = Date.now();
      const notif: AdultNotification = {
        notificationId: makeSafeId('notif'),
        ownerAdultUid: adultUser?.uid || 'local_adult',
        familyId,
        type: input.type,
        childId: input.childId,
        childNickname: input.childNickname.slice(0, 40),
        mediaId: input.mediaId,
        mediaTitle: input.mediaTitle.slice(0, 140),
        commentId: input.commentId,
        commentText: input.commentText.slice(0, 500),
        moderationReason: input.moderationReason.slice(0, 240),
        read: false,
        createdAtMs: now,
        updatedAtMs: now,
      };

      await localStore.saveAdultNotification(notif);
      setAdultNotifications((prev) => {
        if (
          input.type === 'video_share_request' &&
          prev.some((existing) => existing.type === 'video_share_request' && existing.commentId === input.commentId)
        ) {
          return prev;
        }
        return [notif, ...prev];
      });

      if (isVerifiedCloudReady && adultUser) {
        syncAdultNotificationToCloud(notif).catch(() => undefined);
      }

      if (notificationPrefs.browserPushEnabled) {
        const heading =
          input.type === 'comment_blocked'
            ? `Blocked comment from ${input.childNickname}`
            : input.type === 'comment_held'
              ? `Comment held for review (${input.childNickname})`
              : input.type === 'comment_edited'
                ? `${input.childNickname} edited a comment`
                : input.type === 'friend_request'
                  ? `New friend request for ${input.childNickname}`
                  : input.type === 'video_share_request'
                    ? `${input.childNickname} shared a video for your review`
                    : `${input.childNickname} commented on "${input.mediaTitle}"`;
        sendBrowserAlertNotification(heading, input.commentText, notif.notificationId).catch(
          () => undefined,
        );
      }
    },
    [adultNotifications, adultUser, familyId, isVerifiedCloudReady, notificationPrefs],
  );

  const getAllowedAdultUidsForCircle = useCallback(() => {
    const approvedFriendAdultUids = friendRequests
      .filter((fr) => isFriendshipActive(fr))
      .flatMap((fr) => [fr.requesterAdultUid, fr.recipientAdultUid]);
    return Array.from(
      new Set([adultUser?.uid || 'local_adult', ...approvedFriendAdultUids]),
    ).slice(0, 20);
  }, [friendRequests, adultUser]);

  const submitMediaComment = useCallback(
    async (
      media: CuratedMediaItem,
      rawText: string,
      replyToId = '',
    ): Promise<ModerationResult> => {
      const cleanText = rawText.trim();
      const modResult = await checkCommentModeration(cleanText, moderationPolicy);
      const now = Date.now();
      const commentId = makeSafeId('mcmt');

      // Every submitted comment — published, held, OR blocked — notifies the supervising adult!
      if (modResult.status === 'blocked') {
        const blockedRecord: MediaComment = {
          commentId,
          mediaId: media.mediaId,
          mediaTitle: media.title,
          familyId,
          ownerAdultUid: adultUser?.uid || 'local_adult',
          allowedAdultUids: [adultUser?.uid || 'local_adult'],
          authorChildId: activeChild.childId,
          authorNickname: activeChild.displayName.split(' ')[0].slice(0, 40),
          authorAvatarColor: activeChild.avatarColor,
          authorKind: 'child',
          text: cleanText.slice(0, 500) || '[empty]',
          replyToId,
          status: 'blocked',
          moderationReason: modResult.reason,
          moderationFlags: modResult.flags,
          edited: false,
          createdAtMs: now,
          updatedAtMs: now,
        };
        await localStore.saveMediaComment(blockedRecord);
        setMediaComments((prev) => [...prev, blockedRecord]);
        if (isVerifiedCloudReady && adultUser) {
          syncMediaCommentToCloud(blockedRecord).catch(() => undefined);
        }
        await dispatchAdultNotification({
          type: 'comment_blocked',
          childId: activeChild.childId,
          childNickname: blockedRecord.authorNickname,
          mediaId: media.mediaId,
          mediaTitle: media.title,
          commentId,
          commentText: blockedRecord.text,
          moderationReason: modResult.reason,
        });
        await recordAudit(
          'moderation',
          `Blocked comment from ${blockedRecord.authorNickname} on "${media.title}" (${modResult.flags.join(', ')}).`,
        );
        return modResult;
      }

      const comment: MediaComment = {
        commentId,
        mediaId: media.mediaId,
        mediaTitle: media.title,
        familyId,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        allowedAdultUids: getAllowedAdultUidsForCircle(),
        authorChildId: activeChild.childId,
        authorNickname: activeChild.displayName.split(' ')[0].slice(0, 40),
        authorAvatarColor: activeChild.avatarColor,
        authorKind: 'child',
        text: cleanText.slice(0, 500),
        replyToId,
        status: modResult.status,
        moderationReason: modResult.reason,
        moderationFlags: modResult.flags,
        edited: false,
        createdAtMs: now,
        updatedAtMs: now,
      };

      await localStore.saveMediaComment(comment);
      setMediaComments((prev) => [...prev, comment]);
      if (isVerifiedCloudReady && adultUser) {
        syncMediaCommentToCloud(comment)
          .then(async () => {
            const synced = {...comment, isCloudSynced: true};
            await localStore.saveMediaComment(synced);
            setMediaComments((prev) => prev.map((c) => (c.commentId === commentId ? synced : c)));
          })
          .catch(() => undefined);
      }

      await dispatchAdultNotification({
        type: modResult.status === 'held' ? 'comment_held' : 'comment_published',
        childId: activeChild.childId,
        childNickname: comment.authorNickname,
        mediaId: media.mediaId,
        mediaTitle: media.title,
        commentId,
        commentText: comment.text,
        moderationReason: modResult.reason,
      });

      if (modResult.status === 'held') {
        await recordAudit(
          'moderation',
          `Held comment from ${comment.authorNickname} on "${media.title}" for adult review.`,
        );
      } else {
        await recordActivity('comment', `${comment.authorNickname} commented on "${media.title}".`);
        // Notify other children in the household who have saved/engaged with this video
        const otherRecipients = childrenProfiles.filter((c) => c.childId !== activeChild.childId);
        for (const recipient of otherRecipients) {
          await dispatchChildNotification({
            recipientChildId: recipient.childId,
            type: 'video_commented',
            actorNickname: comment.authorNickname,
            actorAvatarColor: activeChild.avatarColor,
            title: media.title,
            message: `${comment.authorNickname} commented on your video!`,
            mediaId: media.mediaId,
            dedupeKey: `mcmt_${commentId}_${recipient.childId}`,
          });
        }
      }

      return modResult;
    },
    [
      moderationPolicy,
      familyId,
      adultUser,
      activeChild,
      childrenProfiles,
      getAllowedAdultUidsForCircle,
      isVerifiedCloudReady,
      dispatchAdultNotification,
      dispatchChildNotification,
      recordAudit,
      recordActivity,
    ],
  );

  const editMediaComment = useCallback(
    async (commentId: string, newText: string): Promise<ModerationResult> => {
      const target = mediaComments.find((c) => c.commentId === commentId);
      if (!target) {
        return {
          status: 'blocked',
          flags: ['missing'],
          reason: 'Comment not found.',
          childMessage: 'That comment could not be updated.',
          matchedTerms: [],
        };
      }
      const cleanText = newText.trim();
      const modResult = await checkCommentModeration(cleanText, moderationPolicy);
      const nextStatus = modResult.status === 'blocked' ? 'blocked' : modResult.status;

      // Always notify adult on edits (and block/hold unsafe edits!)
      if (modResult.status !== 'blocked') {
        const updated: MediaComment = {
          ...target,
          text: cleanText.slice(0, 500),
          status: nextStatus,
          moderationReason: modResult.reason,
          moderationFlags: modResult.flags,
          edited: true,
          updatedAtMs: Date.now(),
        };
        await localStore.saveMediaComment(updated);
        setMediaComments((prev) => prev.map((c) => (c.commentId === commentId ? updated : c)));
        if (isVerifiedCloudReady && target.isCloudSynced) {
          updateCloudMediaComment(commentId, {
            text: updated.text,
            status: updated.status,
            moderationReason: updated.moderationReason,
            moderationFlags: updated.moderationFlags,
            edited: true,
          }).catch(() => undefined);
        }
      }

      await dispatchAdultNotification({
        type:
          modResult.status === 'blocked'
            ? 'comment_blocked'
            : modResult.status === 'held'
              ? 'comment_held'
              : 'comment_edited',
        childId: target.authorChildId,
        childNickname: target.authorNickname,
        mediaId: target.mediaId,
        mediaTitle: target.mediaTitle,
        commentId: target.commentId,
        commentText: cleanText.slice(0, 500),
        moderationReason: modResult.reason,
      });

      return modResult;
    },
    [mediaComments, moderationPolicy, isVerifiedCloudReady, dispatchAdultNotification],
  );

  const deleteMediaComment = useCallback(
    async (commentId: string) => {
      const target = mediaComments.find((c) => c.commentId === commentId);
      await localStore.deleteMediaComment(commentId);
      setMediaComments((prev) => prev.filter((c) => c.commentId !== commentId));
      if (isVerifiedCloudReady && target?.isCloudSynced) {
        deleteCloudMediaComment(commentId).catch(() => undefined);
      }
      if (target) {
        await recordAudit(
          'moderation',
          `Deleted comment by ${target.authorNickname} on "${target.mediaTitle}".`,
        );
      }
    },
    [mediaComments, isVerifiedCloudReady, recordAudit],
  );

  const moderateMediaComment = useCallback(
    async (commentId: string, action: 'approve' | 'hide' | 'delete') => {
      if (action === 'delete') {
        await deleteMediaComment(commentId);
        showToast('Comment deleted.');
        return;
      }
      const target = mediaComments.find((c) => c.commentId === commentId);
      if (!target) return;
      const nextStatus = action === 'approve' ? 'published' : 'held';
      const updated: MediaComment = {
        ...target,
        status: nextStatus,
        moderationReason:
          action === 'approve'
            ? 'Approved by supervising adult.'
            : 'Hidden by supervising adult.',
        updatedAtMs: Date.now(),
      };
      await localStore.saveMediaComment(updated);
      setMediaComments((prev) => prev.map((c) => (c.commentId === commentId ? updated : c)));
      if (isVerifiedCloudReady && target.isCloudSynced) {
        updateCloudMediaComment(commentId, {
          status: updated.status,
          moderationReason: updated.moderationReason,
        }).catch(() => undefined);
      }
      await recordAudit(
        'moderation',
        `${action === 'approve' ? 'Approved' : 'Hid'} comment by ${target.authorNickname} on "${target.mediaTitle}".`,
      );
      showToast(action === 'approve' ? 'Comment approved and visible to authorized circle.' : 'Comment hidden for review.', 'success');
    },
    [mediaComments, deleteMediaComment, isVerifiedCloudReady, recordAudit, showToast],
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unread = adultNotifications.filter((n) => !n.read);
    const now = Date.now();
    for (const n of unread) {
      const updated = {...n, read: true, updatedAtMs: now};
      await localStore.saveAdultNotification(updated);
      if (isVerifiedCloudReady && n.isCloudSynced) {
        markCloudNotificationRead(n.notificationId, true).catch(() => undefined);
      }
    }
    setAdultNotifications((prev) => prev.map((n) => ({...n, read: true, updatedAtMs: now})));
    showToast('All notifications marked read.');
  }, [adultNotifications, isVerifiedCloudReady, showToast]);

  const updateModerationPolicy = useCallback(
    async (patch: Partial<ModerationPolicy>) => {
      const nextPolicy: ModerationPolicy = {
        ...moderationPolicy,
        ...patch,
        ownerAdultUid: adultUser?.uid || 'local_adult',
        updatedAtMs: Date.now(),
      };
      await updateSettings({moderationPolicy: nextPolicy});
      if (isVerifiedCloudReady && adultUser) {
        syncModerationPolicyToCloud(adultUser.uid, nextPolicy, notificationPrefs, {
          dailyTimeLimitMinutes: settings.dailyTimeLimitMinutes,
          quietHoursEnabled: settings.quietHoursEnabled,
          quietHoursStart: settings.quietHoursStart,
          quietHoursEnd: settings.quietHoursEnd,
        }).catch(() => undefined);
      }
      await recordAudit('policy', 'Updated comment moderation rules and restricted dictionary.');
      showToast('Moderation settings saved.', 'success');
    },
    [
      moderationPolicy,
      notificationPrefs,
      settings.dailyTimeLimitMinutes,
      settings.quietHoursEnabled,
      settings.quietHoursStart,
      settings.quietHoursEnd,
      adultUser,
      isVerifiedCloudReady,
      updateSettings,
      recordAudit,
      showToast,
    ],
  );

  const updateNotificationPrefs = useCallback(
    async (patch: Partial<NotificationPreferences>) => {
      const nextPrefs: NotificationPreferences = {
        ...notificationPrefs,
        ...patch,
      };
      await updateSettings({notificationPrefs: nextPrefs});
      if (isVerifiedCloudReady && adultUser) {
        syncModerationPolicyToCloud(adultUser.uid, moderationPolicy, nextPrefs, {
          dailyTimeLimitMinutes: settings.dailyTimeLimitMinutes,
          quietHoursEnabled: settings.quietHoursEnabled,
          quietHoursStart: settings.quietHoursStart,
          quietHoursEnd: settings.quietHoursEnd,
        }).catch(() => undefined);
      }
      showToast('Notification preferences updated.', 'success');
    },
    [
      notificationPrefs,
      moderationPolicy,
      settings.dailyTimeLimitMinutes,
      settings.quietHoursEnabled,
      settings.quietHoursStart,
      settings.quietHoursEnd,
      adultUser,
      isVerifiedCloudReady,
      updateSettings,
      showToast,
    ],
  );

  const createQrInvite = useCallback(
    async (inviteType: InviteType, label: string, ttlHours = 24): Promise<QrInvitation> => {
      if (adultUser && isOnline) {
        const cloudInv = await createCloudQrInvitation(
          adultUser.uid,
          familyId,
          inviteType,
          label,
          ttlHours,
        );
        await localStore.saveInvitation(cloudInv);
        setInvitations((prev) => [cloudInv, ...prev]);
        await recordAudit('friendship', `Created expiring single-use QR invite (${cloudInv.shortCode}).`);
        return cloudInv;
      }
      const inviteId = makeSafeId('inv');
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const bytes = new Uint8Array(8);
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i++) {
          bytes[i] = Math.floor(Math.random() * 256);
        }
      }
      let codePart = '';
      for (let i = 0; i < bytes.length; i++) {
        codePart += alphabet[bytes[i] % alphabet.length];
      }
      const shortCode = `KP-${codePart}`;
      const localInv: QrInvitation = {
        inviteId,
        inviteType,
        shortCode,
        createdByAdultUid: 'local_adult',
        familyId,
        label: label.trim().slice(0, 60) || activeChild.displayName,
        used: false,
        usedByAdultUid: '',
        expiresAtMs: Date.now() + Math.min(48, Math.max(1, ttlHours)) * 60 * 60 * 1000,
        createdAtMs: Date.now(),
        isCloudSynced: false,
      };
      await localStore.saveInvitation(localInv);
      setInvitations((prev) => [localInv, ...prev]);
      await recordAudit('friendship', `Created local expiring QR invite (${shortCode}).`);
      return localInv;
    },
    [adultUser, isOnline, familyId, activeChild.displayName, recordAudit],
  );

  const createChildDevicePairInvite = useCallback(
    async (childId: string): Promise<QrInvitation> => {
      const child = childrenProfiles.find((c) => c.childId === childId) || activeChild;
      const inv = await createQrInvite('adult_to_child', child.displayName, 24);
      return inv;
    },
    [childrenProfiles, activeChild, createQrInvite],
  );

  const clearPendingPairInvite = useCallback(() => {
    setPendingPairInvite(null);
    persistPendingPairInvite(null);
  }, []);

  const selectChildByLabel = useCallback(
    async (label?: string) => {
      if (!label) return;
      const lower = label.trim().toLowerCase();
      const matched = childrenProfiles.find(
        (c) =>
          c.displayName.toLowerCase() === lower ||
          c.displayName.split(' ')[0].toLowerCase() === lower.split(' ')[0],
      );
      if (matched) {
        await updateSettings({activeChildId: matched.childId});
      }
    },
    [childrenProfiles, updateSettings],
  );

  const redeemQrCode = useCallback(
    async (payloadOrCode: string): Promise<{ok: boolean; message: string}> => {
      const parsed = parsePairingInput(payloadOrCode);
      const inviteId = parsed.inviteId || '';
      const shortCode = parsed.shortCode || '';

      if (!inviteId && !shortCode) {
        return {ok: false, message: 'That does not look like a Kids Playground invite code or link.'};
      }

      // Check local invitations first (for offline / single-device friend codes or unredeemed local invites)
      const localMatch = invitations.find(
        (i) => (inviteId && i.inviteId === inviteId) || (shortCode && i.shortCode === shortCode),
      );
      if (localMatch) {
        if (localMatch.used) {
          return {ok: false, message: 'This single-use invitation has already been redeemed.'};
        }
        if (localMatch.expiresAtMs <= Date.now()) {
          return {ok: false, message: 'This invitation has expired.'};
        }
        const usedInv = {...localMatch, used: true, usedByAdultUid: adultUser?.uid || 'local_adult'};
        await localStore.saveInvitation(usedInv);
        setInvitations((prev) => prev.map((i) => (i.inviteId === usedInv.inviteId ? usedInv : i)));

        if (localMatch.inviteType === 'child_to_child') {
          const targetAdultUid = localMatch.createdByAdultUid;
          const targetLabelNorm = localMatch.label.trim().toLowerCase();
          const isBlocked = blockedAccounts.some(
            (b) =>
              b.blockedAdultUid === targetAdultUid ||
              b.blockedLabel.trim().toLowerCase() === targetLabelNorm,
          );
          const hasPriorDeclineOrBlock = friendRequests.some((fr) => {
            const matchesOther =
              (fr.recipientAdultUid === targetAdultUid && targetAdultUid !== 'local_adult') ||
              (fr.requesterAdultUid === targetAdultUid && targetAdultUid !== 'local_adult') ||
              fr.recipientChildName.trim().toLowerCase() === targetLabelNorm ||
              fr.requesterChildName.trim().toLowerCase() === targetLabelNorm;
            return (
              matchesOther &&
              (fr.status === 'declined' ||
                fr.status === 'blocked' ||
                fr.blocked ||
                fr.childDeclined ||
                getNormalizedChildConsent(fr) === 'declined')
            );
          });
          if (isBlocked || hasPriorDeclineOrBlock) {
            return {
              ok: false,
              message: "This invitation can't be sent right now. Everyone gets to choose who they connect with.",
            };
          }

          const fr: FriendRequest = {
            requestId: makeSafeId('fr'),
            inviteId: localMatch.inviteId,
            requesterAdultUid: adultUser?.uid || 'local_adult',
            requesterChildName: activeChild.displayName,
            recipientAdultUid: localMatch.createdByAdultUid,
            recipientChildName: localMatch.label,
            requesterAdultApproved: false,
            recipientAdultApproved: false,
            adultAuthorizationStatus: 'pending',
            recipientChildConsent: 'pending',
            childDeclined: false,
            requesterChildWithdrawn: false,
            endedBy: '',
            blocked: false,
            status: 'pending',
            createdAtMs: Date.now(),
          };
          await localStore.saveFriendRequest(fr);
          setFriendRequests((prev) => [fr, ...prev]);
          await recordActivity(
            'friend',
            `Pending friend invitation created with ${localMatch.label}. Needs adult approval and child acceptance.`,
          );
          await dispatchAdultNotification({
            type: 'friend_request',
            childId: activeChild.childId,
            childNickname: activeChild.displayName.split(' ')[0].slice(0, 40),
            mediaId: '',
            mediaTitle: 'Friend Connection',
            commentId: fr.requestId,
            commentText: `Pending request to connect with ${localMatch.label}. Needs both adult authorization and child acceptance.`,
            moderationReason: 'Dual-consent friendship required.',
          });
          return {
            ok: true,
            message: `Pending invitation sent for ${localMatch.label}! Nothing becomes active until grown-ups approve and the child chooses to accept.`,
          };
        }

        if (localMatch.inviteType === 'adult_to_child') {
          await selectChildByLabel(localMatch.label);
          if (isVerifiedCloudReady) {
            await syncNow();
          }
          return {
            ok: true,
            message: `Device paired for ${localMatch.label}!`,
          };
        }

        return {
          ok: true,
          message: `Verified ${localMatch.inviteType.replace(/_/g, ' ')} link for "${localMatch.label}".`,
        };
      }

      // Remote cloud redemption when signed in (supports both inviteId AND shortCode!)
      if (isVerifiedCloudReady && adultUser && (inviteId || shortCode)) {
        const labelNorm = (parsed.childName || '').trim().toLowerCase();
        if (
          labelNorm &&
          blockedAccounts.some((b) => b.blockedLabel.trim().toLowerCase() === labelNorm)
        ) {
          return {
            ok: false,
            message: "This invitation can't be sent right now. Everyone gets to choose who they connect with.",
          };
        }
        try {
          const {invitation, friendRequest} = await redeemCloudQrInvitation(
            {inviteId, shortCode},
            adultUser.uid,
            activeChild.displayName,
          );
          await localStore.saveInvitation(invitation);
          if (friendRequest) {
            const otherUid = friendRequest.recipientAdultUid;
            const otherLabelNorm = friendRequest.recipientChildName.trim().toLowerCase();
            const blockedNow = blockedAccounts.some(
              (b) =>
                b.blockedAdultUid === otherUid ||
                b.blockedLabel.trim().toLowerCase() === otherLabelNorm,
            );
            const declinedBefore = friendRequests.some(
              (fr) =>
                fr.requestId !== friendRequest.requestId &&
                (fr.requesterAdultUid === otherUid || fr.recipientAdultUid === otherUid) &&
                (fr.status === 'declined' ||
                  fr.status === 'blocked' ||
                  fr.blocked ||
                  fr.childDeclined ||
                  getNormalizedChildConsent(fr) === 'declined'),
            );
            if (blockedNow || declinedBefore) {
              // Immediately close repeated invitation without exposing private decline reason
              const closed = await updateCloudFriendRequest(
                friendRequest,
                adultUser.uid,
                blockedNow ? 'block' : 'withdraw_child',
              ).catch(() => ({
                ...friendRequest,
                status: blockedNow ? ('blocked' as const) : ('withdrawn' as const),
                blocked: blockedNow,
                requesterChildWithdrawn: !blockedNow,
              }));
              await localStore.saveFriendRequest(closed);
              setFriendRequests((prev) => [closed, ...prev]);
              return {
                ok: false,
                message: "This invitation can't be sent right now. Everyone gets to choose who they connect with.",
              };
            }
            await localStore.saveFriendRequest(friendRequest);
            setFriendRequests((prev) => [friendRequest, ...prev]);
            await dispatchAdultNotification({
              type: 'friend_request',
              childId: activeChild.childId,
              childNickname: activeChild.displayName.split(' ')[0].slice(0, 40),
              mediaId: '',
              mediaTitle: 'Friend Connection',
              commentId: friendRequest.requestId,
              commentText: `Pending invitation to connect with ${invitation.label}. Needs both adult authorization and child acceptance.`,
              moderationReason: 'Dual-consent friendship required.',
            });
          }
          if (invitation.inviteType === 'adult_to_child') {
            await syncNow();
            await selectChildByLabel(invitation.label || parsed.childName);
            return {
              ok: true,
              message: `Paired this device for ${invitation.label}! Family videos and limits are synced.`,
            };
          }
          return {
            ok: true,
            message:
              invitation.inviteType === 'child_to_child'
                ? 'Pending invitation sent! Grown-ups approve first, then the child chooses whether to accept.'
                : `Verified single-use invite for ${invitation.label}.`,
          };
        } catch (err) {
          return {
            ok: false,
            message: err instanceof Error ? err.message : 'Unable to redeem invitation.',
          };
        }
      }

      return {
        ok: false,
        message: 'Invitation not found locally. Sign in inside Settings → Manage to verify cross-device invites.',
      };
    },
    [
      invitations,
      blockedAccounts,
      friendRequests,
      adultUser,
      isVerifiedCloudReady,
      activeChild,
      recordActivity,
      dispatchAdultNotification,
      selectChildByLabel,
      syncNow,
    ],
  );

  // Auto-complete ?pair= link once verified household adult is signed in on the child device
  useEffect(() => {
    if (!ready || !isVerifiedCloudReady || !adultUser || !pendingPairInvite || pairingInFlightRef.current) {
      return;
    }
    pairingInFlightRef.current = true;
    (async () => {
      try {
        try {
          const {invitation} = await redeemCloudQrInvitation(
            {inviteId: pendingPairInvite.inviteId, shortCode: pendingPairInvite.shortCode},
            adultUser.uid,
            pendingPairInvite.childName || activeChild.displayName,
          );
          await localStore.saveInvitation(invitation);
        } catch {
          // Even if already redeemed or expired on reload, proceed to sync and match child profile
        }
        await syncNow();
        await selectChildByLabel(pendingPairInvite.childName);
        clearPendingPairInvite();
        setAdultUnlocked(false);
        setMode('playground');
        setSection('for-you');
        showToast(
          `Paired for ${pendingPairInvite.childName || 'this device'}! Approved videos and limits are synced.`,
          'success',
        );
      } finally {
        pairingInFlightRef.current = false;
      }
    })();
  }, [
    ready,
    isVerifiedCloudReady,
    adultUser,
    pendingPairInvite,
    activeChild.displayName,
    syncNow,
    selectChildByLabel,
    clearPendingPairInvite,
    showToast,
  ]);

  // Immediately revoke friendship-only content (stories & video shares) when a friendship ends or is blocked
  const revokeContentForFriendship = useCallback(
    async (requestId: string) => {
      const now = Date.now();
      const linkedDeliveries = storyDeliveries.filter(
        (d) => d.friendRequestId === requestId && d.status !== 'revoked',
      );
      for (const d of linkedDeliveries) {
        const revoked: StoryDelivery = {...d, status: 'revoked', updatedAtMs: now};
        await localStore.saveStoryDelivery(revoked);
        if (isVerifiedCloudReady && d.isCloudSynced && adultUser) {
          if (d.senderAdultUid === adultUser.uid) {
            updateCloudStoryDeliveryBySender(d.deliveryId, {
              status: 'revoked',
              creatorRevoked: true,
              storyVersion: d.storyVersion,
              storyTitle: d.storyTitle,
              storyFormat: d.storyFormat,
              expiresAtMs: d.expiresAtMs,
            }).catch(() => undefined);
          } else if (d.recipientAdultUid === adultUser.uid) {
            updateCloudStoryDeliveryByRecipient(d.deliveryId, {
              status: 'revoked',
              recipientFamilyId: familyId,
            }).catch(() => undefined);
          }
        }
      }
      if (linkedDeliveries.length > 0) {
        const revokedIds = new Set(linkedDeliveries.map((d) => d.deliveryId));
        setStoryDeliveries((prev) =>
          prev.map((d) => (revokedIds.has(d.deliveryId) ? {...d, status: 'revoked', updatedAtMs: now} : d)),
        );
      }

      const linkedShares = sharedVideoShares.filter(
        (s) => s.friendRequestId === requestId && s.status !== 'revoked',
      );
      for (const s of linkedShares) {
        const revoked: SharedVideoShare = {...s, status: 'revoked', updatedAtMs: now};
        await localStore.saveSharedVideoShare(revoked);
        if (isVerifiedCloudReady && s.isCloudSynced && adultUser && s.recipientAdultUid === adultUser.uid) {
          updateCloudSharedVideoShare(s.shareId, {
            status: 'revoked',
            approvedMediaId: s.approvedMediaId,
            recipientFamilyId: s.recipientFamilyId || familyId,
            alreadyApprovedInHousehold: s.alreadyApprovedInHousehold,
          }).catch(() => undefined);
        }
      }
      if (linkedShares.length > 0) {
        const revokedShareIds = new Set(linkedShares.map((s) => s.shareId));
        setSharedVideoShares((prev) =>
          prev.map((s) => (revokedShareIds.has(s.shareId) ? {...s, status: 'revoked', updatedAtMs: now} : s)),
        );
      }
    },
    [storyDeliveries, sharedVideoShares, isVerifiedCloudReady, adultUser, familyId],
  );

  // Adult-only authorization step (Approval 1) — NEVER overrides child refusal or substitutes for child consent
  const respondFriendRequest = useCallback(
    async (requestId: string, action: 'approve' | 'decline' | 'revoke') => {
      const target = friendRequests.find((f) => f.requestId === requestId);
      if (!target) return;

      const currentChildConsent = getNormalizedChildConsent(target);
      if (
        action === 'approve' &&
        (target.childDeclined ||
          currentChildConsent === 'declined' ||
          target.status === 'declined' ||
          target.status === 'withdrawn' ||
          target.status === 'blocked' ||
          target.blocked)
      ) {
        showToast('A child refusal or closed invitation cannot be overridden.', 'warning');
        return;
      }

      const cloudAction =
        action === 'approve'
          ? 'approve_adult'
          : action === 'revoke'
            ? 'revoke_adult'
            : 'reject_adult';

      if (adultUser && isOnline && target.isCloudSynced) {
        try {
          const updated = await updateCloudFriendRequest(target, adultUser.uid, cloudAction);
          await localStore.saveFriendRequest(updated);
          setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
          if (action === 'revoke' || action === 'decline') {
            await revokeContentForFriendship(requestId);
          }
          await recordAudit('friendship', `Adult ${action} on friend request (${target.recipientChildName}).`);
          showToast(
            action === 'decline'
              ? 'Invitation declined.'
              : action === 'revoke'
                ? 'Friendship ended and shared content revoked.'
                : updated.status === 'approved'
                  ? 'Friendship approved! Both adults and child agreed.'
                  : updated.requesterAdultApproved && updated.recipientAdultApproved
                    ? 'Adults approved. Now awaiting child acceptance.'
                    : 'Your adult approval is saved. Waiting for the other adult.',
            'success',
          );
          return;
        } catch {
          showToast('Could not update cloud friend request right now.', 'warning');
          return;
        }
      }

      // Local-first dual-consent update
      const isRecipientLocal =
        target.recipientAdultUid === 'local_adult' || target.recipientAdultUid === adultUser?.uid;
      const updated: FriendRequest = {
        ...target,
        adultAuthorizationStatus: getNormalizedAdultAuthStatus(target),
        recipientChildConsent: currentChildConsent,
        requesterChildWithdrawn: Boolean(target.requesterChildWithdrawn),
        endedBy: target.endedBy || '',
        blocked: Boolean(target.blocked),
      };
      if (action === 'decline') {
        updated.adultAuthorizationStatus = 'rejected';
        updated.status = 'declined';
      } else if (action === 'revoke') {
        updated.endedBy = 'adult';
        updated.status = 'revoked';
      } else if (action === 'approve') {
        if (isRecipientLocal) updated.recipientAdultApproved = true;
        else updated.requesterAdultApproved = true;
        updated.adultAuthorizationStatus =
          updated.requesterAdultApproved && updated.recipientAdultApproved ? 'approved' : 'pending';
        if (
          updated.requesterAdultApproved &&
          updated.recipientAdultApproved &&
          updated.recipientChildConsent === 'accepted' &&
          !updated.childDeclined &&
          !updated.blocked &&
          !updated.requesterChildWithdrawn
        ) {
          updated.status = 'approved';
        }
      }
      await localStore.saveFriendRequest(updated);
      setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
      if (action === 'revoke' || action === 'decline') {
        await revokeContentForFriendship(requestId);
      }
      await recordAudit(
        'friendship',
        `Adult ${action} on friend request (${target.requesterChildName} ↔ ${target.recipientChildName}).`,
      );
      showToast(
        action === 'decline'
          ? 'Invitation declined.'
          : action === 'revoke'
            ? 'Friendship ended and shared content revoked.'
            : isFriendshipActive(updated)
              ? 'Friendship approved! Both adults and child agreed.'
              : updated.requesterAdultApproved && updated.recipientAdultApproved
                ? 'Adults approved. Now awaiting child acceptance.'
                : 'Your adult approval is saved. Waiting for the other adult.',
        'success',
      );
    },
    [friendRequests, adultUser, isOnline, revokeContentForFriendship, recordAudit, showToast],
  );

  // Child-facing independent consent step (Approval 2) — declining needs NO adult permission or explanation
  const respondFriendInvitationAsChild = useCallback(
    async (requestId: string, decision: 'accept' | 'decline') => {
      const target = friendRequests.find((f) => f.requestId === requestId);
      if (!target) return;

      const currentChildConsent = getNormalizedChildConsent(target);
      if (
        decision === 'accept' &&
        (target.childDeclined ||
          currentChildConsent === 'declined' ||
          target.status === 'declined' ||
          target.status === 'withdrawn' ||
          target.status === 'blocked' ||
          target.blocked)
      ) {
        return;
      }

      if (adultUser && isOnline && target.isCloudSynced) {
        try {
          const updated = await updateCloudFriendRequest(
            target,
            adultUser.uid,
            decision === 'accept' ? 'accept_child' : 'decline_child',
          );
          await localStore.saveFriendRequest(updated);
          setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
          if (decision === 'decline') {
            await revokeContentForFriendship(requestId);
          }
          showToast(
            decision === 'decline'
              ? "All done! You declined the invitation. You never have to explain why."
              : isFriendshipActive(updated)
                ? 'Yay! Friendship approved — you can share safely now.'
                : "Got your yes! Waiting for grown-ups to finish checking before connecting.",
            'success',
          );
          return;
        } catch {
          showToast('Could not save your choice right now. Try again shortly.', 'warning');
          return;
        }
      }

      const updated: FriendRequest = {
        ...target,
        adultAuthorizationStatus: getNormalizedAdultAuthStatus(target),
        requesterChildWithdrawn: Boolean(target.requesterChildWithdrawn),
        endedBy: target.endedBy || '',
        blocked: Boolean(target.blocked),
      };
      if (decision === 'decline') {
        updated.recipientChildConsent = 'declined';
        updated.childDeclined = true;
        updated.status = 'declined';
      } else {
        updated.recipientChildConsent = 'accepted';
        if (
          updated.requesterAdultApproved &&
          updated.recipientAdultApproved &&
          updated.adultAuthorizationStatus === 'approved' &&
          !updated.childDeclined &&
          !updated.blocked &&
          !updated.requesterChildWithdrawn
        ) {
          updated.status = 'approved';
        }
      }
      await localStore.saveFriendRequest(updated);
      setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
      if (decision === 'decline') {
        await revokeContentForFriendship(requestId);
      }
      showToast(
        decision === 'decline'
          ? "All done! You declined the invitation. You never have to explain why."
          : isFriendshipActive(updated)
            ? 'Yay! Friendship approved — you can share safely now.'
            : "Got your yes! Waiting for grown-ups to finish checking before connecting.",
        'success',
      );
    },
    [friendRequests, adultUser, isOnline, revokeContentForFriendship, showToast],
  );

  const withdrawFriendRequest = useCallback(
    async (requestId: string) => {
      const target = friendRequests.find((f) => f.requestId === requestId);
      if (!target) return;

      if (adultUser && isOnline && target.isCloudSynced) {
        try {
          const updated = await updateCloudFriendRequest(target, adultUser.uid, 'withdraw_child');
          await localStore.saveFriendRequest(updated);
          setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
          showToast('Request withdrawn.', 'success');
          return;
        } catch {
          showToast('Could not withdraw request right now.', 'warning');
          return;
        }
      }

      const updated: FriendRequest = {
        ...target,
        requesterChildWithdrawn: true,
        endedBy: 'child_requester',
        status: 'withdrawn',
      };
      await localStore.saveFriendRequest(updated);
      setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
      showToast('Request withdrawn.', 'success');
    },
    [friendRequests, adultUser, isOnline, showToast],
  );

  const endFriendship = useCallback(
    async (requestId: string, by: 'child' | 'adult' = 'child') => {
      const target = friendRequests.find((f) => f.requestId === requestId);
      if (!target) return;
      const isRequester = target.requesterAdultUid === (adultUser?.uid || 'local_adult');

      if (adultUser && isOnline && target.isCloudSynced) {
        try {
          const updated = await updateCloudFriendRequest(
            target,
            adultUser.uid,
            by === 'adult' ? 'revoke_adult' : 'end_child',
          );
          await localStore.saveFriendRequest(updated);
          setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
          await revokeContentForFriendship(requestId);
          await recordAudit('friendship', `Friendship ended by ${by}. Shared content revoked.`);
          showToast('Friendship ended. Shared content access has been removed.', 'success');
          return;
        } catch {
          showToast('Could not end friendship right now.', 'warning');
          return;
        }
      }

      const updated: FriendRequest = {
        ...target,
        endedBy: by === 'adult' ? 'adult' : isRequester ? 'child_requester' : 'child_recipient',
        status: 'revoked',
      };
      await localStore.saveFriendRequest(updated);
      setFriendRequests((prev) => prev.map((f) => (f.requestId === requestId ? updated : f)));
      await revokeContentForFriendship(requestId);
      await recordAudit('friendship', `Friendship ended by ${by}. Shared content revoked.`);
      showToast('Friendship ended. Shared content access has been removed.', 'success');
    },
    [friendRequests, adultUser, isOnline, revokeContentForFriendship, recordAudit, showToast],
  );

  const blockFriendAccount = useCallback(
    async (input: {targetAdultUid: string; targetLabel: string; requestId?: string}) => {
      const cleanLabel = input.targetLabel.trim().slice(0, 60) || 'Account';
      const existingBlock = blockedAccounts.find(
        (b) =>
          b.blockedAdultUid === input.targetAdultUid ||
          b.blockedLabel.trim().toLowerCase() === cleanLabel.toLowerCase(),
      );
      if (!existingBlock) {
        const entry: BlockedAccount = {
          blockId: makeSafeId('blk'),
          familyId,
          ownerAdultUid: adultUser?.uid || 'local_adult',
          blockedAdultUid: input.targetAdultUid || makeSafeId('acct'),
          blockedLabel: cleanLabel,
          createdAtMs: Date.now(),
        };
        await localStore.saveBlockedAccount(entry);
        setBlockedAccounts((prev) => [entry, ...prev]);
        if (isVerifiedCloudReady && adultUser) {
          syncBlockedAccountToCloud(entry).catch(() => undefined);
        }
      }

      if (input.requestId) {
        const target = friendRequests.find((f) => f.requestId === input.requestId);
        if (target) {
          if (adultUser && isOnline && target.isCloudSynced) {
            updateCloudFriendRequest(target, adultUser.uid, 'block')
              .then(async (updated) => {
                await localStore.saveFriendRequest(updated);
                setFriendRequests((prev) => prev.map((f) => (f.requestId === target.requestId ? updated : f)));
              })
              .catch(() => undefined);
          } else {
            const updated: FriendRequest = {...target, blocked: true, status: 'blocked'};
            await localStore.saveFriendRequest(updated);
            setFriendRequests((prev) => prev.map((f) => (f.requestId === target.requestId ? updated : f)));
          }
          await revokeContentForFriendship(input.requestId);
        }
      }

      await recordAudit('friendship', `Blocked account "${cleanLabel}". Future requests hidden.`);
      showToast(`${cleanLabel} is blocked and cannot send repeat requests.`, 'success');
    },
    [
      blockedAccounts,
      familyId,
      adultUser,
      isVerifiedCloudReady,
      isOnline,
      friendRequests,
      revokeContentForFriendship,
      recordAudit,
      showToast,
    ],
  );

  const unblockFriendAccount = useCallback(
    async (blockId: string) => {
      const target = blockedAccounts.find((b) => b.blockId === blockId);
      if (!target) return;
      await localStore.deleteBlockedAccount(blockId);
      setBlockedAccounts((prev) => prev.filter((b) => b.blockId !== blockId));
      if (isVerifiedCloudReady && target.isCloudSynced) {
        deleteCloudBlockedAccount(blockId).catch(() => undefined);
      }
      await recordAudit('friendship', `Unblocked account "${target.blockedLabel}".`);
      showToast(`${target.blockedLabel} unblocked.`);
    },
    [blockedAccounts, isVerifiedCloudReady, recordAudit, showToast],
  );

  const shareItemWithFriends = useCallback(
    async (input: {
      itemTitle: string;
      itemType: 'video' | 'post';
      friendNames: string[];
      friendRequestIds?: string[];
      media?: CuratedMediaItem;
    }): Promise<{sentCount: number; duplicateCount: number}> => {
      // Strictly limit sharing to already-approved friends!
      const approvedList = friendRequests.filter((fr) => isFriendshipActive(fr));
      const actorFirst = activeChild.displayName.split(' ')[0];

      const targets =
        input.friendRequestIds && input.friendRequestIds.length > 0
          ? approvedList.filter((fr) => input.friendRequestIds!.includes(fr.requestId))
          : approvedList.filter((fr) => {
              const otherName =
                fr.requesterChildName === activeChild.displayName
                  ? fr.recipientChildName
                  : fr.requesterChildName;
              const otherFirst = otherName.split(' ')[0];
              return input.friendNames.some((n) => n.trim().split(' ')[0] === otherFirst);
            });

      if (targets.length === 0) {
        return {sentCount: 0, duplicateCount: 0};
      }

      let sentCount = 0;
      let duplicateCount = 0;
      const sentLabels: string[] = [];

      // If sharing an approved in-app video, create household-scoped pending shares for behind-the-scenes adult approval
      if (input.itemType === 'video' && input.media) {
        const media = input.media;
        if (
          !isCuratedMediaPlayableForChild(media) ||
          media.sourceType === 'direct_upload' ||
          !isTrustedEmbedUrl(media.embedUrl)
        ) {
          showToast(
            media.sourceType === 'direct_upload'
              ? 'Device-uploaded videos stay inside your household playground.'
              : 'Only approved in-app videos can be shared.',
            'warning',
          );
          return {sentCount: 0, duplicateCount: 0};
        }

        const videoKey = `${media.platform}:${media.platformVideoId || media.sourceUrl}`.slice(0, 160);

        for (const fr of targets) {
          const isRequester =
            fr.requesterAdultUid === (adultUser?.uid || 'local_adult') ||
            fr.requesterChildName === activeChild.displayName;
          const recipientAdultUid = isRequester ? fr.recipientAdultUid : fr.requesterAdultUid;
          const recipientChildName = (
            isRequester ? fr.recipientChildName : fr.requesterChildName
          ).slice(0, 40);
          const recipientFirst = recipientChildName.split(' ')[0];

          // Duplicate guard: skip if already shared (pending or approved) between the same sender & recipient for this video
          const alreadyExists = sharedVideoShares.some(
            (s) =>
              s.status !== 'declined' &&
              s.senderChildId === activeChild.childId &&
              s.recipientAdultUid === recipientAdultUid &&
              s.recipientChildName === recipientChildName &&
              s.videoKey === videoKey,
          );
          if (alreadyExists) {
            duplicateCount += 1;
            continue;
          }

          const now = Date.now();
          const shareId = makeSafeId('vshr');
          const share: SharedVideoShare = {
            shareId,
            friendRequestId: fr.requestId,
            senderAdultUid: adultUser?.uid || 'local_adult',
            senderFamilyId: familyId,
            senderChildId: activeChild.childId,
            senderChildNickname: actorFirst.slice(0, 40),
            senderAvatarColor: activeChild.avatarColor,
            recipientAdultUid,
            recipientFamilyId: '',
            recipientChildName,
            videoKey,
            sourceMediaId: media.mediaId,
            sourceUrl: media.sourceUrl,
            platform: media.platform,
            platformVideoId: media.platformVideoId,
            embedUrl: media.embedUrl,
            title: media.title,
            authorName: media.authorName,
            thumbnailUrl: media.thumbnailUrl,
            category: media.category,
            aspectRatio: media.aspectRatio,
            status: 'pending',
            approvedMediaId: '',
            alreadyApprovedInHousehold: false,
            createdAtMs: now,
            updatedAtMs: now,
          };

          await localStore.saveSharedVideoShare(share);
          setSharedVideoShares((prev) => [share, ...prev]);

          if (isVerifiedCloudReady && adultUser && fr.isCloudSynced) {
            syncSharedVideoShareToCloud(share)
              .then(async () => {
                const synced = {...share, isCloudSynced: true};
                await localStore.saveSharedVideoShare(synced);
                setSharedVideoShares((prev) =>
                  prev.map((s) => (s.shareId === shareId ? synced : s)),
                );
              })
              .catch(() => undefined);
          }

          // Behind-the-scenes adult notification for the receiving household (in local mode or same-device household, notify right away)
          if (!isVerifiedCloudReady || recipientAdultUid === adultUser?.uid) {
            await dispatchAdultNotification({
              type: 'video_share_request',
              childId: activeChild.childId,
              childNickname: actorFirst,
              mediaId: media.mediaId,
              mediaTitle: media.title,
              commentId: shareId,
              commentText: `${actorFirst} shared "${media.title}" with ${recipientChildName}. Preview and approve or decline for your household.`,
              moderationReason:
                'Receiving household approval required before the child can watch or see a notification.',
            });
          }

          sentCount += 1;
          sentLabels.push(recipientFirst);
        }

        if (sentCount > 0) {
          const label =
            sentLabels.length === 1
              ? sentLabels[0]
              : `${sentLabels.slice(0, -1).join(', ')} and ${sentLabels[sentLabels.length - 1]}`;
          // Keep child-facing feedback friendly and free of any approval/moderation language!
          await recordAudit(
            'sharing',
            `${actorFirst} shared "${media.title}" with ${label} (pending receiving household approval).`,
            actorFirst,
          );
          showToast(`Sent to ${label}!`, 'success');
        } else if (duplicateCount > 0) {
          showToast('You already shared this video with them!', 'neutral');
        }

        return {sentCount, duplicateCount};
      }

      // Non-media circle post share (stays strictly within approved friend circle)
      const labels = targets.map((fr) =>
        (fr.requesterChildName === activeChild.displayName
          ? fr.recipientChildName
          : fr.requesterChildName
        ).split(' ')[0],
      );
      const recipientsLabel =
        labels.length === 1
          ? labels[0]
          : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
      await recordActivity('share', `${actorFirst} shared "${input.itemTitle}" with ${recipientsLabel}.`);
      await recordAudit(
        'sharing',
        `${actorFirst} shared approved ${input.itemType} "${input.itemTitle}" with ${recipientsLabel}.`,
        actorFirst,
      );
      showToast(`Sent to ${recipientsLabel}!`, 'success');
      return {sentCount: labels.length, duplicateCount: 0};
    },
    [
      friendRequests,
      activeChild,
      adultUser,
      familyId,
      sharedVideoShares,
      isVerifiedCloudReady,
      dispatchAdultNotification,
      recordActivity,
      recordAudit,
      showToast,
    ],
  );

  const previewSharedVideoShare = useCallback(
    (share: SharedVideoShare) => {
      if (!isTrustedEmbedUrl(share.embedUrl)) {
        showToast('This video cannot be previewed inside the app.', 'warning');
        return;
      }
      setAdultPreviewMedia({
        mediaId: `preview_${share.shareId}`,
        familyId: share.senderFamilyId,
        ownerAdultUid: share.senderAdultUid,
        sourceType: 'external_url',
        sourceUrl: share.sourceUrl,
        platform: share.platform,
        platformVideoId: share.platformVideoId,
        embedUrl: share.embedUrl,
        title: share.title,
        description: '',
        authorName: share.authorName,
        thumbnailUrl: share.thumbnailUrl,
        category: share.category,
        aspectRatio: share.aspectRatio,
        mimeType: '',
        fileName: '',
        fileSizeBytes: 0,
        durationSec: 0,
        pinned: false,
        enabled: false,
        favorite: false,
        embeddable: true,
        embedNote: '',
        approvalStatus: 'pending_approval',
        reviewerNote: '',
        reviewedAtMs: 0,
        createdAtMs: share.createdAtMs,
        updatedAtMs: share.updatedAtMs,
      });
    },
    [showToast],
  );

  const reviewSharedVideoShare = useCallback(
    async (
      shareId: string,
      action: 'approve' | 'decline' | 'revoke',
      noteOrOptions: string | {note?: string; reasonCategory?: ReviewReasonCategory} = '',
    ) => {
      const share = sharedVideoShares.find((s) => s.shareId === shareId);
      if (!share) return;
      if (isVerifiedCloudReady && adultUser && share.recipientAdultUid !== adultUser.uid) {
        showToast('Only the receiving household adult can review this video.', 'warning');
        return;
      }

      const now = Date.now();
      const reviewerUid = adultUser?.uid || 'local_adult';
      const reviewerName = (adultUser?.displayName || 'Adult Guardian').slice(0, 80);
      const rawNote =
        typeof noteOrOptions === 'string' ? noteOrOptions : noteOrOptions.note || '';
      const rawCategory =
        typeof noteOrOptions === 'string' ? '' : noteOrOptions.reasonCategory || '';
      const cleanNote = rawNote.trim().slice(0, 400);
      const cleanCategory =
        action === 'approve' ? '' : normalizeReviewReasonCategory(rawCategory);
      const linkedNotif = adultNotifications.find(
        (n) => n.type === 'video_share_request' && n.commentId === shareId,
      );

      if (action === 'decline' || action === 'revoke') {
        const nextStatus = action === 'revoke' ? 'revoked' : 'declined';
        const updatedShare: SharedVideoShare = {
          ...share,
          status: nextStatus,
          recipientFamilyId: familyId,
          reviewReasonCategory: cleanCategory,
          reviewerNote: cleanNote,
          updatedAtMs: now,
        };
        await localStore.saveSharedVideoShare(updatedShare);
        setSharedVideoShares((prev) =>
          prev.map((s) => (s.shareId === shareId ? updatedShare : s)),
        );
        if (isVerifiedCloudReady && share.isCloudSynced) {
          updateCloudSharedVideoShare(shareId, {
            status: nextStatus,
            approvedMediaId: action === 'revoke' ? share.approvedMediaId : '',
            recipientFamilyId: familyId,
            alreadyApprovedInHousehold: share.alreadyApprovedInHousehold,
          }).catch(() => undefined);
        }
        // If revoking a previously approved video that was added solely for this share, disable it in this household!
        if (action === 'revoke' && share.approvedMediaId && !share.alreadyApprovedInHousehold) {
          const media = curatedMedia.find((m) => m.mediaId === share.approvedMediaId);
          if (media) {
            const disabled: CuratedMediaItem = {...media, enabled: false, updatedAtMs: now};
            await localStore.saveCuratedMedia(disabled);
            setCuratedMedia((prev) =>
              prev.map((m) => (m.mediaId === media.mediaId ? disabled : m)),
            );
            if (isVerifiedCloudReady && media.isCloudSynced) {
              updateCloudCuratedMedia(media.mediaId, {enabled: false}).catch(() => undefined);
            }
          }
          if (activePlayerMedia?.mediaId === share.approvedMediaId) {
            setActivePlayerMedia(null);
          }
        }
        if (linkedNotif) {
          await markNotificationRead(linkedNotif.notificationId, true);
        }
        await recordApprovalHistory({
          contentType: 'video_share',
          contentId: shareId,
          contentTitle: share.title,
          contentFormat: 'video',
          childId: share.senderChildId,
          childName: share.senderChildNickname,
          action: action === 'revoke' ? 'revoked' : 'rejected',
          note: cleanNote || (action === 'revoke' ? 'Revoked for this household.' : 'Declined for this household.'),
          reasonCategory: cleanCategory,
          version: 1,
          reviewerAdultUid: reviewerUid,
          reviewerName,
        });
        await recordAudit(
          'sharing',
          action === 'revoke'
            ? `Revoked approved video "${share.title}" from ${share.senderChildNickname}. Child access removed.`
            : `Declined friend-shared video "${share.title}" from ${share.senderChildNickname}. Child was not notified.`,
        );
        // Deliberately NO child notification on decline or revoke!
        showToast(
          action === 'revoke'
            ? 'Video access revoked for your household.'
            : 'Video declined for your household.',
        );
        return;
      }

      // APPROVE strictly for THIS household only
      const existingMatch = curatedMedia.find(
        (m) =>
          m.sourceUrl === share.sourceUrl ||
          (share.platformVideoId &&
            m.platform === share.platform &&
            m.platformVideoId === share.platformVideoId),
      );

      let approvedMediaId = '';
      let alreadyApprovedInHousehold = false;

      if (existingMatch) {
        approvedMediaId = existingMatch.mediaId;
        alreadyApprovedInHousehold =
          existingMatch.enabled && existingMatch.approvalStatus === 'approved';
        if (!alreadyApprovedInHousehold) {
          const reEnabled: CuratedMediaItem = {
            ...existingMatch,
            approvalStatus: 'approved',
            enabled: true,
            reviewerNote: '',
            reviewedAtMs: now,
            updatedAtMs: now,
          };
          await localStore.saveCuratedMedia(reEnabled);
          setCuratedMedia((prev) =>
            prev.map((m) => (m.mediaId === existingMatch.mediaId ? reEnabled : m)),
          );
          if (isVerifiedCloudReady && existingMatch.isCloudSynced) {
            updateCloudCuratedMedia(
              existingMatch.mediaId,
              {
                approvalStatus: 'approved',
                enabled: true,
                reviewerNote: '',
                reviewedAtMs: now,
              },
              reEnabled,
            ).catch(() => undefined);
          }
        }
      } else {
        approvedMediaId = makeSafeId('med');
        const newMedia: CuratedMediaItem = {
          mediaId: approvedMediaId,
          familyId,
          ownerAdultUid: adultUser?.uid || 'local_adult',
          sourceType: 'external_url',
          sourceUrl: share.sourceUrl,
          platform: share.platform,
          platformVideoId: share.platformVideoId,
          embedUrl: share.embedUrl,
          title: share.title,
          description: '',
          authorName: share.authorName,
          thumbnailUrl: share.thumbnailUrl,
          category: share.category,
          aspectRatio: share.aspectRatio,
          mimeType: '',
          fileName: '',
          fileSizeBytes: 0,
          durationSec: 0,
          pinned: false,
          enabled: true,
          favorite: false,
          embeddable: true,
          embedNote: '',
          approvalStatus: 'approved',
          reviewerNote: '',
          reviewedAtMs: now,
          createdAtMs: now,
          updatedAtMs: now,
        };
        await localStore.saveCuratedMedia(newMedia);
        setCuratedMedia((prev) => [newMedia, ...prev]);
        if (isVerifiedCloudReady && adultUser) {
          // Respect fail-closed Firestore create rules (pending_approval + disabled), then immediately mark approved.
          syncCuratedMediaToCloud({
            ...newMedia,
            approvalStatus: 'pending_approval',
            enabled: false,
            reviewerNote: '',
            reviewedAtMs: 0,
          })
            .then(async () => {
              await updateCloudCuratedMedia(
                approvedMediaId,
                {
                  approvalStatus: 'approved',
                  enabled: true,
                  reviewerNote: '',
                  reviewedAtMs: now,
                },
                newMedia,
              );
              const synced = {...newMedia, isCloudSynced: true};
              await localStore.saveCuratedMedia(synced);
              setCuratedMedia((prev) =>
                prev.map((m) => (m.mediaId === approvedMediaId ? synced : m)),
              );
            })
            .catch(() => undefined);
        }
      }

      const updatedShare: SharedVideoShare = {
        ...share,
        status: 'approved',
        approvedMediaId,
        recipientFamilyId: familyId,
        alreadyApprovedInHousehold,
        updatedAtMs: now,
      };
      await localStore.saveSharedVideoShare(updatedShare);
      setSharedVideoShares((prev) =>
        prev.map((s) => (s.shareId === shareId ? updatedShare : s)),
      );
      if (isVerifiedCloudReady && share.isCloudSynced) {
        updateCloudSharedVideoShare(shareId, {
          status: 'approved',
          approvedMediaId,
          recipientFamilyId: familyId,
          alreadyApprovedInHousehold,
        }).catch(() => undefined);
      }

      if (linkedNotif) {
        await markNotificationRead(linkedNotif.notificationId, true);
      }

      // Match receiving child profile if present in this household
      const matchedChild = childrenProfiles.find(
        (c) =>
          c.displayName.toLowerCase() === share.recipientChildName.toLowerCase() ||
          c.displayName.split(' ')[0].toLowerCase() ===
            share.recipientChildName.split(' ')[0].toLowerCase(),
      );

      // Deliver friendly child notification ONLY after receiving household approval!
      await dispatchChildNotification({
        recipientChildId: matchedChild?.childId || '',
        type: 'video_shared',
        actorNickname: share.senderChildNickname,
        actorAvatarColor: share.senderAvatarColor,
        title: share.title,
        message: `${share.senderChildNickname} shared a video with you!`,
        mediaId: approvedMediaId,
        shareId: share.shareId,
        dedupeKey: `share_${share.shareId}`,
      });

      await recordApprovalHistory({
        contentType: 'video_share',
        contentId: shareId,
        contentTitle: share.title,
        contentFormat: 'video',
        childId: share.senderChildId,
        childName: share.senderChildNickname,
        action: 'approved',
        note: cleanNote || `Approved for ${share.recipientChildName}'s household.`,
        version: 1,
        reviewerAdultUid: reviewerUid,
        reviewerName,
      });
      await recordAudit(
        'sharing',
        alreadyApprovedInHousehold
          ? `Confirmed already-approved video "${share.title}" shared by ${share.senderChildNickname}.`
          : `Approved friend-shared video "${share.title}" from ${share.senderChildNickname} for this household.`,
      );
      showToast(
        alreadyApprovedInHousehold
          ? `Already in your feed — notified ${share.recipientChildName.split(' ')[0]}!`
          : `Approved "${share.title}" for your household!`,
        'success',
      );
    },
    [
      sharedVideoShares,
      isVerifiedCloudReady,
      adultUser,
      adultNotifications,
      familyId,
      curatedMedia,
      activePlayerMedia,
      recordApprovalHistory,
      childrenProfiles,
      markNotificationRead,
      dispatchChildNotification,
      recordAudit,
      showToast,
    ],
  );

  const markChildNotificationRead = useCallback(
    async (notificationId: string, read = true) => {
      const target = childNotifications.find((n) => n.notificationId === notificationId);
      if (!target) return;
      const updated = {...target, read, updatedAtMs: Date.now()};
      await localStore.saveChildNotification(updated);
      setChildNotifications((prev) =>
        prev.map((n) => (n.notificationId === notificationId ? updated : n)),
      );
      if (isVerifiedCloudReady && target.isCloudSynced) {
        markCloudChildNotificationRead(notificationId, read, target.storyId || '').catch(() => undefined);
      }
    },
    [childNotifications, isVerifiedCloudReady],
  );

  const markAllChildNotificationsRead = useCallback(async () => {
    const unread = visibleChildNotifications.filter((n) => !n.read);
    const now = Date.now();
    const unreadIds = new Set(unread.map((u) => u.notificationId));
    for (const n of unread) {
      const updated = {...n, read: true, updatedAtMs: now};
      await localStore.saveChildNotification(updated);
      if (isVerifiedCloudReady && n.isCloudSynced) {
        markCloudChildNotificationRead(n.notificationId, true, n.storyId || '').catch(() => undefined);
      }
    }
    setChildNotifications((prev) =>
      prev.map((n) => (unreadIds.has(n.notificationId) ? {...n, read: true, updatedAtMs: now} : n)),
    );
  }, [visibleChildNotifications, isVerifiedCloudReady]);

  const openSharedVideoNotification = useCallback(
    async (notif: ChildNotification): Promise<boolean> => {
      await markChildNotificationRead(notif.notificationId, true);

      if (notif.type === 'story_shared' && notif.storyId) {
        return openStoryById(notif.storyId, false);
      }

      if (notif.shareId) {
        const share = sharedVideoShares.find((s) => s.shareId === notif.shareId);
        const householdOwns = !isVerifiedCloudReady || share?.recipientAdultUid === adultUser?.uid;
        const fr = share ? friendRequests.find((f) => f.requestId === share.friendRequestId) : undefined;
        const friendActive = !fr || isFriendshipActive(fr);
        if (share && share.status === 'approved' && householdOwns && friendActive && share.approvedMediaId) {
          const media = curatedMedia.find(
            (m) => m.mediaId === share.approvedMediaId && isCuratedMediaPlayableForChild(m),
          );
          if (media) {
            setActivePlayerMedia(media);
            return true;
          }
        }
        showToast('That video is not available in your feed right now.');
        return false;
      }

      if (notif.mediaId) {
        const media = curatedMedia.find(
          (m) => m.mediaId === notif.mediaId && isCuratedMediaPlayableForChild(m),
        );
        if (media) {
          setActivePlayerMedia(media);
          return true;
        }
      }

      if (notif.postId) {
        const post = sharedPosts.find(
          (p) =>
            p.postId === notif.postId &&
            p.approvalStatus === 'approved' &&
            (p.isKeepsake || p.expiresAtMs > Date.now()),
        );
        if (post) {
          setSection('friends');
          return true;
        }
      }

      showToast('That video is not available in your feed right now.');
      return false;
    },
    [
      markChildNotificationRead,
      openStoryById,
      curatedMedia,
      sharedVideoShares,
      friendRequests,
      sharedPosts,
      isVerifiedCloudReady,
      adultUser?.uid,
      showToast,
    ],
  );

  const openStoryNotification = useCallback(
    async (notif: ChildNotification): Promise<boolean> => {
      await markChildNotificationRead(notif.notificationId, true);
      if (!notif.storyId) return false;
      return openStoryById(notif.storyId, false);
    },
    [markChildNotificationRead, openStoryById],
  );

  const createFriendStory = useCallback(
    async (input: {
      format: StoryFormat;
      title: string;
      textContent?: string;
      bgColor?: string;
      textColor?: string;
      blob?: Blob;
      mediaDataUrl?: string;
      mimeType?: string;
      durationSec?: number;
      targetFriendRequestIds: string[];
      keepPrivateCopy: boolean;
    }): Promise<FriendStory | null> => {
      if (!activeChild.sharingEnabled) {
        showToast('Sharing is turned off for your profile right now.', 'warning');
        return null;
      }
      // Strictly limit recipients to currently approved friendships
      const validTargets = friendRequests.filter(
        (fr) => isFriendshipActive(fr) && input.targetFriendRequestIds.includes(fr.requestId),
      );
      if (validTargets.length === 0) {
        showToast('Pick at least one approved friend to share your story with.', 'warning');
        return null;
      }

      const now = Date.now();
      const storyId = makeSafeId('story');
      const expiresAtMs = now + 24 * 60 * 60 * 1000;
      const recipientUids = Array.from(
        new Set(
          validTargets.map((fr) =>
            fr.requesterAdultUid === (adultUser?.uid || 'local_adult')
              ? fr.recipientAdultUid
              : fr.requesterAdultUid,
          ),
        ),
      );

      let localMediaCreationId = '';
      if (input.keepPrivateCopy || (input.blob && (!input.mediaDataUrl || input.mediaDataUrl.length === 0))) {
        const localMediaType: MediaType =
          input.format === 'text' ? 'story' : input.format;
        const creation = await saveNewCreation({
          title: input.title.trim() || `${activeChild.displayName}'s Story`,
          caption: (input.textContent || '').trim().slice(0, 500),
          mediaType: localMediaType,
          blob: input.blob,
          mimeType: input.mimeType,
          durationSec: input.durationSec,
          accentTheme: input.format === 'drawing' ? 'coral' : input.format === 'video' ? 'teal' : 'cobalt',
          textContent: input.textContent,
          bgColor: input.bgColor,
          textColor: input.textColor,
        });
        localMediaCreationId = creation.id;
      }

      const story: FriendStory = {
        storyId,
        familyId,
        creatorAdultUid: adultUser?.uid || 'local_adult',
        creatorChildId: activeChild.childId,
        creatorChildNickname: activeChild.displayName.split(' ')[0].slice(0, 40),
        creatorAvatarColor: activeChild.avatarColor,
        format: input.format,
        title: input.title.trim().slice(0, 120) || `${activeChild.displayName.split(' ')[0]}'s Story`,
        textContent: (input.textContent || '').trim().slice(0, 600),
        bgColor: (input.bgColor || '#182334').slice(0, 24),
        textColor: (input.textColor || '#FFFFFF').slice(0, 24),
        mediaDataUrl: input.mediaDataUrl && input.mediaDataUrl.length <= 490000 ? input.mediaDataUrl : '',
        localMediaCreationId,
        mediaMimeType: (input.mimeType || '').slice(0, 80),
        durationSec: Math.max(0, Number(input.durationSec || 0)),
        targetFriendRequestIds: validTargets.map((f) => f.requestId),
        targetRecipientAdultUids: recipientUids,
        stage1ApprovedRecipientUids: [],
        creatorApprovalStatus: 'pending_approval',
        keepPrivateCopy: input.keepPrivateCopy,
        version: 1,
        reviewerNote: '',
        reviewedByAdultUid: '',
        reviewedByAdultName: '',
        reviewedAtMs: 0,
        expiresAtMs,
        createdAtMs: now,
        updatedAtMs: now,
      };

      await localStore.saveStory(story);
      setStories((prev) => [story, ...prev]);

      if (isVerifiedCloudReady && adultUser) {
        syncStoryToCloud(story)
          .then(async () => {
            const synced = {...story, isCloudSynced: true};
            await localStore.saveStory(synced);
            setStories((prev) => prev.map((s) => (s.storyId === storyId ? synced : s)));
          })
          .catch(() => undefined);
      }

      // Stage 1: ONLY notify the creator's supervising adult — never children or receiving households yet!
      const adultNotif: AdultNotification = {
        notificationId: makeSafeId('notif'),
        ownerAdultUid: adultUser?.uid || 'local_adult',
        familyId,
        type: 'content_pending_approval',
        childId: activeChild.childId,
        childNickname: activeChild.displayName.slice(0, 40),
        mediaId: storyId,
        mediaTitle: story.title,
        commentId: storyId,
        commentText: `${activeChild.displayName} created a ${story.format} story "${story.title}" for ${validTargets.length} ${validTargets.length === 1 ? 'friend' : 'friends'}. Preview and approve before sending to friends' households.`,
        moderationReason: 'Mandatory parental approval required before story distribution.',
        read: false,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await localStore.saveAdultNotification(adultNotif);
      setAdultNotifications((prev) => [adultNotif, ...prev]);
      if (isVerifiedCloudReady && adultUser) {
        syncAdultNotificationToCloud(adultNotif).catch(() => undefined);
      }

      await recordApprovalHistory({
        contentType: 'story',
        contentId: storyId,
        contentTitle: story.title,
        contentFormat: story.format,
        childId: activeChild.childId,
        childName: activeChild.displayName,
        action: 'submitted',
        version: 1,
        note: `Submitted ${story.format} story for Stage 1 grown-up approval.`,
      });
      await recordAudit(
        'sharing',
        `Submitted ${story.format} story "${story.title}" by ${activeChild.displayName} for Stage 1 household review.`,
      );
      showToast('Story saved! Waiting for grown-up approval before friends see it.', 'success');
      return story;
    },
    [
      activeChild,
      friendRequests,
      adultUser,
      familyId,
      saveNewCreation,
      isVerifiedCloudReady,
      recordApprovalHistory,
      recordAudit,
      showToast,
    ],
  );

  const editFriendStory = useCallback(
    async (
      storyId: string,
      patch: {
        title?: string;
        textContent?: string;
        bgColor?: string;
        textColor?: string;
        blob?: Blob;
        mediaDataUrl?: string;
        mimeType?: string;
        durationSec?: number;
        targetFriendRequestIds?: string[];
        keepPrivateCopy?: boolean;
      },
    ): Promise<boolean> => {
      const existing = stories.find((s) => s.storyId === storyId);
      if (!existing) return false;
      if (existing.creatorChildId !== activeChild.childId && (!isVerifiedCloudReady || existing.creatorAdultUid !== adultUser?.uid)) {
        showToast('You can only edit your own stories.', 'warning');
        return false;
      }

      const nextTargetIds = patch.targetFriendRequestIds || existing.targetFriendRequestIds;
      const validTargets = friendRequests.filter(
        (fr) => isFriendshipActive(fr) && nextTargetIds.includes(fr.requestId),
      );
      if (validTargets.length === 0) {
        showToast('Choose at least one approved friend.', 'warning');
        return false;
      }

      const now = Date.now();
      const nextVersion = existing.version + 1;
      const recipientUids = Array.from(
        new Set(
          validTargets.map((fr) =>
            fr.requesterAdultUid === (adultUser?.uid || 'local_adult')
              ? fr.recipientAdultUid
              : fr.requesterAdultUid,
          ),
        ),
      );

      let localMediaCreationId = existing.localMediaCreationId;
      if (patch.blob) {
        const localMediaType: MediaType = existing.format === 'text' ? 'story' : existing.format;
        const creation = await saveNewCreation({
          title: (patch.title || existing.title).trim(),
          caption: (patch.textContent ?? existing.textContent).trim().slice(0, 500),
          mediaType: localMediaType,
          blob: patch.blob,
          mimeType: patch.mimeType || existing.mediaMimeType,
          durationSec: patch.durationSec ?? existing.durationSec,
          accentTheme: existing.format === 'drawing' ? 'coral' : existing.format === 'video' ? 'teal' : 'cobalt',
          textContent: patch.textContent ?? existing.textContent,
          bgColor: patch.bgColor ?? existing.bgColor,
          textColor: patch.textColor ?? existing.textColor,
        });
        localMediaCreationId = creation.id;
      }

      const updated: FriendStory = {
        ...existing,
        title: (patch.title ?? existing.title).trim().slice(0, 120) || existing.title,
        textContent: (patch.textContent ?? existing.textContent).trim().slice(0, 600),
        bgColor: (patch.bgColor ?? existing.bgColor).slice(0, 24),
        textColor: (patch.textColor ?? existing.textColor).slice(0, 24),
        mediaDataUrl:
          patch.mediaDataUrl !== undefined
            ? patch.mediaDataUrl.length <= 490000
              ? patch.mediaDataUrl
              : ''
            : existing.mediaDataUrl,
        localMediaCreationId,
        mediaMimeType: (patch.mimeType ?? existing.mediaMimeType).slice(0, 80),
        durationSec: patch.durationSec ?? existing.durationSec,
        targetFriendRequestIds: validTargets.map((f) => f.requestId),
        targetRecipientAdultUids: recipientUids,
        // Editing resets Stage 1 approval and clears Stage 2 access & reviewer metadata immediately!
        stage1ApprovedRecipientUids: [],
        creatorApprovalStatus: 'pending_approval',
        keepPrivateCopy: patch.keepPrivateCopy ?? existing.keepPrivateCopy,
        version: nextVersion,
        reviewerNote: '',
        reviewReasonCategory: '',
        reviewedByAdultUid: '',
        reviewedByAdultName: '',
        reviewedAtMs: 0,
        expiresAtMs: now + 24 * 60 * 60 * 1000,
        updatedAtMs: now,
      };

      await localStore.saveStory(updated);
      setStories((prev) => prev.map((s) => (s.storyId === storyId ? updated : s)));
      if (isVerifiedCloudReady && existing.isCloudSynced) {
        updateCloudStory(storyId, {
          title: updated.title,
          textContent: updated.textContent,
          bgColor: updated.bgColor,
          textColor: updated.textColor,
          mediaDataUrl: updated.mediaDataUrl,
          localMediaCreationId: updated.localMediaCreationId,
          mediaMimeType: updated.mediaMimeType,
          durationSec: updated.durationSec,
          targetFriendRequestIds: updated.targetFriendRequestIds,
          targetRecipientAdultUids: updated.targetRecipientAdultUids,
          stage1ApprovedRecipientUids: [],
          creatorApprovalStatus: 'pending_approval',
          keepPrivateCopy: updated.keepPrivateCopy,
          version: nextVersion,
          expiresAtMs: updated.expiresAtMs,
          reviewerNote: '',
          reviewReasonCategory: '',
          reviewedByAdultUid: '',
          reviewedByAdultName: '',
          reviewedAtMs: 0,
        }).catch(() => undefined);
      }

      // Reset all existing deliveries for this story so stale approvals cannot leak the edited version!
      const affected = storyDeliveries.filter((d) => d.storyId === storyId);
      for (const deliv of affected) {
        const reset: StoryDelivery = {
          ...deliv,
          storyVersion: nextVersion,
          storyTitle: updated.title,
          storyFormat: updated.format,
          status: 'pending_approval',
          creatorRevoked: false,
          expiresAtMs: updated.expiresAtMs,
          updatedAtMs: now,
        };
        await localStore.saveStoryDelivery(reset);
        setStoryDeliveries((prev) =>
          prev.map((d) => (d.deliveryId === deliv.deliveryId ? reset : d)),
        );
        if (isVerifiedCloudReady && deliv.isCloudSynced) {
          updateCloudStoryDeliveryBySender(deliv.deliveryId, {
            status: 'pending_approval',
            creatorRevoked: false,
            storyVersion: nextVersion,
            storyTitle: updated.title,
            storyFormat: updated.format,
            expiresAtMs: updated.expiresAtMs,
          }).catch(() => undefined);
        }
      }

      // Notify creator adult to re-approve the modified version
      const adultNotif: AdultNotification = {
        notificationId: makeSafeId('notif'),
        ownerAdultUid: adultUser?.uid || 'local_adult',
        familyId,
        type: 'content_pending_approval',
        childId: activeChild.childId,
        childNickname: activeChild.displayName.slice(0, 40),
        mediaId: storyId,
        mediaTitle: updated.title,
        commentId: storyId,
        commentText: `${activeChild.displayName} edited story "${updated.title}" (v${nextVersion}). Review and approve again before friends see the update.`,
        moderationReason: 'Edited stories always require fresh Stage 1 & Stage 2 approval.',
        read: false,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await localStore.saveAdultNotification(adultNotif);
      setAdultNotifications((prev) => [adultNotif, ...prev]);
      if (isVerifiedCloudReady && adultUser) {
        syncAdultNotificationToCloud(adultNotif).catch(() => undefined);
      }

      await recordApprovalHistory({
        contentType: 'story',
        contentId: storyId,
        contentTitle: updated.title,
        contentFormat: updated.format,
        childId: activeChild.childId,
        childName: activeChild.displayName,
        action: 'resubmitted',
        version: nextVersion,
        note: 'Edited story — reset to grown-up approval.',
      });
      await recordAudit(
        'sharing',
        `Edited story "${updated.title}" (v${nextVersion}) — reset to Stage 1 approval.`,
      );
      showToast('Story updated! Waiting for grown-up approval again.', 'success');
      return true;
    },
    [
      stories,
      storyDeliveries,
      friendRequests,
      activeChild,
      adultUser,
      familyId,
      saveNewCreation,
      isVerifiedCloudReady,
      recordApprovalHistory,
      recordAudit,
      showToast,
    ],
  );

  const deleteFriendStory = useCallback(
    async (storyId: string) => {
      const target = stories.find((s) => s.storyId === storyId);
      if (!target) return;
      await localStore.deleteStory(storyId);
      setStories((prev) => prev.filter((s) => s.storyId !== storyId));
      if (activeViewerStory?.story.storyId === storyId) setActiveViewerStory(null);
      if (isVerifiedCloudReady && target.isCloudSynced) {
        deleteCloudStory(storyId).catch(() => undefined);
      }

      const linkedDelivs = storyDeliveries.filter((d) => d.storyId === storyId);
      const now = Date.now();
      for (const d of linkedDelivs) {
        const revoked: StoryDelivery = {
          ...d,
          status: 'revoked',
          creatorRevoked: true,
          updatedAtMs: now,
        };
        await localStore.saveStoryDelivery(revoked);
        setStoryDeliveries((prev) =>
          prev.map((x) => (x.deliveryId === d.deliveryId ? revoked : x)),
        );
        if (isVerifiedCloudReady && d.isCloudSynced) {
          updateCloudStoryDeliveryBySender(d.deliveryId, {
            status: 'revoked',
            creatorRevoked: true,
            storyVersion: d.storyVersion,
            storyTitle: d.storyTitle,
            storyFormat: d.storyFormat,
            expiresAtMs: d.expiresAtMs,
          }).catch(() => undefined);
        }
      }

      await recordApprovalHistory({
        contentType: 'story',
        contentId: storyId,
        contentTitle: target.title,
        contentFormat: target.format,
        childId: target.creatorChildId,
        childName: target.creatorChildNickname,
        action: 'withdrawn',
        version: target.version || 1,
        note: 'Story withdrawn/removed.',
      });
      showToast('Story removed.');
    },
    [
      stories,
      storyDeliveries,
      activeViewerStory,
      isVerifiedCloudReady,
      recordApprovalHistory,
      showToast,
    ],
  );

  const withdrawStory = deleteFriendStory;

  const reviewStoryCreatorApproval = useCallback(
    async (
      storyId: string,
      action: 'approve' | 'reject' | 'request_changes' | 'decline' | 'revoke',
      noteOrOptions: string | {note?: string; reasonCategory?: ReviewReasonCategory} = '',
    ) => {
      const story = stories.find((s) => s.storyId === storyId);
      if (!story) return;
      if (isVerifiedCloudReady && adultUser && story.creatorAdultUid !== adultUser.uid) {
        showToast('Only the creator household adult can review this stage.', 'warning');
        return;
      }

      const now = Date.now();
      const reviewerUid = adultUser?.uid || 'local_adult';
      const reviewerName = (adultUser?.displayName || 'Adult Guardian').slice(0, 80);
      const rawNote =
        typeof noteOrOptions === 'string' ? noteOrOptions : noteOrOptions.note || '';
      const rawCategory =
        typeof noteOrOptions === 'string' ? '' : noteOrOptions.reasonCategory || '';
      const cleanNote = rawNote.trim().slice(0, 400);
      const cleanCategory =
        action === 'approve' ? '' : normalizeReviewReasonCategory(rawCategory);
      const linkedNotifs = adultNotifications.filter(
        (n) =>
          (n.type === 'story_creator_approval' || n.type === 'content_pending_approval') &&
          n.commentId === storyId &&
          !n.read,
      );

      if (action === 'decline' || action === 'reject' || action === 'request_changes' || action === 'revoke') {
        const nextStatus: FriendStory['creatorApprovalStatus'] =
          action === 'revoke'
            ? 'revoked'
            : action === 'request_changes'
              ? 'changes_requested'
              : 'rejected';
        const historyAction: ApprovalHistoryAction =
          action === 'revoke'
            ? 'revoked'
            : action === 'request_changes'
              ? 'changes_requested'
              : 'rejected';
        const defaultNote =
          action === 'request_changes'
            ? 'Let’s make a small update together and send this story back for review!'
            : action === 'revoke'
              ? 'A grown-up removed this story from sharing so it stays private.'
              : 'Kept private for now so only you and your household grown-ups can see it.';
        const finalNote = cleanNote || defaultNote;

        const updated: FriendStory = {
          ...story,
          creatorApprovalStatus: nextStatus,
          stage1ApprovedRecipientUids: [],
          reviewerNote: finalNote,
          reviewReasonCategory: cleanCategory,
          reviewedByAdultUid: reviewerUid,
          reviewedByAdultName: reviewerName,
          reviewedAtMs: now,
          updatedAtMs: now,
        };
        await localStore.saveStory(updated);
        setStories((prev) => prev.map((s) => (s.storyId === storyId ? updated : s)));
        if (isVerifiedCloudReady && story.isCloudSynced) {
          updateCloudStory(storyId, {
            creatorApprovalStatus: nextStatus,
            stage1ApprovedRecipientUids: [],
            reviewerNote: finalNote,
            reviewReasonCategory: cleanCategory,
            reviewedByAdultUid: reviewerUid,
            reviewedByAdultName: reviewerName,
            reviewedAtMs: now,
            version: Math.max(1, story.version || 1),
          }).catch(() => undefined);
        }

        // Revoke any existing Stage 2 deliveries immediately
        const linked = storyDeliveries.filter((d) => d.storyId === storyId);
        for (const d of linked) {
          const revDeliv: StoryDelivery = {
            ...d,
            status: 'revoked',
            creatorRevoked: true,
            updatedAtMs: now,
          };
          await localStore.saveStoryDelivery(revDeliv);
          setStoryDeliveries((prev) =>
            prev.map((x) => (x.deliveryId === d.deliveryId ? revDeliv : x)),
          );
          if (isVerifiedCloudReady && d.isCloudSynced) {
            updateCloudStoryDeliveryBySender(d.deliveryId, {
              status: 'revoked',
              creatorRevoked: true,
              storyVersion: d.storyVersion,
              storyTitle: d.storyTitle,
              storyFormat: d.storyFormat,
              expiresAtMs: d.expiresAtMs,
            }).catch(() => undefined);
          }
        }

        for (const ln of linkedNotifs) {
          await markNotificationRead(ln.notificationId, true);
        }
        await recordApprovalHistory({
          contentType: 'story',
          contentId: storyId,
          contentTitle: story.title,
          contentFormat: story.format,
          childId: story.creatorChildId,
          childName: story.creatorChildNickname,
          action: historyAction,
          note: finalNote,
          reasonCategory: cleanCategory,
          version: story.version || 1,
          reviewerAdultUid: reviewerUid,
          reviewerName,
        });
        await recordAudit(
          'sharing',
          `${historyAction} story "${story.title}" at Stage 1.`,
          reviewerName,
        );
        showToast(
          action === 'revoke'
            ? 'Story revoked for all friends.'
            : action === 'request_changes'
              ? 'Sent back to child with your change request.'
              : 'Story kept private — not sent to any friend.',
        );
        return;
      }

      // STAGE 1 APPROVE: Verify friendships are still approved and create independent per-household Stage 2 deliveries!
      const validFriends = friendRequests.filter(
        (fr) => isFriendshipActive(fr) && story.targetFriendRequestIds.includes(fr.requestId),
      );
      if (validFriends.length === 0) {
        showToast('No selected friends are currently approved to receive this story.', 'warning');
        return;
      }

      const approvedUids = Array.from(
        new Set(
          validFriends.map((fr) =>
            fr.requesterAdultUid === reviewerUid ? fr.recipientAdultUid : fr.requesterAdultUid,
          ),
        ),
      );

      // Approved story documents never store prior rejection notes/categories (friend households can read Stage 1 approved stories)
      const updated: FriendStory = {
        ...story,
        creatorApprovalStatus: 'approved',
        stage1ApprovedRecipientUids: approvedUids,
        reviewerNote: '',
        reviewReasonCategory: '',
        reviewedByAdultUid: reviewerUid,
        reviewedByAdultName: reviewerName,
        reviewedAtMs: now,
        updatedAtMs: now,
      };
      await localStore.saveStory(updated);
      setStories((prev) => prev.map((s) => (s.storyId === storyId ? updated : s)));
      if (isVerifiedCloudReady && story.isCloudSynced) {
        updateCloudStory(storyId, {
          creatorApprovalStatus: 'approved',
          stage1ApprovedRecipientUids: approvedUids,
          reviewerNote: '',
          reviewReasonCategory: '',
          reviewedByAdultUid: reviewerUid,
          reviewedByAdultName: reviewerName,
          reviewedAtMs: now,
          version: Math.max(1, story.version || 1),
        }).catch(() => undefined);
      }

      let createdCount = 0;
      for (const fr of validFriends) {
        const isRequesterSelf = fr.requesterAdultUid === reviewerUid;
        const recipientAdultUid = isRequesterSelf ? fr.recipientAdultUid : fr.requesterAdultUid;
        const recipientChildName = isRequesterSelf ? fr.recipientChildName : fr.requesterChildName;
        const deliveryId = `deliv_${storyId}_${recipientAdultUid}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 158);
        const existingDeliv = storyDeliveries.find((d) => d.deliveryId === deliveryId);

        const delivery: StoryDelivery = {
          deliveryId,
          storyId,
          storyVersion: story.version,
          friendRequestId: fr.requestId,
          senderAdultUid: story.creatorAdultUid,
          senderFamilyId: story.familyId,
          senderChildId: story.creatorChildId,
          senderChildNickname: story.creatorChildNickname,
          senderAvatarColor: story.creatorAvatarColor,
          recipientAdultUid,
          recipientFamilyId: '',
          recipientChildName: recipientChildName.slice(0, 40),
          storyTitle: story.title,
          storyFormat: story.format,
          status: 'pending_approval',
          creatorRevoked: false,
          expiresAtMs: story.expiresAtMs,
          createdAtMs: existingDeliv?.createdAtMs || now,
          updatedAtMs: now,
          isCloudSynced: existingDeliv?.isCloudSynced,
        };

        await localStore.saveStoryDelivery(delivery);
        setStoryDeliveries((prev) => {
          const exists = prev.some((d) => d.deliveryId === deliveryId);
          return exists
            ? prev.map((d) => (d.deliveryId === deliveryId ? delivery : d))
            : [delivery, ...prev];
        });
        createdCount += 1;

        if (isVerifiedCloudReady && story.isCloudSynced) {
          if (existingDeliv?.isCloudSynced) {
            updateCloudStoryDeliveryBySender(deliveryId, {
              status: 'pending_approval',
              creatorRevoked: false,
              storyVersion: story.version,
              storyTitle: story.title,
              storyFormat: story.format,
              expiresAtMs: story.expiresAtMs,
            }).catch(() => undefined);
          } else {
            syncStoryDeliveryToCloud(delivery)
              .then(async () => {
                const synced = {...delivery, isCloudSynced: true};
                await localStore.saveStoryDelivery(synced);
                setStoryDeliveries((prev) =>
                  prev.map((d) => (d.deliveryId === deliveryId ? synced : d)),
                );
              })
              .catch(() => undefined);
          }
        }

        // In single-device local demo mode, also drop a Stage 2 notification right into the review queue so the full flow can be tested!
        if (!isVerifiedCloudReady) {
          const demoNotif: AdultNotification = {
            notificationId: makeSafeId('notif'),
            ownerAdultUid: reviewerUid,
            familyId,
            type: 'story_share_request',
            childId: story.creatorChildId,
            childNickname: story.creatorChildNickname,
            mediaId: storyId,
            mediaTitle: story.title,
            commentId: deliveryId,
            commentText: `${story.creatorChildNickname} shared a ${story.format} story "${story.title}" with ${recipientChildName}. Preview and approve or decline independently for that household.`,
            moderationReason: 'Stage 2: Each receiving household approves independently.',
            read: false,
            createdAtMs: now,
            updatedAtMs: now,
          };
          await localStore.saveAdultNotification(demoNotif);
          setAdultNotifications((prev) => [demoNotif, ...prev]);
        }
      }

      for (const ln of linkedNotifs) {
        await markNotificationRead(ln.notificationId, true);
      }

      await recordApprovalHistory({
        contentType: 'story',
        contentId: storyId,
        contentTitle: story.title,
        contentFormat: story.format,
        childId: story.creatorChildId,
        childName: story.creatorChildNickname,
        action: 'approved',
        note: cleanNote || `Stage 1 approved — sent to ${createdCount} friend ${createdCount === 1 ? 'household' : 'households'}.`,
        version: story.version || 1,
        reviewerAdultUid: reviewerUid,
        reviewerName,
      });
      await recordAudit(
        'sharing',
        `Stage 1 approved story "${story.title}" — sent to ${createdCount} friend ${createdCount === 1 ? 'household' : 'households'} for Stage 2 review.`,
        reviewerName,
      );
      showToast(
        `Approved Stage 1! Sent to ${createdCount} friend ${createdCount === 1 ? 'household' : 'households'} for review.`,
        'success',
      );
    },
    [
      stories,
      storyDeliveries,
      friendRequests,
      adultNotifications,
      isVerifiedCloudReady,
      adultUser,
      familyId,
      markNotificationRead,
      recordApprovalHistory,
      recordAudit,
      showToast,
    ],
  );

  const reviewStoryDelivery = useCallback(
    async (
      deliveryId: string,
      action: 'approve' | 'decline' | 'revoke',
      noteOrOptions: string | {note?: string; reasonCategory?: ReviewReasonCategory} = '',
    ) => {
      const deliv = storyDeliveries.find((d) => d.deliveryId === deliveryId);
      if (!deliv) return;
      if (isVerifiedCloudReady && adultUser && deliv.recipientAdultUid !== adultUser.uid) {
        showToast('Only that receiving household adult can approve or decline.', 'warning');
        return;
      }

      const story = stories.find((s) => s.storyId === deliv.storyId);
      const now = Date.now();
      const reviewerUid = adultUser?.uid || 'local_adult';
      const reviewerName = (adultUser?.displayName || 'Adult Guardian').slice(0, 80);
      const rawNote =
        typeof noteOrOptions === 'string' ? noteOrOptions : noteOrOptions.note || '';
      const rawCategory =
        typeof noteOrOptions === 'string' ? '' : noteOrOptions.reasonCategory || '';
      const cleanNote = rawNote.trim().slice(0, 400);
      const cleanCategory =
        action === 'approve' ? '' : normalizeReviewReasonCategory(rawCategory);
      const linkedNotif = adultNotifications.find(
        (n) => n.type === 'story_share_request' && n.commentId === deliveryId,
      );

      if (action === 'decline' || action === 'revoke') {
        const nextStatus = action === 'revoke' ? 'revoked' : 'rejected';
        const updated: StoryDelivery = {
          ...deliv,
          status: nextStatus,
          recipientFamilyId: familyId,
          reviewReasonCategory: cleanCategory,
          reviewerNote: cleanNote,
          updatedAtMs: now,
        };
        await localStore.saveStoryDelivery(updated);
        setStoryDeliveries((prev) =>
          prev.map((d) => (d.deliveryId === deliveryId ? updated : d)),
        );
        if (isVerifiedCloudReady && deliv.isCloudSynced) {
          updateCloudStoryDeliveryByRecipient(deliveryId, {
            status: nextStatus,
            recipientFamilyId: familyId,
          }).catch(() => undefined);
        }
        if (linkedNotif) {
          await markNotificationRead(linkedNotif.notificationId, true);
        }
        if (activeViewerStory?.story.storyId === deliv.storyId && !activeViewerStory.isAdultPreview) {
          setActiveViewerStory(null);
        }
        await recordApprovalHistory({
          contentType: 'story_delivery',
          contentId: deliveryId,
          contentTitle: deliv.storyTitle,
          contentFormat: deliv.storyFormat,
          childId: deliv.senderChildId,
          childName: deliv.senderChildNickname,
          action: action === 'revoke' ? 'revoked' : 'rejected',
          note: cleanNote || `Stage 2 ${action} for ${deliv.recipientChildName}'s household.`,
          reasonCategory: cleanCategory,
          version: deliv.storyVersion || 1,
          reviewerAdultUid: reviewerUid,
          reviewerName,
        });
        await recordAudit(
          'sharing',
          action === 'revoke'
            ? `Revoked story "${deliv.storyTitle}" for ${deliv.recipientChildName}'s household only.`
            : `Declined story "${deliv.storyTitle}" for ${deliv.recipientChildName}'s household. Child was not notified.`,
        );
        showToast(
          action === 'revoke'
            ? 'Story revoked for this household.'
            : 'Story declined for this household.',
        );
        return;
      }

      // STAGE 2 APPROVE: Enforce Stage 1 approved + unexpired + not revoked + active friendship!
      if (!story || story.creatorApprovalStatus !== 'approved' || deliv.creatorRevoked || story.expiresAtMs <= now) {
        showToast('This story is expired or no longer available to approve.', 'warning');
        return;
      }
      const fr = friendRequests.find((f) => f.requestId === deliv.friendRequestId);
      if (!fr || !isFriendshipActive(fr)) {
        showToast('This friendship is no longer active.', 'warning');
        return;
      }

      const updated: StoryDelivery = {
        ...deliv,
        status: 'approved',
        recipientFamilyId: familyId,
        updatedAtMs: now,
      };
      await localStore.saveStoryDelivery(updated);
      setStoryDeliveries((prev) =>
        prev.map((d) => (d.deliveryId === deliveryId ? updated : d)),
      );
      if (isVerifiedCloudReady && deliv.isCloudSynced) {
        updateCloudStoryDeliveryByRecipient(deliveryId, {
          status: 'approved',
          recipientFamilyId: familyId,
        }).catch(() => undefined);
      }
      if (linkedNotif) {
        await markNotificationRead(linkedNotif.notificationId, true);
      }

      // Match receiving child profile if present in this household
      const matchedChild = childrenProfiles.find(
        (c) =>
          c.displayName.toLowerCase() === deliv.recipientChildName.toLowerCase() ||
          c.displayName.split(' ')[0].toLowerCase() ===
            deliv.recipientChildName.split(' ')[0].toLowerCase(),
      );

      // Deliver friendly child notification ONLY after THIS household approves!
      await dispatchChildNotification({
        recipientChildId: matchedChild?.childId || '',
        type: 'story_shared',
        actorNickname: deliv.senderChildNickname,
        actorAvatarColor: deliv.senderAvatarColor,
        title: deliv.storyTitle,
        message: `${deliv.senderChildNickname} shared a new story with you!`,
        storyId: deliv.storyId,
        dedupeKey: `story_${deliv.storyId}_v${deliv.storyVersion}_${deliv.recipientAdultUid}`,
      });

      await recordApprovalHistory({
        contentType: 'story_delivery',
        contentId: deliveryId,
        contentTitle: deliv.storyTitle,
        contentFormat: deliv.storyFormat,
        childId: deliv.senderChildId,
        childName: deliv.senderChildNickname,
        action: 'approved',
        note: cleanNote || `Stage 2 approved for ${deliv.recipientChildName}'s household.`,
        version: deliv.storyVersion || 1,
        reviewerAdultUid: reviewerUid,
        reviewerName,
      });
      await recordAudit(
        'sharing',
        `Stage 2 approved story "${deliv.storyTitle}" from ${deliv.senderChildNickname} for ${deliv.recipientChildName}'s household only.`,
      );
      showToast(
        `Approved "${deliv.storyTitle}" for ${deliv.recipientChildName.split(' ')[0]}!`,
        'success',
      );
    },
    [
      storyDeliveries,
      stories,
      friendRequests,
      adultNotifications,
      childrenProfiles,
      activeViewerStory,
      isVerifiedCloudReady,
      adultUser,
      familyId,
      markNotificationRead,
      dispatchChildNotification,
      recordApprovalHistory,
      recordAudit,
      showToast,
    ],
  );

  // Strictly private to the submitting child: never expose any other child's feedback or incoming share rejections.
  const getChildReviewHistoryForItem = useCallback(
    (contentId: string, linkedPostId?: string): ApprovalHistoryEntry[] => {
      const ids = new Set([contentId, linkedPostId].filter(Boolean) as string[]);
      return approvalHistory
        .filter(
          (entry) =>
            entry.childId === activeChild.childId &&
            (entry.contentType === 'post' || entry.contentType === 'story') &&
            ids.has(entry.contentId),
        )
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    [approvalHistory, activeChild.childId],
  );

  const value: AppContextValue = {
    ready,
    isOnline,
    mode,
    setMode,
    section,
    setSection,
    adultUser,
    authReady,
    familyId,
    adultUnlocked,
    hasAdultPassword,
    hasPasscode: hasAdultPassword,
    signInAdult,
    signUpAdultEmail,
    signInAdultEmail,
    resendVerificationEmail,
    refreshVerificationStatus,
    signOutAdultAccount,
    setupAdultPassword,
    changeAdultPassword,
    unlockWithPassword,
    verifyAdultPasswordAction,
    setupAdultPasscode: setupAdultPassword,
    unlockWithPasscode: unlockWithPassword,
    lockAdultSession,
    deleteHouseholdAccountAndData,
    settings,
    updateSettings,
    childrenProfiles,
    activeChild,
    addChildProfile,
    updateChildProfile,
    deleteChildProfile,
    creations,
    storageEstimate,
    saveNewCreation,
    shareCreationCopy,
    toggleCreationKeepsake,
    deleteLocalCreation,
    sharedPosts,
    comments,
    activity,
    toggleLikePost,
    addCommentToPost,
    editSharedPost,
    withdrawSharedPost,
    moderatePost,
    approvalHistory,
    getChildReviewHistoryForItem,
    pendingApprovalCount,
    approvedSites,
    addApprovedSite,
    removeApprovedSite,
    curatedMedia,
    mediaBlobUrls,
    activePlayerMedia,
    setActivePlayerMedia,
    adultPreviewMedia,
    setAdultPreviewMedia,
    previewSharedVideoShare,
    addCuratedMediaFromUrl,
    addCuratedMediaFromFile,
    reviewCuratedMedia,
    updateCuratedMedia,
    toggleCuratedMediaFavorite,
    removeCuratedMedia,
    mediaComments,
    submitMediaComment,
    editMediaComment,
    deleteMediaComment,
    moderateMediaComment,
    adultNotifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    moderationPolicy,
    updateModerationPolicy,
    notificationPrefs,
    updateNotificationPrefs,
    sharedVideoShares,
    pendingIncomingVideoShares,
    reviewSharedVideoShare,
    childNotifications,
    visibleChildNotifications,
    unreadChildNotificationCount,
    markChildNotificationRead,
    markAllChildNotificationsRead,
    openSharedVideoNotification,
    stories,
    storyDeliveries,
    visibleReceivedStories,
    myOwnStories,
    pendingCreatorStories,
    pendingIncomingStoryDeliveries,
    activeViewerStory,
    setActiveViewerStory,
    createInitialMode,
    setCreateInitialMode,
    openCreateStory,
    editingStory,
    setEditingStory,
    createFriendStory,
    editFriendStory,
    deleteFriendStory,
    withdrawStory,
    reviewStoryCreatorApproval,
    reviewStoryDelivery,
    openStoryNotification,
    openStoryById,
    invitations,
    friendRequests,
    blockedAccounts,
    createQrInvite,
    createChildDevicePairInvite,
    pendingPairInvite,
    clearPendingPairInvite,
    redeemQrCode,
    respondFriendRequest,
    respondFriendInvitationAsChild,
    withdrawFriendRequest,
    endFriendship,
    blockFriendAccount,
    unblockFriendAccount,
    shareItemWithFriends,
    dailyUsedSeconds,
    dailyUsedMinutes,
    dailyLimitMinutes,
    effectiveDailyLimitMinutes,
    remainingPlaygroundMinutes,
    isDailyLimitReached,
    isQuietHoursActive,
    playgroundLockReason,
    grantExtraPlaygroundMinutes,
    overrideQuietHoursForToday,
    resetDailyPlaygroundTime,
    auditEvents,
    syncNow,
    isSyncing,
    lastSyncedAtMs,
    toast,
    showToast,
    openQrScannerModal,
    setOpenQrScannerModal,
    accessibilityPrefsMap,
    activeAccessibilityPrefs,
    readingLevel,
    updateAccessibilityPrefs,
    getAccessibilityPrefsForChild,
    openAccessibilityDrawer,
    setOpenAccessibilityDrawer,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

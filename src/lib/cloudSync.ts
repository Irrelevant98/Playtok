import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type {User} from 'firebase/auth';
import {db, handleFirestoreError, makeSafeId, OperationType} from './firebase';
import type {
  AccessibilityPreferences,
  AdultNotification,
  ApprovalHistoryEntry,
  ApprovalStatus,
  ApprovedSite,
  AuditEvent,
  BlockedAccount,
  ChildNotification,
  ChildProfile,
  CuratedMediaItem,
  FriendRequest,
  FriendStory,
  FriendshipEndedBy,
  InviteType,
  MediaComment,
  ModerationPolicy,
  NotificationPreferences,
  PostComment,
  QrInvitation,
  ReviewReasonCategory,
  SharedPost,
  SharedVideoShare,
  StoryApprovalStatus,
  StoryDelivery,
} from '../types';
import {normalizeReviewReasonCategory} from '../types';

function tsToMs(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export async function ensureAdultAccount(user: User): Promise<string> {
  const familyId = `fam_${user.uid.slice(0, 18)}`;
  const adultRef = doc(db, 'adults', user.uid);
  try {
    const snap = await getDoc(adultRef);
    if (!snap.exists()) {
      await setDoc(adultRef, {
        uid: user.uid,
        displayName: (user.displayName || 'Parent Guardian').slice(0, 80),
        email: (user.email || '').slice(0, 160),
        familyId,
        defaultExpirationDays: 3,
        requireContentApproval: true,
        allowExternalLinks: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const famRef = doc(db, 'families', familyId);
      await setDoc(famRef, {
        familyId,
        ownerUid: user.uid,
        name: `${(user.displayName || 'Family').split(' ')[0]} Household`.slice(0, 80),
        memberAdultUids: [user.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return familyId;
    }
    return (snap.data().familyId as string) || familyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `adults/${user.uid}`);
  }
}

export interface CloudScreenTimeSettings {
  dailyTimeLimitMinutes: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  screenTimeDateKey?: string;
  screenTimeUsedSeconds?: number;
  screenTimeBonusMinutes?: number;
  screenTimeQuietOverrideDate?: string;
}

export async function fetchCloudSnapshot(uid: string): Promise<{
  children: ChildProfile[];
  sharedPosts: SharedPost[];
  approvedSites: ApprovedSite[];
  invitations: QrInvitation[];
  friendRequests: FriendRequest[];
  auditEvents: AuditEvent[];
  curatedMedia: CuratedMediaItem[];
  mediaComments: MediaComment[];
  adultNotifications: AdultNotification[];
  sharedVideoShares: SharedVideoShare[];
  childNotifications: ChildNotification[];
  stories: FriendStory[];
  storyDeliveries: StoryDelivery[];
  approvalHistory: ApprovalHistoryEntry[];
  blockedAccounts: BlockedAccount[];
  accessibilityPreferences: AccessibilityPreferences[];
  moderationPolicy?: ModerationPolicy;
  notificationPrefs?: NotificationPreferences;
  screenTimeSettings?: CloudScreenTimeSettings;
}> {
  const nowMs = Date.now();

  try {
    const [
      childSnap,
      postOwnSnap,
      postApprovedSnap,
      siteSnap,
      invSnap,
      reqOutSnap,
      reqInSnap,
      auditSnap,
      mediaSnap,
      mediaCommentSnap,
      notifSnap,
      policySnap,
      shareOutSnap,
      shareInSnap,
      childNotifSnap,
      storyOwnSnap,
      storyInSnap,
      delivOutSnap,
      delivInSnap,
      historySnap,
      blockedSnap,
      a11ySnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'children'), where('ownerAdultUid', '==', uid), limit(25))),
      getDocs(
        query(collection(db, 'sharedPosts'), where('ownerAdultUid', '==', uid), limit(50)),
      ),
      getDocs(
        query(
          collection(db, 'sharedPosts'),
          where('allowedAdultUids', 'array-contains', uid),
          where('approvalStatus', '==', 'approved'),
          limit(50),
        ),
      ),
      getDocs(query(collection(db, 'approvedSites'), where('ownerAdultUid', '==', uid), limit(50))),
      getDocs(
        query(collection(db, 'qrInvitations'), where('createdByAdultUid', '==', uid), limit(30)),
      ),
      getDocs(
        query(collection(db, 'friendRequests'), where('requesterAdultUid', '==', uid), limit(30)),
      ),
      getDocs(
        query(collection(db, 'friendRequests'), where('recipientAdultUid', '==', uid), limit(30)),
      ),
      getDocs(query(collection(db, 'auditEvents'), where('ownerAdultUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'curatedMedia'), where('ownerAdultUid', '==', uid), limit(100))),
      getDocs(
        query(
          collection(db, 'mediaComments'),
          where('allowedAdultUids', 'array-contains', uid),
          limit(150),
        ),
      ),
      getDocs(
        query(collection(db, 'adultNotifications'), where('ownerAdultUid', '==', uid), limit(100)),
      ),
      getDoc(doc(db, 'moderationPolicies', uid)),
      getDocs(
        query(collection(db, 'sharedVideoShares'), where('senderAdultUid', '==', uid), limit(50)),
      ),
      getDocs(
        query(collection(db, 'sharedVideoShares'), where('recipientAdultUid', '==', uid), limit(50)),
      ),
      getDocs(
        query(collection(db, 'childNotifications'), where('ownerAdultUid', '==', uid), limit(100)),
      ),
      getDocs(
        query(collection(db, 'stories'), where('creatorAdultUid', '==', uid), limit(50)),
      ),
      getDocs(
        query(
          collection(db, 'stories'),
          where('stage1ApprovedRecipientUids', 'array-contains', uid),
          where('creatorApprovalStatus', '==', 'approved'),
          limit(50),
        ),
      ),
      getDocs(
        query(collection(db, 'storyDeliveries'), where('senderAdultUid', '==', uid), limit(100)),
      ),
      getDocs(
        query(collection(db, 'storyDeliveries'), where('recipientAdultUid', '==', uid), limit(100)),
      ),
      getDocs(
        query(collection(db, 'approvalHistory'), where('ownerAdultUid', '==', uid), limit(150)),
      ),
      getDocs(
        query(collection(db, 'blockedAccounts'), where('ownerAdultUid', '==', uid), limit(100)),
      ),
      getDocs(
        query(
          collection(db, 'accessibilityPreferences'),
          where('ownerAdultUid', '==', uid),
          limit(25),
        ),
      ),
    ]);

    const children = childSnap.docs.map((d) => {
      const data = d.data();
      return {
        childId: data.childId,
        familyId: data.familyId,
        ownerAdultUid: data.ownerAdultUid,
        displayName: data.displayName,
        avatarColor: data.avatarColor,
        avatarInitial: data.avatarInitial,
        ageGroup: data.ageGroup,
        sharingEnabled: Boolean(data.sharingEnabled),
        commentsEnabled: Boolean(data.commentsEnabled),
        externalLinksEnabled: Boolean(data.externalLinksEnabled),
        defaultExpirationDays: Number(data.defaultExpirationDays || 3),
        createdAt: new Date(tsToMs(data.createdAt)).toISOString(),
        updatedAt: new Date(tsToMs(data.updatedAt)).toISOString(),
      } as ChildProfile;
    });

    const sharedPostMap = new Map<string, SharedPost>();
    [...postOwnSnap.docs, ...postApprovedSnap.docs].forEach((d) => {
      const data = d.data();
      const post: SharedPost = {
        postId: data.postId,
        familyId: data.familyId,
        ownerAdultUid: data.ownerAdultUid,
        authorChildId: data.authorChildId,
        authorName: data.authorName,
        authorAvatarColor: data.authorAvatarColor,
        title: data.title,
        caption: data.caption,
        mediaType: data.mediaType,
        copyKind: data.copyKind,
        approvalStatus: data.approvalStatus,
        expiresAtMs: Number(data.expiresAtMs),
        isKeepsake: Boolean(data.isKeepsake),
        accentTheme: data.accentTheme,
        likesCount: Number(data.likesCount || 0),
        commentsCount: Number(data.commentsCount || 0),
        allowedAdultUids: Array.isArray(data.allowedAdultUids) ? data.allowedAdultUids : [uid],
        reviewerNote: data.reviewerNote || '',
        reviewReasonCategory: normalizeReviewReasonCategory(data.reviewReasonCategory),
        reviewedByAdultUid: data.reviewedByAdultUid || '',
        reviewedByAdultName: data.reviewedByAdultName || '',
        reviewedAtMs: Number(data.reviewedAtMs || 0),
        version: Number(data.version || 1),
        createdAtMs: tsToMs(data.createdAt),
        isCloudSynced: true,
      };
      if (
        (post.ownerAdultUid === uid || post.approvalStatus === 'approved') &&
        (post.isKeepsake || post.expiresAtMs > nowMs)
      ) {
        sharedPostMap.set(post.postId, post);
      }
    });
    const sharedPosts = Array.from(sharedPostMap.values());

    const approvedSites = siteSnap.docs.map((d) => {
      const data = d.data();
      return {
        siteId: data.siteId,
        familyId: data.familyId,
        ownerAdultUid: data.ownerAdultUid,
        title: data.title,
        url: data.url,
        domain: data.domain,
        category: data.category,
        description: data.description,
        embeddable: Boolean(data.embeddable),
        safeForAges: data.safeForAges,
        createdAtMs: tsToMs(data.createdAt),
      } as ApprovedSite;
    });

    const invitations = invSnap.docs.map((d) => {
      const data = d.data();
      return {
        inviteId: data.inviteId,
        inviteType: data.inviteType,
        shortCode: data.shortCode,
        createdByAdultUid: data.createdByAdultUid,
        familyId: data.familyId,
        label: data.label,
        used: Boolean(data.used),
        usedByAdultUid: data.usedByAdultUid || '',
        expiresAtMs: Number(data.expiresAtMs),
        createdAtMs: tsToMs(data.createdAt),
        isCloudSynced: true,
      } as QrInvitation;
    });

    const frMap = new Map<string, FriendRequest>();
    [...reqOutSnap.docs, ...reqInSnap.docs].forEach((d) => {
      const data = d.data();
      const childDeclined = Boolean(data.childDeclined);
      const status = data.status as FriendRequest['status'];
      const reqApproved = Boolean(data.requesterAdultApproved);
      const recApproved = Boolean(data.recipientAdultApproved);
      const adultAuthorizationStatus =
        data.adultAuthorizationStatus === 'pending' ||
        data.adultAuthorizationStatus === 'approved' ||
        data.adultAuthorizationStatus === 'rejected'
          ? data.adultAuthorizationStatus
          : status === 'approved' || (reqApproved && recApproved)
            ? 'approved'
            : status === 'revoked' || (status === 'declined' && !childDeclined)
              ? 'rejected'
              : 'pending';
      const recipientChildConsent =
        data.recipientChildConsent === 'pending' ||
        data.recipientChildConsent === 'accepted' ||
        data.recipientChildConsent === 'declined'
          ? data.recipientChildConsent
          : childDeclined || status === 'declined'
            ? 'declined'
            : status === 'approved'
              ? 'accepted'
              : 'pending';
      frMap.set(data.requestId, {
        requestId: data.requestId,
        inviteId: data.inviteId,
        requesterAdultUid: data.requesterAdultUid,
        requesterChildName: data.requesterChildName,
        recipientAdultUid: data.recipientAdultUid,
        recipientChildName: data.recipientChildName,
        requesterAdultApproved: reqApproved,
        recipientAdultApproved: recApproved,
        adultAuthorizationStatus,
        recipientChildConsent,
        childDeclined,
        requesterChildWithdrawn: Boolean(data.requesterChildWithdrawn),
        endedBy: (data.endedBy || '') as FriendshipEndedBy,
        blocked: Boolean(data.blocked || status === 'blocked'),
        status,
        createdAtMs: tsToMs(data.createdAt),
        isCloudSynced: true,
      });
    });

    const auditEvents = auditSnap.docs.map((d) => {
      const data = d.data();
      return {
        eventId: data.eventId,
        familyId: data.familyId,
        ownerAdultUid: data.ownerAdultUid,
        category: data.category,
        summary: data.summary,
        actorName: data.actorName,
        createdAtMs: tsToMs(data.createdAt),
      } as AuditEvent;
    });

    const curatedMedia = mediaSnap.docs.map((d) => {
      const data = d.data();
      const sourceType =
        data.sourceType === 'direct_upload' ? 'direct_upload' : 'external_url';
      const embeddable = Boolean(data.embeddable);
      const enabled = Boolean(data.enabled);
      const approvalStatus =
        data.approvalStatus === 'approved' ||
        data.approvalStatus === 'rejected' ||
        data.approvalStatus === 'pending_approval'
          ? data.approvalStatus
          : enabled && (embeddable || sourceType === 'direct_upload')
            ? 'approved'
            : 'pending_approval';
      return {
        mediaId: data.mediaId,
        familyId: data.familyId,
        ownerAdultUid: data.ownerAdultUid,
        sourceType,
        sourceUrl: data.sourceUrl || '',
        platform: data.platform,
        platformVideoId: data.platformVideoId || '',
        embedUrl: data.embedUrl || '',
        title: data.title,
        description: data.description || '',
        authorName: data.authorName || 'Creator',
        thumbnailUrl: data.thumbnailUrl || '',
        category: data.category,
        aspectRatio: data.aspectRatio === '9:16' ? '9:16' : '16:9',
        mimeType: data.mimeType || '',
        fileName: data.fileName || '',
        fileSizeBytes: Number(data.fileSizeBytes || 0),
        durationSec: Number(data.durationSec || 0),
        pinned: Boolean(data.pinned),
        enabled: approvalStatus === 'approved' ? enabled : false,
        favorite: Boolean(data.favorite),
        embeddable,
        embedNote: data.embedNote || '',
        approvalStatus,
        reviewerNote: data.reviewerNote || '',
        reviewedAtMs: Number(data.reviewedAtMs || 0),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
        isCloudSynced: true,
      } as CuratedMediaItem;
    });

    const mediaComments = mediaCommentSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          commentId: data.commentId,
          mediaId: data.mediaId,
          mediaTitle: data.mediaTitle,
          familyId: data.familyId,
          ownerAdultUid: data.ownerAdultUid,
          allowedAdultUids: Array.isArray(data.allowedAdultUids) ? data.allowedAdultUids : [uid],
          authorChildId: data.authorChildId,
          authorNickname: data.authorNickname,
          authorAvatarColor: data.authorAvatarColor,
          authorKind: data.authorKind === 'adult' ? 'adult' : 'child',
          text: data.text,
          replyToId: data.replyToId || '',
          status: data.status,
          moderationReason: data.moderationReason || '',
          moderationFlags: Array.isArray(data.moderationFlags) ? data.moderationFlags : [],
          edited: Boolean(data.edited),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
          isCloudSynced: true,
        } as MediaComment;
      })
      .filter((c) => c.ownerAdultUid === uid || c.status === 'published');

    const adultNotifications = notifSnap.docs.map((d) => {
      const data = d.data();
      return {
        notificationId: data.notificationId,
        ownerAdultUid: data.ownerAdultUid,
        familyId: data.familyId,
        type: data.type,
        childId: data.childId || '',
        childNickname: data.childNickname,
        mediaId: data.mediaId || '',
        mediaTitle: data.mediaTitle || '',
        commentId: data.commentId || '',
        commentText: data.commentText || '',
        moderationReason: data.moderationReason || '',
        read: Boolean(data.read),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
        isCloudSynced: true,
      } as AdultNotification;
    });

    let moderationPolicy: ModerationPolicy | undefined;
    let notificationPrefs: NotificationPreferences | undefined;
    let screenTimeSettings: CloudScreenTimeSettings | undefined;
    if (policySnap.exists()) {
      const p = policySnap.data();
      const timeRx = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
      moderationPolicy = {
        ownerAdultUid: p.ownerAdultUid,
        customRestrictedWords: Array.isArray(p.customRestrictedWords) ? p.customRestrictedWords : [],
        blockInsults: Boolean(p.blockInsults),
        blockThreats: Boolean(p.blockThreats),
        blockPersonalInfo: Boolean(p.blockPersonalInfo),
        useCustomDictionary: Boolean(p.useCustomDictionary),
        autoAction: p.autoAction === 'block' ? 'block' : 'hold',
        maxCommentLength: Number(p.maxCommentLength || 280),
        updatedAtMs: tsToMs(p.updatedAt),
      };
      notificationPrefs = {
        inAppEnabled: true,
        browserPushEnabled: Boolean(p.browserPushEnabled),
        notifyOnNormalComments: Boolean(p.notifyOnNormalComments),
        notifyOnEdits: Boolean(p.notifyOnEdits),
        notifyOnModerationAlerts: Boolean(p.notifyOnModerationAlerts),
      };
      const dateRx = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
      screenTimeSettings = {
        dailyTimeLimitMinutes: Math.min(480, Math.max(0, Number(p.dailyTimeLimitMinutes ?? 0))),
        quietHoursEnabled: Boolean(p.quietHoursEnabled),
        quietHoursStart:
          typeof p.quietHoursStart === 'string' && timeRx.test(p.quietHoursStart)
            ? p.quietHoursStart
            : '20:00',
        quietHoursEnd:
          typeof p.quietHoursEnd === 'string' && timeRx.test(p.quietHoursEnd)
            ? p.quietHoursEnd
            : '07:00',
        screenTimeDateKey:
          typeof p.screenTimeDateKey === 'string' && dateRx.test(p.screenTimeDateKey)
            ? p.screenTimeDateKey
            : undefined,
        screenTimeUsedSeconds:
          typeof p.screenTimeUsedSeconds === 'number'
            ? Math.min(86400, Math.max(0, p.screenTimeUsedSeconds))
            : undefined,
        screenTimeBonusMinutes:
          typeof p.screenTimeBonusMinutes === 'number'
            ? Math.min(480, Math.max(0, p.screenTimeBonusMinutes))
            : undefined,
        screenTimeQuietOverrideDate:
          typeof p.screenTimeQuietOverrideDate === 'string' &&
          dateRx.test(p.screenTimeQuietOverrideDate)
            ? p.screenTimeQuietOverrideDate
            : undefined,
      };
    }

    const shareMap = new Map<string, SharedVideoShare>();
    [...shareOutSnap.docs, ...shareInSnap.docs].forEach((d) => {
      const data = d.data();
      shareMap.set(data.shareId, {
        shareId: data.shareId,
        friendRequestId: data.friendRequestId,
        senderAdultUid: data.senderAdultUid,
        senderFamilyId: data.senderFamilyId,
        senderChildId: data.senderChildId,
        senderChildNickname: data.senderChildNickname,
        senderAvatarColor: data.senderAvatarColor,
        recipientAdultUid: data.recipientAdultUid,
        recipientFamilyId: data.recipientFamilyId || '',
        recipientChildName: data.recipientChildName,
        videoKey: data.videoKey,
        sourceMediaId: data.sourceMediaId || '',
        sourceUrl: data.sourceUrl,
        platform: data.platform,
        platformVideoId: data.platformVideoId || '',
        embedUrl: data.embedUrl,
        title: data.title,
        authorName: data.authorName,
        thumbnailUrl: data.thumbnailUrl || '',
        category: data.category,
        aspectRatio: data.aspectRatio === '9:16' ? '9:16' : '16:9',
        status: data.status,
        approvedMediaId: data.approvedMediaId || '',
        alreadyApprovedInHousehold: Boolean(data.alreadyApprovedInHousehold),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
        isCloudSynced: true,
      });
    });

    const childNotifications = childNotifSnap.docs.map((d) => {
      const data = d.data();
      return {
        notificationId: data.notificationId,
        ownerAdultUid: data.ownerAdultUid,
        familyId: data.familyId,
        recipientChildId: data.recipientChildId || '',
        type: data.type,
        actorNickname: data.actorNickname,
        actorAvatarColor: data.actorAvatarColor,
        title: data.title,
        message: data.message,
        mediaId: data.mediaId || '',
        postId: data.postId || '',
        shareId: data.shareId || '',
        storyId: data.storyId || '',
        dedupeKey: data.dedupeKey,
        read: Boolean(data.read),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
        isCloudSynced: true,
      } as ChildNotification;
    });

    const storyMap = new Map<string, FriendStory>();
    [...storyOwnSnap.docs, ...storyInSnap.docs].forEach((d) => {
      const data = d.data();
      storyMap.set(data.storyId, {
        storyId: data.storyId,
        familyId: data.familyId,
        creatorAdultUid: data.creatorAdultUid,
        creatorChildId: data.creatorChildId,
        creatorChildNickname: data.creatorChildNickname,
        creatorAvatarColor: data.creatorAvatarColor,
        format: data.format,
        title: data.title,
        textContent: data.textContent || '',
        bgColor: data.bgColor || '#182334',
        textColor: data.textColor || '#FFFFFF',
        mediaDataUrl: data.mediaDataUrl || '',
        localMediaCreationId: data.localMediaCreationId || '',
        mediaMimeType: data.mediaMimeType || '',
        durationSec: Number(data.durationSec || 0),
        targetFriendRequestIds: Array.isArray(data.targetFriendRequestIds)
          ? data.targetFriendRequestIds
          : [],
        targetRecipientAdultUids: Array.isArray(data.targetRecipientAdultUids)
          ? data.targetRecipientAdultUids
          : [],
        stage1ApprovedRecipientUids: Array.isArray(data.stage1ApprovedRecipientUids)
          ? data.stage1ApprovedRecipientUids
          : [],
        creatorApprovalStatus: data.creatorApprovalStatus,
        keepPrivateCopy: Boolean(data.keepPrivateCopy),
        version: Number(data.version || 1),
        expiresAtMs: Number(data.expiresAtMs),
        reviewerNote: data.reviewerNote || '',
        reviewReasonCategory: normalizeReviewReasonCategory(data.reviewReasonCategory),
        reviewedByAdultUid: data.reviewedByAdultUid || '',
        reviewedByAdultName: data.reviewedByAdultName || '',
        reviewedAtMs: Number(data.reviewedAtMs || 0),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
        isCloudSynced: true,
      });
    });

    const deliveryMap = new Map<string, StoryDelivery>();
    [...delivOutSnap.docs, ...delivInSnap.docs].forEach((d) => {
      const data = d.data();
      deliveryMap.set(data.deliveryId, {
        deliveryId: data.deliveryId,
        storyId: data.storyId,
        storyVersion: Number(data.storyVersion || 1),
        friendRequestId: data.friendRequestId,
        senderAdultUid: data.senderAdultUid,
        senderFamilyId: data.senderFamilyId,
        senderChildId: data.senderChildId,
        senderChildNickname: data.senderChildNickname,
        senderAvatarColor: data.senderAvatarColor,
        recipientAdultUid: data.recipientAdultUid,
        recipientFamilyId: data.recipientFamilyId || '',
        recipientChildName: data.recipientChildName,
        storyTitle: data.storyTitle,
        storyFormat: data.storyFormat,
        status: data.status,
        creatorRevoked: Boolean(data.creatorRevoked),
        expiresAtMs: Number(data.expiresAtMs),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
        isCloudSynced: true,
      });
    });

    const approvalHistory = historySnap.docs
      .map((d) => {
        const data = d.data();
        return {
          entryId: data.entryId,
          familyId: data.familyId,
          ownerAdultUid: data.ownerAdultUid,
          contentType: data.contentType,
          contentId: data.contentId,
          contentTitle: data.contentTitle,
          contentFormat: data.contentFormat,
          childId: data.childId || '',
          childName: data.childName,
          action: data.action,
          reviewerAdultUid: data.reviewerAdultUid || '',
          reviewerName: data.reviewerName || '',
          note: data.note || '',
          reasonCategory: normalizeReviewReasonCategory(data.reasonCategory),
          version: Number(data.version || 1),
          createdAtMs: tsToMs(data.createdAt),
          isCloudSynced: true,
        } as ApprovalHistoryEntry;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const blockedAccounts: BlockedAccount[] = blockedSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          blockId: data.blockId,
          familyId: data.familyId,
          ownerAdultUid: data.ownerAdultUid,
          blockedAdultUid: data.blockedAdultUid,
          blockedLabel: data.blockedLabel,
          createdAtMs: tsToMs(data.createdAt),
          isCloudSynced: true,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const accessibilityPreferences: AccessibilityPreferences[] = a11ySnap.docs.map((d) => {
      const data = d.data();
      return {
        childId: data.childId,
        familyId: data.familyId,
        ownerAdultUid: data.ownerAdultUid,
        readingLevel: data.readingLevel,
        customLanguageLevel: data.customLanguageLevel,
        ttsEnabled: Boolean(data.ttsEnabled),
        ttsSpeed: (Number(data.ttsSpeed || 1) as AccessibilityPreferences['ttsSpeed']),
        wordHighlight: Boolean(data.wordHighlight),
        dyslexiaFont: data.dyslexiaFont,
        fontSize: data.fontSize,
        lineSpacing: data.lineSpacing,
        letterSpacing: data.letterSpacing,
        highContrast: Boolean(data.highContrast),
        reducedMotion: Boolean(data.reducedMotion),
        clearIconLabels: Boolean(data.clearIconLabels),
        pictureSupportedNav: Boolean(data.pictureSupportedNav),
        voiceDictationEnabled: Boolean(data.voiceDictationEnabled),
        updatedAtMs: tsToMs(data.updatedAt),
        isCloudSynced: true,
      };
    });

    return {
      children,
      sharedPosts,
      approvedSites,
      invitations,
      friendRequests: Array.from(frMap.values()),
      auditEvents,
      curatedMedia,
      mediaComments,
      adultNotifications,
      sharedVideoShares: Array.from(shareMap.values()),
      childNotifications,
      stories: Array.from(storyMap.values()),
      storyDeliveries: Array.from(deliveryMap.values()),
      approvalHistory,
      blockedAccounts,
      accessibilityPreferences,
      moderationPolicy,
      notificationPrefs,
      screenTimeSettings,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudSnapshot');
  }
}

export async function syncChildToCloud(child: ChildProfile): Promise<void> {
  const ref = doc(db, 'children', child.childId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        childId: child.childId,
        familyId: child.familyId,
        ownerAdultUid: child.ownerAdultUid,
        displayName: child.displayName.slice(0, 40),
        avatarColor: child.avatarColor.slice(0, 20),
        avatarInitial: child.avatarInitial.slice(0, 2),
        ageGroup: child.ageGroup,
        sharingEnabled: child.sharingEnabled,
        commentsEnabled: child.commentsEnabled,
        externalLinksEnabled: child.externalLinksEnabled,
        defaultExpirationDays: Math.min(14, Math.max(1, child.defaultExpirationDays)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: child.displayName.slice(0, 40),
        avatarColor: child.avatarColor.slice(0, 20),
        avatarInitial: child.avatarInitial.slice(0, 2),
        ageGroup: child.ageGroup,
        sharingEnabled: child.sharingEnabled,
        commentsEnabled: child.commentsEnabled,
        externalLinksEnabled: child.externalLinksEnabled,
        defaultExpirationDays: Math.min(14, Math.max(1, child.defaultExpirationDays)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `children/${child.childId}`);
  }
}

export async function deleteCloudChild(childId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'children', childId));
    try {
      await deleteDoc(doc(db, 'accessibilityPreferences', childId));
    } catch {
      // Accessibility doc may not exist in cloud if defaults were never customized
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `children/${childId}`);
  }
}

export async function syncSharedPostToCloud(post: SharedPost): Promise<void> {
  const ref = doc(db, 'sharedPosts', post.postId);
  const clampedExp = Math.min(
    Date.now() + 13.5 * 24 * 60 * 60 * 1000,
    Math.max(Date.now() + 60 * 60 * 1000, post.expiresAtMs),
  );
  try {
    await setDoc(ref, {
      postId: post.postId,
      familyId: post.familyId,
      ownerAdultUid: post.ownerAdultUid,
      authorChildId: post.authorChildId,
      authorName: post.authorName.slice(0, 40),
      authorAvatarColor: post.authorAvatarColor.slice(0, 20),
      title: post.title.slice(0, 120),
      caption: post.caption.slice(0, 500),
      mediaType: post.mediaType,
      copyKind: post.copyKind,
      approvalStatus: 'pending_approval',
      expiresAtMs: clampedExp,
      isKeepsake: post.isKeepsake,
      accentTheme: post.accentTheme.slice(0, 24),
      likesCount: 0,
      commentsCount: 0,
      allowedAdultUids: post.allowedAdultUids.slice(0, 20),
      reviewerNote: '',
      reviewReasonCategory: '',
      reviewedByAdultUid: '',
      reviewedByAdultName: '',
      reviewedAtMs: 0,
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sharedPosts/${post.postId}`);
  }
}

export async function updateCloudPostContent(
  postId: string,
  patch: {title: string; caption: string; version: number},
): Promise<void> {
  const ref = doc(db, 'sharedPosts', postId);
  try {
    await updateDoc(ref, {
      title: patch.title.slice(0, 120),
      caption: patch.caption.slice(0, 500),
      approvalStatus: 'pending_approval',
      version: Math.max(1, patch.version),
      reviewerNote: '',
      reviewReasonCategory: '',
      reviewedByAdultUid: '',
      reviewedByAdultName: '',
      reviewedAtMs: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedPosts/${postId}`);
  }
}

export async function updateCloudPostReview(
  postId: string,
  patch: {
    approvalStatus: ApprovalStatus;
    reviewerNote: string;
    reviewReasonCategory?: ReviewReasonCategory;
    reviewedByAdultUid: string;
    reviewedByAdultName: string;
    reviewedAtMs: number;
    version?: number;
  },
): Promise<void> {
  const ref = doc(db, 'sharedPosts', postId);
  const isApproved = patch.approvalStatus === 'approved';
  try {
    await updateDoc(ref, {
      approvalStatus: patch.approvalStatus,
      // Never write private rejection/change-request notes or categories onto approved friend-readable docs
      reviewerNote: isApproved ? '' : patch.reviewerNote.slice(0, 400),
      reviewReasonCategory: isApproved
        ? ''
        : normalizeReviewReasonCategory(patch.reviewReasonCategory),
      reviewedByAdultUid: patch.reviewedByAdultUid,
      reviewedByAdultName: patch.reviewedByAdultName.slice(0, 80),
      reviewedAtMs: Math.max(1, patch.reviewedAtMs),
      version: Math.max(1, patch.version || 1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedPosts/${postId}`);
  }
}

export async function updateCloudPostModeration(
  postId: string,
  updates: Partial<
    Pick<
      SharedPost,
      | 'isKeepsake'
      | 'copyKind'
      | 'expiresAtMs'
      | 'allowedAdultUids'
      | 'version'
      | 'reviewerNote'
      | 'reviewReasonCategory'
      | 'reviewedByAdultUid'
      | 'reviewedByAdultName'
      | 'reviewedAtMs'
    >
  >,
): Promise<void> {
  const ref = doc(db, 'sharedPosts', postId);
  try {
    await updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedPosts/${postId}`);
  }
}

export async function deleteCloudPost(postId: string): Promise<void> {
  try {
    const [commentsSnap, likesSnap] = await Promise.all([
      getDocs(query(collection(db, 'sharedPosts', postId, 'comments'), limit(200))),
      getDocs(query(collection(db, 'sharedPosts', postId, 'likes'), limit(200))),
    ]);
    const batch = writeBatch(db);
    commentsSnap.docs.forEach((d) => batch.delete(d.ref));
    likesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'sharedPosts', postId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sharedPosts/${postId}`);
  }
}

export async function toggleCloudPostLike(
  postId: string,
  actorUid: string,
  actorName: string,
  nextLiked: boolean,
): Promise<void> {
  const postRef = doc(db, 'sharedPosts', postId);
  const likeRef = doc(db, 'sharedPosts', postId, 'likes', actorUid);
  try {
    const existingLike = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (nextLiked && !existingLike.exists()) {
      batch.set(likeRef, {
        likeId: actorUid,
        postId,
        actorUid,
        actorName: actorName.slice(0, 40) || 'Friend',
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else if (!nextLiked && existingLike.exists()) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sharedPosts/${postId}/likes/${actorUid}`);
  }
}

export async function addCloudComment(postId: string, comment: PostComment): Promise<void> {
  const batch = writeBatch(db);
  const cmtRef = doc(db, 'sharedPosts', postId, 'comments', comment.commentId);
  const postRef = doc(db, 'sharedPosts', postId);
  batch.set(cmtRef, {
    commentId: comment.commentId,
    postId,
    authorAdultUid: comment.authorAdultUid,
    authorName: comment.authorName.slice(0, 40),
    authorKind: comment.authorKind,
    text: comment.text.slice(0, 300),
    replyToId: comment.replyToId || '',
    createdAt: serverTimestamp(),
  });
  batch.update(postRef, {
    commentsCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sharedPosts/${postId}/comments`);
  }
}

export async function syncApprovedSiteToCloud(site: ApprovedSite): Promise<void> {
  const ref = doc(db, 'approvedSites', site.siteId);
  try {
    await setDoc(ref, {
      siteId: site.siteId,
      familyId: site.familyId,
      ownerAdultUid: site.ownerAdultUid,
      title: site.title.slice(0, 80),
      url: site.url.slice(0, 300),
      domain: site.domain.slice(0, 120),
      category: site.category,
      description: site.description.slice(0, 240),
      embeddable: site.embeddable,
      safeForAges: site.safeForAges.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `approvedSites/${site.siteId}`);
  }
}

export async function deleteCloudSite(siteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'approvedSites', siteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `approvedSites/${siteId}`);
  }
}

function generateSecureShortCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `KP-${code}`;
}

export async function createCloudQrInvitation(
  uid: string,
  familyId: string,
  inviteType: InviteType,
  label: string,
  ttlHours = 24,
): Promise<QrInvitation> {
  const inviteId = makeSafeId('inv');
  const shortCode = generateSecureShortCode();
  const expiresAtMs = Date.now() + Math.min(48, Math.max(1, ttlHours)) * 60 * 60 * 1000;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'qrInvitations', inviteId), {
      inviteId,
      inviteType,
      shortCode,
      createdByAdultUid: uid,
      familyId,
      label: label.slice(0, 60),
      used: false,
      usedByAdultUid: '',
      expiresAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'qrCodeIndex', shortCode), {
      shortCode,
      inviteId,
      createdByAdultUid: uid,
      expiresAtMs,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      inviteId,
      inviteType,
      shortCode,
      createdByAdultUid: uid,
      familyId,
      label: label.slice(0, 60),
      used: false,
      usedByAdultUid: '',
      expiresAtMs,
      createdAtMs: Date.now(),
      isCloudSynced: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `qrInvitations/${inviteId}`);
  }
}

export async function redeemCloudQrInvitation(
  inviteIdOrLookup: string | {inviteId?: string; shortCode?: string},
  currentUid: string,
  requesterChildName: string,
): Promise<{invitation: QrInvitation; friendRequest?: FriendRequest}> {
  const lookup =
    typeof inviteIdOrLookup === 'string'
      ? {inviteId: inviteIdOrLookup, shortCode: ''}
      : inviteIdOrLookup;

  let invId = (lookup.inviteId || '').trim();
  const shortCode = (lookup.shortCode || '').trim().toUpperCase();

  try {
    if (!invId && shortCode && /^KP-[A-Z0-9]{4,12}$/.test(shortCode)) {
      const idxSnap = await getDoc(doc(db, 'qrCodeIndex', shortCode));
      if (idxSnap.exists()) {
        const idxData = idxSnap.data();
        if (typeof idxData.inviteId === 'string') {
          invId = idxData.inviteId;
        }
      }
    }

    let snap = invId ? await getDoc(doc(db, 'qrInvitations', invId)) : null;

    if ((!snap || !snap.exists()) && shortCode) {
      const qSnap = await getDocs(
        query(
          collection(db, 'qrInvitations'),
          where('createdByAdultUid', '==', currentUid),
          where('shortCode', '==', shortCode),
          limit(5),
        ),
      );
      if (!qSnap.empty) {
        snap = qSnap.docs[0];
        invId = snap.id;
      }
    }

    if (!snap || !snap.exists()) throw new Error('Invitation not found or expired.');
    const data = snap.data();
    const resolvedInviteId = invId || snap.id;
    const invRef = doc(db, 'qrInvitations', resolvedInviteId);
    if (data.used) throw new Error('This single-use QR invitation has already been used.');
    if (Number(data.expiresAtMs) <= Date.now()) {
      throw new Error('This QR invitation has expired. Ask the family to create a new one.');
    }

    const batch = writeBatch(db);
    batch.update(invRef, {
      used: true,
      usedByAdultUid: currentUid,
      updatedAt: serverTimestamp(),
    });

    const invitation: QrInvitation = {
      inviteId: data.inviteId,
      inviteType: data.inviteType,
      shortCode: data.shortCode,
      createdByAdultUid: data.createdByAdultUid,
      familyId: data.familyId,
      label: data.label,
      used: true,
      usedByAdultUid: currentUid,
      expiresAtMs: Number(data.expiresAtMs),
      createdAtMs: tsToMs(data.createdAt),
      isCloudSynced: true,
    };

    if (data.inviteType === 'child_to_child') {
      const requestId = makeSafeId('fr');
      batch.set(doc(db, 'friendRequests', requestId), {
        requestId,
        inviteId: data.inviteId,
        requesterAdultUid: currentUid,
        requesterChildName: requesterChildName.slice(0, 40),
        recipientAdultUid: data.createdByAdultUid,
        recipientChildName: data.label.slice(0, 40),
        requesterAdultApproved: false,
        recipientAdultApproved: false,
        adultAuthorizationStatus: 'pending',
        recipientChildConsent: 'pending',
        childDeclined: false,
        requesterChildWithdrawn: false,
        endedBy: '',
        blocked: false,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return {
        invitation,
        friendRequest: {
          requestId,
          inviteId: data.inviteId,
          requesterAdultUid: currentUid,
          requesterChildName: requesterChildName.slice(0, 40),
          recipientAdultUid: data.createdByAdultUid,
          recipientChildName: data.label.slice(0, 40),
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
          isCloudSynced: true,
        },
      };
    }

    await batch.commit();
    return {invitation};
  } catch (error) {
    if (error instanceof Error && error.message.includes('invitation')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `qrInvitations/${invId || shortCode}`);
  }
}

export type FriendRequestUpdateAction =
  | 'approve_adult'
  | 'reject_adult'
  | 'accept_child'
  | 'decline_child'
  | 'withdraw_child'
  | 'end_child'
  | 'revoke_adult'
  | 'block';

export async function updateCloudFriendRequest(
  req: FriendRequest,
  uid: string,
  action: FriendRequestUpdateAction,
): Promise<FriendRequest> {
  const isRequester = req.requesterAdultUid === uid;
  let requesterAdultApproved = req.requesterAdultApproved;
  let recipientAdultApproved = req.recipientAdultApproved;
  let adultAuthorizationStatus =
    req.adultAuthorizationStatus ||
    (req.requesterAdultApproved && req.recipientAdultApproved ? 'approved' : 'pending');
  let recipientChildConsent =
    req.recipientChildConsent || (req.childDeclined ? 'declined' : req.status === 'approved' ? 'accepted' : 'pending');
  let childDeclined = req.childDeclined;
  let requesterChildWithdrawn = Boolean(req.requesterChildWithdrawn);
  let endedBy: FriendshipEndedBy = req.endedBy || '';
  let blocked = Boolean(req.blocked);
  let status: FriendRequest['status'] = req.status;

  if (action === 'approve_adult') {
    if (isRequester) requesterAdultApproved = true;
    else recipientAdultApproved = true;
    adultAuthorizationStatus =
      requesterAdultApproved && recipientAdultApproved ? 'approved' : 'pending';
    // Adult approval can NEVER override a child's refusal or substitute for child acceptance!
    if (
      !childDeclined &&
      recipientChildConsent !== 'declined' &&
      !requesterChildWithdrawn &&
      !blocked &&
      requesterAdultApproved &&
      recipientAdultApproved &&
      recipientChildConsent === 'accepted'
    ) {
      status = 'approved';
    }
  } else if (action === 'reject_adult') {
    adultAuthorizationStatus = 'rejected';
    status = 'declined';
  } else if (action === 'accept_child') {
    if (!childDeclined && recipientChildConsent !== 'declined') {
      recipientChildConsent = 'accepted';
      if (
        requesterAdultApproved &&
        recipientAdultApproved &&
        adultAuthorizationStatus === 'approved' &&
        !requesterChildWithdrawn &&
        !blocked
      ) {
        status = 'approved';
      }
    }
  } else if (action === 'decline_child') {
    recipientChildConsent = 'declined';
    childDeclined = true;
    status = 'declined';
  } else if (action === 'withdraw_child') {
    requesterChildWithdrawn = true;
    endedBy = 'child_requester';
    status = 'withdrawn';
  } else if (action === 'end_child') {
    endedBy = isRequester ? 'child_requester' : 'child_recipient';
    status = 'revoked';
  } else if (action === 'revoke_adult') {
    endedBy = 'adult';
    status = 'revoked';
  } else if (action === 'block') {
    blocked = true;
    status = 'blocked';
  }

  const basePatch = {
    adultAuthorizationStatus,
    recipientChildConsent,
    requesterChildWithdrawn,
    endedBy,
    blocked,
    status,
    updatedAt: serverTimestamp(),
  };

  const patch = isRequester
    ? {...basePatch, requesterAdultApproved}
    : {...basePatch, recipientAdultApproved, childDeclined};

  try {
    await updateDoc(doc(db, 'friendRequests', req.requestId), patch);
    return {
      ...req,
      requesterAdultApproved,
      recipientAdultApproved,
      adultAuthorizationStatus,
      recipientChildConsent,
      childDeclined,
      requesterChildWithdrawn,
      endedBy,
      blocked,
      status,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${req.requestId}`);
  }
}

export async function logCloudAuditEvent(event: AuditEvent): Promise<void> {
  try {
    await setDoc(doc(db, 'auditEvents', event.eventId), {
      eventId: event.eventId,
      familyId: event.familyId,
      ownerAdultUid: event.ownerAdultUid,
      category: event.category,
      summary: event.summary.slice(0, 200),
      actorName: event.actorName.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditEvents/${event.eventId}`);
  }
}

export async function syncCuratedMediaToCloud(item: CuratedMediaItem): Promise<void> {
  const ref = doc(db, 'curatedMedia', item.mediaId);
  const isDirectUpload = item.sourceType === 'direct_upload';
  try {
    await setDoc(ref, {
      mediaId: item.mediaId,
      familyId: item.familyId,
      ownerAdultUid: item.ownerAdultUid,
      sourceType: isDirectUpload ? 'direct_upload' : 'external_url',
      sourceUrl: item.sourceUrl.slice(0, 500),
      platform: item.platform,
      platformVideoId: (item.platformVideoId || '').slice(0, 64),
      embedUrl: !isDirectUpload && item.embeddable ? item.embedUrl.slice(0, 500) : '',
      title: item.title.slice(0, 140),
      description: (item.description || '').slice(0, 500),
      authorName: (item.authorName || 'Creator').slice(0, 80),
      thumbnailUrl: (item.thumbnailUrl || '').slice(0, 500),
      category: item.category,
      aspectRatio: item.aspectRatio,
      mimeType: (item.mimeType || '').slice(0, 40),
      fileName: (item.fileName || '').slice(0, 160),
      fileSizeBytes: Math.max(0, Number(item.fileSizeBytes || 0)),
      durationSec: Math.min(7200, Math.max(0, Math.round(Number(item.durationSec || 0)))),
      pinned: Boolean(item.pinned),
      enabled: false,
      favorite: Boolean(item.favorite),
      embeddable: isDirectUpload ? false : Boolean(item.embeddable),
      embedNote: (item.embedNote || '').slice(0, 320),
      approvalStatus: 'pending_approval',
      reviewerNote: '',
      reviewedAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `curatedMedia/${item.mediaId}`);
  }
}

export async function updateCloudCuratedMedia(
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
      | 'favorite'
      | 'approvalStatus'
      | 'reviewerNote'
      | 'reviewedAtMs'
    >
  >,
  snapshot?: CuratedMediaItem,
): Promise<void> {
  const ref = doc(db, 'curatedMedia', mediaId);
  const payload: Record<string, unknown> = {
    ...patch,
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.title === 'string') payload.title = patch.title.slice(0, 140);
  if (typeof patch.description === 'string') payload.description = patch.description.slice(0, 500);
  if (typeof patch.authorName === 'string') payload.authorName = patch.authorName.slice(0, 80);
  if (typeof patch.sourceUrl === 'string') payload.sourceUrl = patch.sourceUrl.slice(0, 500);
  if (typeof patch.reviewerNote === 'string') payload.reviewerNote = patch.reviewerNote.slice(0, 400);

  if (snapshot) {
    payload.sourceType = snapshot.sourceType === 'direct_upload' ? 'direct_upload' : 'external_url';
    if (payload.description === undefined) payload.description = (snapshot.description || '').slice(0, 500);
    if (payload.authorName === undefined) payload.authorName = (snapshot.authorName || 'Creator').slice(0, 80);
    payload.mimeType = (snapshot.mimeType || '').slice(0, 40);
    payload.fileName = (snapshot.fileName || '').slice(0, 160);
    payload.fileSizeBytes = Math.max(0, Number(snapshot.fileSizeBytes || 0));
    payload.durationSec = Math.min(7200, Math.max(0, Math.round(Number(snapshot.durationSec || 0))));
    if (payload.approvalStatus === undefined) payload.approvalStatus = snapshot.approvalStatus || 'pending_approval';
    if (payload.reviewerNote === undefined) payload.reviewerNote = (snapshot.reviewerNote || '').slice(0, 400);
    if (payload.reviewedAtMs === undefined) payload.reviewedAtMs = Math.max(0, Number(snapshot.reviewedAtMs || 0));
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `curatedMedia/${mediaId}`);
  }
}

export async function deleteCloudCuratedMedia(mediaId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'curatedMedia', mediaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `curatedMedia/${mediaId}`);
  }
}

export async function syncMediaCommentToCloud(comment: MediaComment): Promise<void> {
  const ref = doc(db, 'mediaComments', comment.commentId);
  try {
    await setDoc(ref, {
      commentId: comment.commentId,
      mediaId: comment.mediaId,
      mediaTitle: comment.mediaTitle.slice(0, 140),
      familyId: comment.familyId,
      ownerAdultUid: comment.ownerAdultUid,
      allowedAdultUids: comment.allowedAdultUids.slice(0, 20),
      authorChildId: comment.authorChildId,
      authorNickname: comment.authorNickname.slice(0, 40),
      authorAvatarColor: comment.authorAvatarColor.slice(0, 20),
      authorKind: comment.authorKind,
      text: comment.text.slice(0, 500),
      replyToId: comment.replyToId || '',
      status: comment.status,
      moderationReason: comment.moderationReason.slice(0, 240),
      moderationFlags: comment.moderationFlags.slice(0, 10),
      edited: comment.edited,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `mediaComments/${comment.commentId}`);
  }
}

export async function updateCloudMediaComment(
  commentId: string,
  patch: Partial<
    Pick<MediaComment, 'text' | 'status' | 'moderationReason' | 'moderationFlags' | 'edited'>
  >,
): Promise<void> {
  const ref = doc(db, 'mediaComments', commentId);
  try {
    await updateDoc(ref, {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mediaComments/${commentId}`);
  }
}

export async function deleteCloudMediaComment(commentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'mediaComments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `mediaComments/${commentId}`);
  }
}

export async function syncAdultNotificationToCloud(notif: AdultNotification): Promise<void> {
  const ref = doc(db, 'adultNotifications', notif.notificationId);
  try {
    await setDoc(ref, {
      notificationId: notif.notificationId,
      ownerAdultUid: notif.ownerAdultUid,
      familyId: notif.familyId,
      type: notif.type,
      childId: notif.childId.slice(0, 128),
      childNickname: notif.childNickname.slice(0, 40),
      mediaId: notif.mediaId.slice(0, 128),
      mediaTitle: notif.mediaTitle.slice(0, 140),
      commentId: notif.commentId.slice(0, 128),
      commentText: notif.commentText.slice(0, 500),
      moderationReason: notif.moderationReason.slice(0, 240),
      read: notif.read,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `adultNotifications/${notif.notificationId}`);
  }
}

export async function markCloudNotificationRead(notificationId: string, read: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'adultNotifications', notificationId), {
      read,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `adultNotifications/${notificationId}`);
  }
}

export async function syncModerationPolicyToCloud(
  adultUid: string,
  policy: ModerationPolicy,
  prefs: NotificationPreferences,
  screenTime?: Partial<CloudScreenTimeSettings>,
): Promise<void> {
  const timeRx = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
  const dailyTimeLimitMinutes = Math.min(
    480,
    Math.max(0, Math.round(Number(screenTime?.dailyTimeLimitMinutes ?? 0))),
  );
  const quietHoursEnabled = Boolean(screenTime?.quietHoursEnabled);
  const quietHoursStart =
    screenTime?.quietHoursStart && timeRx.test(screenTime.quietHoursStart)
      ? screenTime.quietHoursStart
      : '20:00';
  const quietHoursEnd =
    screenTime?.quietHoursEnd && timeRx.test(screenTime.quietHoursEnd)
      ? screenTime.quietHoursEnd
      : '07:00';

  const dateRx = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
  const payload: Record<string, unknown> = {
    ownerAdultUid: adultUid,
    customRestrictedWords: policy.customRestrictedWords.slice(0, 200),
    blockInsults: policy.blockInsults,
    blockThreats: policy.blockThreats,
    blockPersonalInfo: policy.blockPersonalInfo,
    useCustomDictionary: policy.useCustomDictionary,
    autoAction: policy.autoAction,
    maxCommentLength: Math.min(500, Math.max(40, policy.maxCommentLength)),
    browserPushEnabled: prefs.browserPushEnabled,
    notifyOnNormalComments: prefs.notifyOnNormalComments,
    notifyOnEdits: prefs.notifyOnEdits,
    notifyOnModerationAlerts: prefs.notifyOnModerationAlerts,
    dailyTimeLimitMinutes,
    quietHoursEnabled,
    quietHoursStart,
    quietHoursEnd,
    updatedAt: serverTimestamp(),
  };
  if (screenTime?.screenTimeDateKey && dateRx.test(screenTime.screenTimeDateKey)) {
    payload.screenTimeDateKey = screenTime.screenTimeDateKey;
  }
  if (typeof screenTime?.screenTimeUsedSeconds === 'number') {
    payload.screenTimeUsedSeconds = Math.min(
      86400,
      Math.max(0, Math.round(screenTime.screenTimeUsedSeconds)),
    );
  }
  if (typeof screenTime?.screenTimeBonusMinutes === 'number') {
    payload.screenTimeBonusMinutes = Math.min(
      480,
      Math.max(0, Math.round(screenTime.screenTimeBonusMinutes)),
    );
  }
  if (
    screenTime?.screenTimeQuietOverrideDate !== undefined &&
    (screenTime.screenTimeQuietOverrideDate === '' ||
      dateRx.test(screenTime.screenTimeQuietOverrideDate))
  ) {
    payload.screenTimeQuietOverrideDate = screenTime.screenTimeQuietOverrideDate;
  }

  try {
    await setDoc(doc(db, 'moderationPolicies', adultUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `moderationPolicies/${adultUid}`);
  }
}

export async function syncSharedVideoShareToCloud(share: SharedVideoShare): Promise<void> {
  const ref = doc(db, 'sharedVideoShares', share.shareId);
  try {
    await setDoc(ref, {
      shareId: share.shareId,
      friendRequestId: share.friendRequestId,
      senderAdultUid: share.senderAdultUid,
      senderFamilyId: share.senderFamilyId,
      senderChildId: share.senderChildId,
      senderChildNickname: share.senderChildNickname.slice(0, 40),
      senderAvatarColor: share.senderAvatarColor.slice(0, 20),
      recipientAdultUid: share.recipientAdultUid,
      recipientFamilyId: share.recipientFamilyId.slice(0, 128),
      recipientChildName: share.recipientChildName.slice(0, 40),
      videoKey: share.videoKey.slice(0, 160),
      sourceMediaId: share.sourceMediaId.slice(0, 128),
      sourceUrl: share.sourceUrl.slice(0, 500),
      platform: share.platform,
      platformVideoId: share.platformVideoId.slice(0, 64),
      embedUrl: share.embedUrl.slice(0, 500),
      title: share.title.slice(0, 140),
      authorName: share.authorName.slice(0, 80),
      thumbnailUrl: share.thumbnailUrl.slice(0, 500),
      category: share.category,
      aspectRatio: share.aspectRatio,
      status: 'pending',
      approvedMediaId: '',
      alreadyApprovedInHousehold: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sharedVideoShares/${share.shareId}`);
  }
}

export async function updateCloudSharedVideoShare(
  shareId: string,
  patch: {
    status: 'approved' | 'declined' | 'revoked';
    approvedMediaId: string;
    recipientFamilyId: string;
    alreadyApprovedInHousehold: boolean;
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'sharedVideoShares', shareId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedVideoShares/${shareId}`);
  }
}

export async function syncChildNotificationToCloud(notif: ChildNotification): Promise<void> {
  const ref = doc(db, 'childNotifications', notif.notificationId);
  try {
    await setDoc(ref, {
      notificationId: notif.notificationId,
      ownerAdultUid: notif.ownerAdultUid,
      familyId: notif.familyId,
      recipientChildId: notif.recipientChildId.slice(0, 128),
      type: notif.type,
      actorNickname: notif.actorNickname.slice(0, 40),
      actorAvatarColor: notif.actorAvatarColor.slice(0, 20),
      title: notif.title.slice(0, 140),
      message: notif.message.slice(0, 220),
      mediaId: notif.mediaId.slice(0, 128),
      postId: notif.postId.slice(0, 128),
      shareId: notif.shareId.slice(0, 128),
      storyId: (notif.storyId || '').slice(0, 128),
      dedupeKey: notif.dedupeKey.slice(0, 180),
      read: notif.read,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `childNotifications/${notif.notificationId}`);
  }
}

export async function markCloudChildNotificationRead(
  notificationId: string,
  read: boolean,
  storyId = '',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'childNotifications', notificationId), {
      read,
      storyId: storyId.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `childNotifications/${notificationId}`);
  }
}

export async function syncStoryToCloud(story: FriendStory): Promise<void> {
  const ref = doc(db, 'stories', story.storyId);
  try {
    await setDoc(ref, {
      storyId: story.storyId,
      familyId: story.familyId,
      creatorAdultUid: story.creatorAdultUid,
      creatorChildId: story.creatorChildId,
      creatorChildNickname: story.creatorChildNickname.slice(0, 40),
      creatorAvatarColor: story.creatorAvatarColor.slice(0, 20),
      format: story.format,
      title: story.title.slice(0, 120),
      textContent: story.textContent.slice(0, 600),
      bgColor: story.bgColor.slice(0, 24),
      textColor: story.textColor.slice(0, 24),
      mediaDataUrl: story.mediaDataUrl.length <= 490000 ? story.mediaDataUrl : '',
      localMediaCreationId: story.localMediaCreationId.slice(0, 128),
      mediaMimeType: story.mediaMimeType.slice(0, 80),
      durationSec: Math.min(600, Math.max(0, Number(story.durationSec || 0))),
      targetFriendRequestIds: story.targetFriendRequestIds.slice(0, 20),
      targetRecipientAdultUids: story.targetRecipientAdultUids.slice(0, 20),
      stage1ApprovedRecipientUids: [],
      creatorApprovalStatus: 'pending_approval',
      keepPrivateCopy: Boolean(story.keepPrivateCopy),
      version: 1,
      expiresAtMs: story.expiresAtMs,
      reviewerNote: '',
      reviewReasonCategory: '',
      reviewedByAdultUid: '',
      reviewedByAdultName: '',
      reviewedAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${story.storyId}`);
  }
}

export async function updateCloudStory(
  storyId: string,
  patch: Partial<{
    title: string;
    textContent: string;
    bgColor: string;
    textColor: string;
    mediaDataUrl: string;
    localMediaCreationId: string;
    mediaMimeType: string;
    durationSec: number;
    targetFriendRequestIds: string[];
    targetRecipientAdultUids: string[];
    stage1ApprovedRecipientUids: string[];
    creatorApprovalStatus: StoryApprovalStatus;
    keepPrivateCopy: boolean;
    version: number;
    expiresAtMs: number;
    reviewerNote: string;
    reviewReasonCategory: ReviewReasonCategory;
    reviewedByAdultUid: string;
    reviewedByAdultName: string;
    reviewedAtMs: number;
  }>,
): Promise<void> {
  try {
    const clean: Record<string, unknown> = {...patch, updatedAt: serverTimestamp()};
    if (typeof patch.mediaDataUrl === 'string' && patch.mediaDataUrl.length > 490000) {
      clean.mediaDataUrl = '';
    }
    if (patch.creatorApprovalStatus === 'approved') {
      // Never write private rejection/change-request notes or categories onto approved friend-readable docs
      clean.reviewerNote = '';
      clean.reviewReasonCategory = '';
    } else {
      if (typeof patch.reviewerNote === 'string') {
        clean.reviewerNote = patch.reviewerNote.slice(0, 400);
      }
      if (patch.reviewReasonCategory !== undefined) {
        clean.reviewReasonCategory = normalizeReviewReasonCategory(patch.reviewReasonCategory);
      }
    }
    if (typeof patch.reviewedByAdultName === 'string') {
      clean.reviewedByAdultName = patch.reviewedByAdultName.slice(0, 80);
    }
    await updateDoc(doc(db, 'stories', storyId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stories/${storyId}`);
  }
}

export async function deleteCloudStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

export async function syncStoryDeliveryToCloud(delivery: StoryDelivery): Promise<void> {
  const ref = doc(db, 'storyDeliveries', delivery.deliveryId);
  try {
    await setDoc(ref, {
      deliveryId: delivery.deliveryId,
      storyId: delivery.storyId,
      storyVersion: delivery.storyVersion,
      friendRequestId: delivery.friendRequestId,
      senderAdultUid: delivery.senderAdultUid,
      senderFamilyId: delivery.senderFamilyId,
      senderChildId: delivery.senderChildId,
      senderChildNickname: delivery.senderChildNickname.slice(0, 40),
      senderAvatarColor: delivery.senderAvatarColor.slice(0, 20),
      recipientAdultUid: delivery.recipientAdultUid,
      recipientFamilyId: delivery.recipientFamilyId.slice(0, 128),
      recipientChildName: delivery.recipientChildName.slice(0, 40),
      storyTitle: delivery.storyTitle.slice(0, 120),
      storyFormat: delivery.storyFormat,
      status: 'pending',
      creatorRevoked: false,
      expiresAtMs: delivery.expiresAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `storyDeliveries/${delivery.deliveryId}`);
  }
}

export async function updateCloudStoryDeliveryByRecipient(
  deliveryId: string,
  patch: {status: 'approved' | 'rejected' | 'declined' | 'revoked'; recipientFamilyId: string},
): Promise<void> {
  try {
    await updateDoc(doc(db, 'storyDeliveries', deliveryId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `storyDeliveries/${deliveryId}`);
  }
}

export async function updateCloudStoryDeliveryBySender(
  deliveryId: string,
  patch: {
    status: 'pending_approval' | 'pending' | 'revoked';
    creatorRevoked: boolean;
    storyVersion: number;
    storyTitle: string;
    storyFormat: StoryDelivery['storyFormat'];
    expiresAtMs: number;
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'storyDeliveries', deliveryId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `storyDeliveries/${deliveryId}`);
  }
}

export async function logCloudApprovalHistory(entry: ApprovalHistoryEntry): Promise<void> {
  try {
    await setDoc(doc(db, 'approvalHistory', entry.entryId), {
      entryId: entry.entryId,
      familyId: entry.familyId,
      ownerAdultUid: entry.ownerAdultUid,
      contentType: entry.contentType,
      contentId: entry.contentId.slice(0, 160),
      contentTitle: entry.contentTitle.slice(0, 140),
      contentFormat: entry.contentFormat,
      childId: entry.childId.slice(0, 128),
      childName: entry.childName.slice(0, 40),
      action: entry.action,
      reviewerAdultUid: entry.reviewerAdultUid.slice(0, 128),
      reviewerName: entry.reviewerName.slice(0, 80),
      note: entry.note.slice(0, 400),
      reasonCategory: normalizeReviewReasonCategory(entry.reasonCategory),
      version: Math.max(1, Number(entry.version || 1)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `approvalHistory/${entry.entryId}`);
  }
}

export async function syncBlockedAccountToCloud(entry: BlockedAccount): Promise<void> {
  try {
    await setDoc(doc(db, 'blockedAccounts', entry.blockId), {
      blockId: entry.blockId,
      familyId: entry.familyId,
      ownerAdultUid: entry.ownerAdultUid,
      blockedAdultUid: entry.blockedAdultUid,
      blockedLabel: entry.blockedLabel.slice(0, 60),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `blockedAccounts/${entry.blockId}`);
  }
}

export async function deleteCloudBlockedAccount(blockId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blockedAccounts', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blockedAccounts/${blockId}`);
  }
}

export async function syncAccessibilityPrefsToCloud(
  prefs: AccessibilityPreferences,
): Promise<void> {
  try {
    await setDoc(doc(db, 'accessibilityPreferences', prefs.childId), {
      childId: prefs.childId,
      familyId: prefs.familyId,
      ownerAdultUid: prefs.ownerAdultUid,
      readingLevel: prefs.readingLevel,
      customLanguageLevel: prefs.customLanguageLevel,
      ttsEnabled: Boolean(prefs.ttsEnabled),
      ttsSpeed: Number(prefs.ttsSpeed || 1),
      wordHighlight: Boolean(prefs.wordHighlight),
      dyslexiaFont: prefs.dyslexiaFont,
      fontSize: prefs.fontSize,
      lineSpacing: prefs.lineSpacing,
      letterSpacing: prefs.letterSpacing,
      highContrast: Boolean(prefs.highContrast),
      reducedMotion: Boolean(prefs.reducedMotion),
      clearIconLabels: Boolean(prefs.clearIconLabels),
      pictureSupportedNav: Boolean(prefs.pictureSupportedNav),
      voiceDictationEnabled: Boolean(prefs.voiceDictationEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `accessibilityPreferences/${prefs.childId}`,
    );
  }
}

export async function deleteAllCloudHouseholdData(uid: string, familyId: string): Promise<void> {
  try {
    const refsToDelete: ReturnType<typeof doc>[] = [];
    const seenPaths = new Set<string>();
    const enqueue = (ref: ReturnType<typeof doc>) => {
      if (!seenPaths.has(ref.path)) {
        seenPaths.add(ref.path);
        refsToDelete.push(ref);
      }
    };

    const [
      childSnap,
      a11ySnap,
      postSnap,
      siteSnap,
      invSnap,
      frReqSnap,
      frRecSnap,
      auditSnap,
      mediaSnap,
      mediaCommentSnap,
      adultNotifSnap,
      shareSendSnap,
      shareRecSnap,
      childNotifSnap,
      storySnap,
      delivSendSnap,
      delivRecSnap,
      historySnap,
      blockedSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'children'), where('ownerAdultUid', '==', uid), limit(100))),
      getDocs(
        query(collection(db, 'accessibilityPreferences'), where('ownerAdultUid', '==', uid), limit(100)),
      ),
      getDocs(query(collection(db, 'sharedPosts'), where('ownerAdultUid', '==', uid), limit(200))),
      getDocs(query(collection(db, 'approvedSites'), where('ownerAdultUid', '==', uid), limit(200))),
      getDocs(
        query(collection(db, 'qrInvitations'), where('createdByAdultUid', '==', uid), limit(200)),
      ),
      getDocs(
        query(collection(db, 'friendRequests'), where('requesterAdultUid', '==', uid), limit(200)),
      ),
      getDocs(
        query(collection(db, 'friendRequests'), where('recipientAdultUid', '==', uid), limit(200)),
      ),
      getDocs(query(collection(db, 'auditEvents'), where('ownerAdultUid', '==', uid), limit(200))),
      getDocs(query(collection(db, 'curatedMedia'), where('ownerAdultUid', '==', uid), limit(200))),
      getDocs(query(collection(db, 'mediaComments'), where('ownerAdultUid', '==', uid), limit(200))),
      getDocs(
        query(collection(db, 'adultNotifications'), where('ownerAdultUid', '==', uid), limit(200)),
      ),
      getDocs(
        query(collection(db, 'sharedVideoShares'), where('senderAdultUid', '==', uid), limit(200)),
      ),
      getDocs(
        query(collection(db, 'sharedVideoShares'), where('recipientAdultUid', '==', uid), limit(200)),
      ),
      getDocs(
        query(collection(db, 'childNotifications'), where('ownerAdultUid', '==', uid), limit(200)),
      ),
      getDocs(query(collection(db, 'stories'), where('creatorAdultUid', '==', uid), limit(200))),
      getDocs(
        query(collection(db, 'storyDeliveries'), where('senderAdultUid', '==', uid), limit(200)),
      ),
      getDocs(
        query(collection(db, 'storyDeliveries'), where('recipientAdultUid', '==', uid), limit(200)),
      ),
      getDocs(query(collection(db, 'approvalHistory'), where('ownerAdultUid', '==', uid), limit(200))),
      getDocs(query(collection(db, 'blockedAccounts'), where('ownerAdultUid', '==', uid), limit(200))),
    ]);

    for (const postDoc of postSnap.docs) {
      const [cSnap, lSnap] = await Promise.all([
        getDocs(query(collection(db, 'sharedPosts', postDoc.id, 'comments'), limit(200))),
        getDocs(query(collection(db, 'sharedPosts', postDoc.id, 'likes'), limit(200))),
      ]);
      cSnap.docs.forEach((d) => enqueue(d.ref));
      lSnap.docs.forEach((d) => enqueue(d.ref));
      enqueue(postDoc.ref);
    }

    for (const invDoc of invSnap.docs) {
      const sc = invDoc.data().shortCode;
      if (typeof sc === 'string' && /^KP-[A-Z0-9]{4,12}$/.test(sc)) {
        enqueue(doc(db, 'qrCodeIndex', sc));
      }
      enqueue(invDoc.ref);
    }

    [
      childSnap,
      a11ySnap,
      siteSnap,
      frReqSnap,
      frRecSnap,
      auditSnap,
      mediaSnap,
      mediaCommentSnap,
      adultNotifSnap,
      shareSendSnap,
      shareRecSnap,
      childNotifSnap,
      storySnap,
      delivSendSnap,
      delivRecSnap,
      historySnap,
      blockedSnap,
    ].forEach((snap) => snap.docs.forEach((d) => enqueue(d.ref)));

    const policyRef = doc(db, 'moderationPolicies', uid);
    const policySnap = await getDoc(policyRef);
    if (policySnap.exists()) enqueue(policyRef);

    if (familyId && familyId !== 'local_family') {
      const famRef = doc(db, 'families', familyId);
      const famSnap = await getDoc(famRef);
      if (famSnap.exists() && famSnap.data().ownerUid === uid) {
        enqueue(famRef);
      }
    }

    const adultRef = doc(db, 'adults', uid);
    const adultSnap = await getDoc(adultRef);
    if (adultSnap.exists()) enqueue(adultRef);

    for (let i = 0; i < refsToDelete.length; i += 350) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + 350).forEach((r) => batch.delete(r));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `household/${uid}`);
  }
}

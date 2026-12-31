import React, {useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  CheckCircle2,
  Clipboard,
  Clock,
  Eye,
  EyeOff,
  Film,
  Globe,
  History,
  Link2,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  MoonStar,
  Pencil,
  Pin,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {
  AVATAR_COLORS,
  CURATED_MEDIA_CATEGORIES,
  MEDIA_PLATFORM_LABELS,
  REVIEW_REASON_CATEGORIES,
  SITE_CATEGORIES,
  applyReadingLevelPreset,
  getFriendlyReviewReasonMeta,
  getFriendshipDisplayStatus,
  getNormalizedChildConsent,
  isCuratedMediaPlayableForChild,
  normalizeApprovalStatus,
  type AgeGroup,
  type CommentModerationStatus,
  type CuratedMediaCategory,
  type DyslexiaFont,
  type InviteType,
  type ReadingLevel,
  type ReviewReasonCategory,
  type SiteCategory,
} from '../types';
import {
  cleanVideoFileNameTitle,
  detectMediaPlatform,
  SUPPORTED_MEDIA_PLATFORMS_LABEL,
  validateDirectVideoFile,
} from '../lib/mediaResolver';
import {DEFAULT_RESTRICTED_WORDS} from '../lib/moderation';
import {validateAdultPasswordStrength} from '../lib/localDb';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserAlertNotification,
  type BrowserNotificationPermissionState,
} from '../lib/notifications';
import {ApprovalStatusBadge} from './ApprovalStatusBadge';
import {MediaArtwork, formatRelativeTime, formatRemainingTime} from './MediaArtwork';
import {QrCodeCard} from './QrModals';
import {PWAInstallButton} from './PWAInstallButton';

export const AdultManagementPanel: React.FC<{isCompanion?: boolean}> = ({isCompanion = false}) => {
  const {
    adultUser,
    isOnline,
    isSyncing,
    lastSyncedAtMs,
    syncNow,
    signInAdult,
    signOutAdultAccount,
    lockAdultSession,
    hasAdultPassword,
    setupAdultPassword,
    changeAdultPassword,
    settings,
    updateSettings,
    childrenProfiles,
    activeChild,
    addChildProfile,
    updateChildProfile,
    deleteChildProfile,
    deleteHouseholdAccountAndData,
    sharedPosts,
    creations,
    comments,
    moderatePost,
    approvalHistory,
    pendingApprovalCount,
    friendRequests,
    blockedAccounts,
    respondFriendRequest,
    blockFriendAccount,
    unblockFriendAccount,
    invitations,
    createQrInvite,
    createChildDevicePairInvite,
    approvedSites,
    addApprovedSite,
    removeApprovedSite,
    curatedMedia,
    mediaBlobUrls,
    addCuratedMediaFromUrl,
    addCuratedMediaFromFile,
    reviewCuratedMedia,
    updateCuratedMedia,
    removeCuratedMedia,
    setAdultPreviewMedia,
    mediaComments,
    moderateMediaComment,
    adultNotifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    moderationPolicy,
    updateModerationPolicy,
    notificationPrefs,
    updateNotificationPrefs,
    dailyUsedMinutes,
    dailyLimitMinutes,
    effectiveDailyLimitMinutes,
    remainingPlaygroundMinutes,
    isQuietHoursActive,
    grantExtraPlaygroundMinutes,
    resetDailyPlaygroundTime,
    resendVerificationEmail,
    refreshVerificationStatus,
    auditEvents,
    setOpenQrScannerModal,
    setMode,
    setSection,
    showToast,
    sharedVideoShares,
    pendingIncomingVideoShares,
    previewSharedVideoShare,
    reviewSharedVideoShare,
    stories,
    storyDeliveries,
    pendingCreatorStories,
    pendingIncomingStoryDeliveries,
    openStoryById,
    reviewStoryCreatorApproval,
    reviewStoryDelivery,
    getAccessibilityPrefsForChild,
    updateAccessibilityPrefs,
  } = useApp();

  const [tab, setTab] = useState<
    | 'approvals'
    | 'notifications'
    | 'media'
    | 'comments'
    | 'moderation'
    | 'overview'
    | 'children'
    | 'content'
    | 'friends'
    | 'sites'
    | 'activity'
  >('approvals');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewCategories, setReviewCategories] = useState<Record<string, ReviewReasonCategory>>({});
  const getNote = (id: string) => reviewNotes[id] || '';
  const setNote = (id: string, val: string) =>
    setReviewNotes((prev) => ({...prev, [id]: val}));
  const getCategory = (id: string): ReviewReasonCategory => reviewCategories[id] || '';
  const setCategory = (id: string, cat: ReviewReasonCategory) =>
    setReviewCategories((prev) => ({
      ...prev,
      [id]: prev[id] === cat ? '' : cat,
    }));
  const clearNote = (id: string) => {
    setReviewNotes((prev) => {
      const next = {...prev};
      delete next[id];
      return next;
    });
    setReviewCategories((prev) => {
      const next = {...prev};
      delete next[id];
      return next;
    });
  };

  // Email verification banner state
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  // Comment history filters
  const [commentFilterChild, setCommentFilterChild] = useState<string>('all');
  const [commentFilterStatus, setCommentFilterStatus] = useState<'all' | CommentModerationStatus>('all');
  const [commentSearch, setCommentSearch] = useState('');

  // Moderation dictionary & browser push state
  const [newWordInput, setNewWordInput] = useState('');
  const [browserPerm, setBrowserPerm] = useState<BrowserNotificationPermissionState>(() =>
    getBrowserNotificationPermission(),
  );

  // Add Video Library state (Option 1: External URL & Option 2: Direct Upload)
  const [addVideoMethod, setAddVideoMethod] = useState<'url' | 'upload'>('url');
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [mediaUrlTitle, setMediaUrlTitle] = useState('');
  const [mediaUrlDescription, setMediaUrlDescription] = useState('');
  const [mediaUrlAuthor, setMediaUrlAuthor] = useState('');
  const [mediaCategoryInput, setMediaCategoryInput] = useState<CuratedMediaCategory>('Learning');
  const [mediaResolving, setMediaResolving] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [mediaFilterCat, setMediaFilterCat] = useState<'All' | CuratedMediaCategory>('All');
  const [lastAddedMediaId, setLastAddedMediaId] = useState<string | null>(null);
  const [urlPublishDirectly, setUrlPublishDirectly] = useState(true);

  // Direct Video Upload state (MP4 / WebM)
  const [uploadPublishDirectly, setUploadPublishDirectly] = useState(true);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadAuthor, setUploadAuthor] = useState('');
  const [uploadSourceUrl, setUploadSourceUrl] = useState('');
  const [uploadCategory, setUploadCategory] = useState<CuratedMediaCategory>('Learning');
  const [uploadDragOver, setUploadDragOver] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [uploadError, setUploadError] = useState('');
  const uploadInputRef = React.useRef<HTMLInputElement | null>(null);

  // Inline Edit Media state
  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [editMediaTitle, setEditMediaTitle] = useState('');
  const [editMediaDescription, setEditMediaDescription] = useState('');
  const [editMediaAuthor, setEditMediaAuthor] = useState('');
  const [editMediaSourceUrl, setEditMediaSourceUrl] = useState('');
  const [editMediaCategory, setEditMediaCategory] = useState<CuratedMediaCategory>('Learning');

  // Add child form
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState<AgeGroup>('9-11');
  const [childColor, setChildColor] = useState(AVATAR_COLORS[0]);

  // Add site form
  const [siteTitle, setSiteTitle] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [siteCat, setSiteCat] = useState<SiteCategory>('Science & Nature');
  const [siteDesc, setSiteDesc] = useState('');
  const [siteEmbed, setSiteEmbed] = useState(false);

  // Create invite & child device pairing state
  const [invType, setInvType] = useState<InviteType>('adult_to_child');
  const [invLabel, setInvLabel] = useState('');
  const [pairChildId, setPairChildId] = useState(activeChild.childId);
  const [latestPairInviteId, setLatestPairInviteId] = useState<string | null>(null);

  // Adult Password management state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  // Child & Household deletion state
  const [confirmDeleteChildId, setConfirmDeleteChildId] = useState<string | null>(null);
  const [deleteHouseOpen, setDeleteHouseOpen] = useState(false);
  const [deleteHousePw, setDeleteHousePw] = useState('');
  const [showDeleteHousePw, setShowDeleteHousePw] = useState(false);
  const [deleteHouseAck, setDeleteHouseAck] = useState(false);
  const [deleteHouseBusy, setDeleteHouseBusy] = useState(false);
  const [deleteHouseErr, setDeleteHouseErr] = useState('');

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    const trimmedNew = newPassword.trim();
    const strength = validateAdultPasswordStrength(trimmedNew);
    if (!strength.valid) {
      setPwErr(strength.message || 'Password does not meet security requirements.');
      return;
    }
    if (trimmedNew !== confirmNewPassword.trim()) {
      setPwErr('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      if (hasAdultPassword) {
        await changeAdultPassword(currentPassword.trim(), trimmedNew);
        setPwMsg('Adult Password updated.');
      } else {
        await setupAdultPassword(trimmedNew);
        setPwMsg('Adult Password saved.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Unable to update Adult Password.');
    } finally {
      setPwBusy(false);
    }
  };

  const handleDeleteAllHouseholdData = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteHouseErr('');
    if (!deleteHouseAck) {
      setDeleteHouseErr('Please confirm that you understand all household data will be permanently deleted.');
      return;
    }
    if (hasAdultPassword && !deleteHousePw.trim()) {
      setDeleteHouseErr('Enter your Adult Password to confirm permanent deletion.');
      return;
    }
    setDeleteHouseBusy(true);
    try {
      await deleteHouseholdAccountAndData(deleteHousePw.trim());
      setDeleteHouseOpen(false);
      setDeleteHousePw('');
      setDeleteHouseAck(false);
    } catch (err) {
      setDeleteHouseErr(err instanceof Error ? err.message : 'Could not delete household data.');
    } finally {
      setDeleteHouseBusy(false);
    }
  };

  const pendingPosts = sharedPosts.filter(
    (p) => normalizeApprovalStatus(p.approvalStatus) === 'pending_approval',
  );
  const pendingFriends = friendRequests.filter(
    (f) =>
      f.status === 'pending' &&
      !f.blocked &&
      !f.childDeclined &&
      !f.requesterChildWithdrawn &&
      getNormalizedChildConsent(f) !== 'declined',
  );
  const heldCommentsCount = mediaComments.filter((c) => c.status === 'held').length;

  const filteredMediaComments = mediaComments
    .filter((c) => {
      if (commentFilterChild !== 'all' && c.authorChildId !== commentFilterChild) return false;
      if (commentFilterStatus !== 'all' && c.status !== commentFilterStatus) return false;
      if (commentSearch.trim()) {
        const q = commentSearch.trim().toLowerCase();
        return (
          c.mediaTitle.toLowerCase().includes(q) ||
          c.text.toLowerCase().includes(q) ||
          c.authorNickname.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const handleAddDictionaryWord = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newWordInput.trim().toLowerCase();
    if (clean.length < 2) return;
    if (moderationPolicy.customRestrictedWords.includes(clean)) {
      showToast('That word or phrase is already in the list.', 'warning');
      return;
    }
    await updateModerationPolicy({
      customRestrictedWords: [...moderationPolicy.customRestrictedWords, clean],
    });
    setNewWordInput('');
  };

  const handleRemoveDictionaryWord = async (word: string) => {
    await updateModerationPolicy({
      customRestrictedWords: moderationPolicy.customRestrictedWords.filter((w) => w !== word),
    });
  };

  const handleToggleBrowserPush = async (enable: boolean) => {
    if (!enable) {
      await updateNotificationPrefs({browserPushEnabled: false});
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      await updateNotificationPrefs({browserPushEnabled: true});
    } else if (perm === 'unsupported') {
      showToast('This browser does not support push alerts. In-app alerts remain active.', 'warning');
    } else {
      showToast('Browser notifications are blocked in site settings. In-app alerts remain active.', 'warning');
    }
  };

  const handleSendTestAlert = async () => {
    const ok = await sendBrowserAlertNotification(
      'Kids Playground Test Alert',
      'Browser alerts are active for your supervising adult account.',
      'kp_test_alert',
    );
    if (ok) {
      showToast('Sent a test browser notification!', 'success');
    } else {
      showToast('Could not send browser notification — check permission status.', 'warning');
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyingEmail(true);
    try {
      await refreshVerificationStatus();
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleResendVerification = async () => {
    setVerifyingEmail(true);
    try {
      await resendVerificationEmail();
    } catch {
      showToast('Please wait a moment before requesting another verification email.', 'warning');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleAddChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!childName.trim()) return;
    await addChildProfile(childName, childAge, childColor);
    setChildName('');
  };

  const handleAddSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteTitle.trim() || !siteUrl.trim()) return;
    await addApprovedSite({
      title: siteTitle,
      url: siteUrl,
      category: siteCat,
      description: siteDesc.trim() || 'Adult-approved destination for curious learners.',
      embeddable: siteEmbed,
      safeForAges: 'Ages 6–12',
    });
    setSiteTitle('');
    setSiteUrl('');
    setSiteDesc('');
    setSiteEmbed(false);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const inv = await createQrInvite(invType, invLabel.trim() || 'Family Link', 24);
    setInvLabel('');
    showToast(`Generated ${inv.shortCode} (single-use, 24h expiry).`, 'success');
  };

  const handleGenerateDevicePair = async () => {
    const inv = await createChildDevicePairInvite(pairChildId || activeChild.childId);
    setLatestPairInviteId(inv.inviteId);
    showToast(`Pairing link & QR ready for ${inv.label} (${inv.shortCode}).`, 'success');
  };

  const latestDevicePairInvite =
    invitations.find((i) => i.inviteId === latestPairInviteId) ||
    invitations.find((i) => i.inviteType === 'adult_to_child' && !i.used) ||
    null;

  const detectedPlatform = detectMediaPlatform(mediaUrlInput);
  const lastAddedItem = curatedMedia.find((m) => m.mediaId === lastAddedMediaId) || null;
  const pendingLibraryMedia = curatedMedia.filter(
    (m) => (m.approvalStatus || 'pending_approval') === 'pending_approval',
  );
  const filteredCuratedMedia = curatedMedia.filter(
    (m) => mediaFilterCat === 'All' || m.category === mediaFilterCat,
  );

  const handleAddMediaUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaUrlInput.trim()) return;
    setMediaError('');
    setMediaResolving(true);
    try {
      const added = await addCuratedMediaFromUrl(mediaUrlInput, {
        category: mediaCategoryInput,
        title: mediaUrlTitle,
        description: mediaUrlDescription,
        authorName: mediaUrlAuthor,
      });
      setLastAddedMediaId(added.mediaId);
      setMediaUrlInput('');
      setMediaUrlTitle('');
      setMediaUrlDescription('');
      setMediaUrlAuthor('');
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to add this media link.');
    } finally {
      setMediaResolving(false);
    }
  };

  const handleSelectUploadFile = (file: File | null) => {
    setUploadError('');
    if (!file) {
      setUploadFile(null);
      return;
    }
    try {
      validateDirectVideoFile(file);
      setUploadFile(file);
      if (!uploadTitle.trim()) {
        setUploadTitle(cleanVideoFileNameTitle(file.name));
      }
    } catch (err) {
      setUploadFile(null);
      setUploadError(err instanceof Error ? err.message : 'Unsupported video file.');
    }
  };

  const handleDropUpload = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setUploadDragOver(false);
    const file = e.dataTransfer.files?.[0] || null;
    if (file) {
      handleSelectUploadFile(file);
    }
  };

  const handlePasteUpload = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const fileItem = items.find((it) => it.kind === 'file');
    const pastedFile = fileItem?.getAsFile() || e.clipboardData?.files?.[0] || null;
    if (pastedFile) {
      e.preventDefault();
      handleSelectUploadFile(pastedFile);
      return;
    }
    const pastedText = e.clipboardData?.getData('text/plain')?.trim() || '';
    if (pastedText && /^https?:\/\//i.test(pastedText)) {
      setUploadError(
        'Your clipboard has a web URL. Switch to "External URL" to embed a web video link, or copy an MP4/WebM file.',
      );
    }
  };

  const handlePasteClipboardButton = async () => {
    setUploadError('');
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      setUploadError('Press Ctrl+V / Cmd+V inside the upload box to paste a copied video file.');
      return;
    }
    try {
      if (typeof navigator.clipboard.read === 'function') {
        const clipItems = await navigator.clipboard.read();
        for (const clip of clipItems) {
          const videoType = clip.types.find(
            (t) => t === 'video/mp4' || t === 'video/webm' || t.startsWith('video/'),
          );
          if (videoType) {
            const blob = await clip.getType(videoType);
            const ext = videoType.includes('webm') ? 'webm' : 'mp4';
            const pastedFile = new File([blob], `pasted-video.${ext}`, {type: videoType});
            handleSelectUploadFile(pastedFile);
            return;
          }
        }
      }
      setUploadError(
        'No MP4 or WebM video file was found in the clipboard. You can drag-and-drop a file or press Ctrl+V / Cmd+V here.',
      );
    } catch {
      setUploadError(
        'Browser clipboard read requires focus — click the dropzone and press Ctrl+V / Cmd+V, or drag-and-drop the video file.',
      );
    }
  };

  const handleSubmitDirectUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadError('Select, drop, or paste an MP4 or WebM video file first.');
      return;
    }
    setUploadError('');
    setUploadBusy(true);
    setUploadProgress(8);
    setUploadStage('Validating MP4/WebM video file...');
    try {
      const added = await addCuratedMediaFromFile({
        file: uploadFile,
        title: uploadTitle,
        description: uploadDescription,
        authorName: uploadAuthor,
        sourceUrl: uploadSourceUrl,
        category: uploadCategory,
        onProgress: (pct, stage) => {
          setUploadProgress(pct);
          setUploadStage(stage);
        },
      });
      setLastAddedMediaId(added.mediaId);
      setUploadFile(null);
      setUploadTitle('');
      setUploadDescription('');
      setUploadAuthor('');
      setUploadSourceUrl('');
      if (uploadInputRef.current) {
        uploadInputRef.current.value = '';
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload this video file.');
    } finally {
      setUploadBusy(false);
    }
  };

  const startEditingMedia = (item: (typeof curatedMedia)[number]) => {
    setEditingMediaId(item.mediaId);
    setEditMediaTitle(item.title);
    setEditMediaDescription(item.description || '');
    setEditMediaAuthor(item.authorName || '');
    setEditMediaSourceUrl(item.sourceUrl || '');
    setEditMediaCategory(item.category);
  };

  const saveEditingMedia = async (mediaId: string) => {
    await updateCuratedMedia(mediaId, {
      title: editMediaTitle,
      description: editMediaDescription,
      authorName: editMediaAuthor,
      sourceUrl: editMediaSourceUrl,
      category: editMediaCategory,
    });
    setEditingMediaId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {adultUser ? `Signed in as ${adultUser.email}` : 'Protected on-device adult session'}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">
            {isCompanion ? 'Adult Companion Dashboard' : 'On-Device Adult Section'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!adultUser && isOnline && (
            <button
              type="button"
              onClick={signInAdult}
              className="min-h-[40px] px-3.5 rounded-xl bg-ink text-white dark:bg-white dark:text-ink text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Connect Google Cloud</span>
            </button>
          )}
          {adultUser && (
            <button
              type="button"
              onClick={syncNow}
              disabled={isSyncing || !isOnline}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing…' : 'Sync Cloud'}</span>
            </button>
          )}
          {!isCompanion && (
            <button
              type="button"
              onClick={() => setMode('companion')}
              className="min-h-[40px] px-3.5 rounded-xl bg-coral text-white text-xs font-medium hover:bg-coral-hover cursor-pointer whitespace-nowrap"
            >
              Open Companion View
            </button>
          )}
          <button
            type="button"
            onClick={lockAdultSession}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
          {adultUser && (
            <button
              type="button"
              onClick={signOutAdultAccount}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      </div>

      {/* Email Verification Banner for unverified email/password adult accounts */}
      {adultUser && !adultUser.emailVerified && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Mail className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                Verify your email to enable cloud sync
              </h3>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                We sent a confirmation link to <strong>{adultUser.email}</strong>. Everything stays
                saved safely on this device in the meantime.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={verifyingEmail}
              onClick={handleResendVerification}
              className="min-h-[36px] px-3 rounded-lg border border-amber-400 dark:border-amber-600 text-xs font-medium text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer disabled:opacity-50"
            >
              Resend Email
            </button>
            <button
              type="button"
              disabled={verifyingEmail}
              onClick={handleRefreshVerification}
              className="min-h-[36px] px-3 rounded-lg bg-amber-700 text-white text-xs font-medium hover:bg-amber-800 cursor-pointer disabled:opacity-50"
            >
              {verifyingEmail ? 'Checking…' : 'I Verified — Refresh'}
            </button>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
        {[
          {
            id: 'approvals' as const,
            label:
              pendingApprovalCount > 0
                ? `Pending Approvals (${pendingApprovalCount})`
                : 'Pending Approvals',
          },
          {
            id: 'notifications' as const,
            label:
              unreadNotificationCount > 0
                ? `Notifications (${unreadNotificationCount})`
                : 'Notifications',
          },
          {
            id: 'media' as const,
            label: `Media Feed (${curatedMedia.length})`,
          },
          {
            id: 'comments' as const,
            label:
              heldCommentsCount > 0
                ? `Comments (${heldCommentsCount} held)`
                : `Comments (${mediaComments.length})`,
          },
          {id: 'moderation' as const, label: 'Moderation & Alerts'},
          {id: 'overview' as const, label: 'Overview'},
          {id: 'children' as const, label: `Children (${childrenProfiles.length})`},
          {id: 'content' as const, label: `Child Posts (${sharedPosts.length})`},
          {id: 'friends' as const, label: `Friends & QR (${pendingFriends.length})`},
          {id: 'sites' as const, label: `Explore Sites (${approvedSites.length})`},
          {id: 'activity' as const, label: 'Activity Log'},
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-ink text-white dark:bg-coral'
                : 'bg-white dark:bg-surface-dark border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'approvals' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Mandatory Parental Approval Queue</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every child video, audio clip, drawing, text story, and shared item stays private until an authorized adult approves it.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-3 py-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              <Lock className="h-3 w-3" />
              <span>Always On</span>
            </span>
          </div>

          {pendingApprovalCount === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark py-12 px-6 text-center">
              <CheckCheck className="h-8 w-8 text-teal-600 dark:text-teal-400 mx-auto" />
              <h4 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                Nothing waiting for approval
              </h4>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                New child creations, edits to existing posts, 24-hour stories, and incoming friend shares will appear here for review before publishing.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1. Child-Submitted Posts / Videos / Audio / Drawings / Text */}
              {pendingPosts.map((post) => {
                const orig = post.linkedOriginalId
                  ? creations.find((c) => c.id === post.linkedOriginalId)
                  : undefined;
                const childProfile = childrenProfiles.find((c) => c.childId === post.authorChildId);
                const noteVal = getNote(post.postId);
                const selectedCategory = getCategory(post.postId);
                const selectedCatMeta = getFriendlyReviewReasonMeta(selectedCategory);
                const itemHistory = approvalHistory.filter(
                  (h) => h.contentType === 'post' && h.contentId === post.postId,
                );
                const previewBlobUrl = post.previewBlobUrl || undefined;
                const suggestions = selectedCatMeta
                  ? selectedCatMeta.adultSuggestedNotes
                  : [
                      'Great start! Add a short title or caption and send it back.',
                      'Let’s keep personal details private before sharing with friends.',
                      'Awesome effort! Let’s keep this one private in My Space.',
                    ];

                return (
                  <div
                    key={post.postId}
                    className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-surface-dark p-4 sm:p-5 space-y-4 shadow-sm"
                  >
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="w-full md:w-48 shrink-0">
                        <MediaArtwork
                          imageUrl={post.previewImageUrl || previewBlobUrl}
                          alt={post.title}
                          accentTheme={post.accentTheme}
                          mediaType={post.mediaType}
                          className="rounded-xl"
                          aspectClass="aspect-[4/3]"
                        />
                        {orig?.textContent && (
                          <div
                            className="mt-2 rounded-lg p-2.5 text-[11px] leading-snug line-clamp-3 border border-slate-200 dark:border-slate-700"
                            style={{
                              backgroundColor: orig.bgColor || '#F8FAFC',
                              color: orig.textColor || '#0F172A',
                            }}
                          >
                            {orig.textContent}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className="inline-flex h-6 w-6 rounded-full items-center justify-center text-white text-[10px] font-bold shrink-0"
                            style={{backgroundColor: post.authorAvatarColor}}
                          >
                            {post.authorName[0]?.toUpperCase() || '?'}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {post.authorName}
                          </span>
                          {childProfile && (
                            <span className="text-slate-400">Ages {childProfile.ageGroup}</span>
                          )}
                          <span className="text-slate-400">·</span>
                          <span className="capitalize font-medium text-amber-800 dark:text-amber-300">
                            {post.mediaType}
                          </span>
                          <span className="text-slate-400">· v{post.version || 1}</span>
                          <span className="text-slate-400 tabular-nums">
                            · {formatRelativeTime(post.createdAtMs)}
                          </span>
                        </div>
                        <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                          {post.title}
                        </h4>
                        {post.caption && (
                          <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                            {post.caption}
                          </p>
                        )}

                        {itemHistory.length > 1 && (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-2.5 space-y-1">
                            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                              <History className="h-3.5 w-3.5 text-slate-500" />
                              <span>Prior reviews & edits ({itemHistory.length})</span>
                            </p>
                            {itemHistory.slice(0, 3).map((entry) => {
                              const entryCat = getFriendlyReviewReasonMeta(entry.reasonCategory);
                              return (
                                <p
                                  key={entry.entryId}
                                  className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug"
                                >
                                  <span className="font-semibold capitalize">
                                    {entry.action.replace('_', ' ')} (v{entry.version})
                                  </span>
                                  {entryCat ? ` [${entryCat.label}]` : ''}
                                  {entry.note ? `: ${entry.note}` : ''}
                                </p>
                              );
                            })}
                          </div>
                        )}

                        <div className="space-y-2 pt-1">
                          <div>
                            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                              Reason category (optional — helps {post.authorName} understand if changes are asked or kept private)
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {REVIEW_REASON_CATEGORIES.map((cat) => {
                                const active = selectedCategory === cat.id;
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setCategory(post.postId, cat.id)}
                                    className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    {cat.label}
                                  </button>
                                );
                              })}
                            </div>
                            {selectedCatMeta && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {selectedCatMeta.adultDescription}
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                              Personalized explanation for {post.authorName} (optional — private to your child)
                            </label>
                            <textarea
                              rows={2}
                              maxLength={400}
                              value={noteVal}
                              onChange={(e) => setNote(post.postId, e.target.value)}
                              placeholder="Write supportive, age-appropriate feedback (e.g., what to change or why it stays private)…"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-white"
                            />
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {suggestions.map((sug) => (
                                <button
                                  key={sug}
                                  type="button"
                                  onClick={() => setNote(post.postId, sug)}
                                  className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-left cursor-pointer"
                                >
                                  {sug}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await moderatePost(post.postId, 'approve', {
                                note: noteVal,
                                reasonCategory: '',
                              });
                              clearNote(post.postId);
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-700 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve & Publish</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await moderatePost(post.postId, 'request_changes', {
                                note: noteVal,
                                reasonCategory: selectedCategory,
                              });
                              clearNote(post.postId);
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl bg-cobalt text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Request Changes</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await moderatePost(post.postId, 'reject', {
                                note: noteVal,
                                reasonCategory: selectedCategory,
                              });
                              clearNote(post.postId);
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Decline Permanently</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* 2. Stage 1: Child's 24h Stories */}
              {pendingCreatorStories.map((story) => {
                const noteVal = getNote(story.storyId);
                const selectedCategory = getCategory(story.storyId);
                const selectedCatMeta = getFriendlyReviewReasonMeta(selectedCategory);
                const storyHistory = approvalHistory.filter(
                  (h) => h.contentType === 'story' && h.contentId === story.storyId,
                );
                const suggestions = selectedCatMeta
                  ? selectedCatMeta.adultSuggestedNotes
                  : [
                      'Great start! Adjust one detail and send it back for review.',
                      'Let’s keep personal details private before sharing with friends.',
                      'Nice try! We’ll keep this story private for now.',
                    ];
                return (
                  <div
                    key={story.storyId}
                    className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-surface-dark p-4 sm:p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="h-14 w-14 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 border border-slate-200 dark:border-slate-700 overflow-hidden"
                          style={{backgroundColor: story.bgColor || story.creatorAvatarColor}}
                        >
                          {story.format === 'drawing' && story.mediaDataUrl ? (
                            <img
                              src={story.mediaDataUrl}
                              alt={story.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="uppercase text-[10px]">{story.format}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              24h Story · Stage 1
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {story.creatorChildNickname}
                            </span>
                            <span className="text-slate-400">· v{story.version || 1}</span>
                            <span className="text-slate-400 tabular-nums">
                              · {formatRelativeTime(story.createdAtMs)}
                            </span>
                          </div>
                          <h4 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                            {story.title}
                          </h4>
                          {story.textContent && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                              {story.textContent}
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openStoryById(story.storyId, true)}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview Story</span>
                      </button>
                    </div>

                    {storyHistory.length > 1 && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-2.5 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5 text-slate-500" />
                          <span>Prior reviews & edits ({storyHistory.length})</span>
                        </p>
                        {storyHistory.slice(0, 3).map((entry) => {
                          const entryCat = getFriendlyReviewReasonMeta(entry.reasonCategory);
                          return (
                            <p
                              key={entry.entryId}
                              className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug"
                            >
                              <span className="font-semibold capitalize">
                                {entry.action.replace('_', ' ')} (v{entry.version})
                              </span>
                              {entryCat ? ` [${entryCat.label}]` : ''}
                              {entry.note ? `: ${entry.note}` : ''}
                            </p>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {REVIEW_REASON_CATEGORIES.map((cat) => {
                          const active = selectedCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCategory(story.storyId, cat.id)}
                              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={noteVal}
                        onChange={(e) => setNote(story.storyId, e.target.value)}
                        placeholder={`Optional supportive explanation for ${story.creatorChildNickname}…`}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-white"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => setNote(story.storyId, sug)}
                            className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-left cursor-pointer"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewStoryCreatorApproval(story.storyId, 'approve', {
                            note: noteVal,
                            reasonCategory: '',
                          });
                          clearNote(story.storyId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-700 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve & Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewStoryCreatorApproval(story.storyId, 'request_changes', {
                            note: noteVal,
                            reasonCategory: selectedCategory,
                          });
                          clearNote(story.storyId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-cobalt text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Request Changes</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewStoryCreatorApproval(story.storyId, 'reject', {
                            note: noteVal,
                            reasonCategory: selectedCategory,
                          });
                          clearNote(story.storyId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Decline Permanently</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* 3. Incoming Friend-Shared Videos */}
              {pendingIncomingVideoShares.map((share) => {
                const noteVal = getNote(share.shareId);
                const selectedCategory = getCategory(share.shareId);
                return (
                  <div
                    key={share.shareId}
                    className="rounded-2xl border border-blue-200 dark:border-blue-800/70 bg-white dark:bg-surface-dark p-4 sm:p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {share.thumbnailUrl ? (
                          <img
                            src={share.thumbnailUrl}
                            alt={share.title}
                            referrerPolicy="no-referrer"
                            className="h-14 w-24 rounded-xl object-cover bg-slate-900 shrink-0"
                          />
                        ) : (
                          <div className="h-14 w-24 rounded-xl bg-slate-800 text-white text-[10px] font-medium flex items-center justify-center shrink-0">
                            {MEDIA_PLATFORM_LABELS[share.platform]}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-cobalt dark:text-sky-300 font-semibold">
                            Incoming Video Share · {MEDIA_PLATFORM_LABELS[share.platform]}
                          </p>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {share.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            From {share.senderChildNickname} to {share.recipientChildName} ·{' '}
                            {formatRelativeTime(share.createdAtMs)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => previewSharedVideoShare(share)}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {REVIEW_REASON_CATEGORIES.map((cat) => {
                        const active = selectedCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategory(share.shareId, cat.id)}
                            className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      maxLength={400}
                      value={noteVal}
                      onChange={(e) => setNote(share.shareId, e.target.value)}
                      placeholder="Optional note for your household approval history…"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewSharedVideoShare(share.shareId, 'approve', {
                            note: noteVal,
                            reasonCategory: '',
                          });
                          clearNote(share.shareId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve for Household</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewSharedVideoShare(share.shareId, 'decline', {
                            note: noteVal,
                            reasonCategory: selectedCategory,
                          });
                          clearNote(share.shareId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Decline Permanently</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* 4. Stage 2: Incoming Friend Stories */}
              {pendingIncomingStoryDeliveries.map((deliv) => {
                const noteVal = getNote(deliv.deliveryId);
                const selectedCategory = getCategory(deliv.deliveryId);
                return (
                  <div
                    key={deliv.deliveryId}
                    className="rounded-2xl border border-blue-200 dark:border-blue-800/70 bg-white dark:bg-surface-dark p-4 sm:p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-cobalt dark:text-sky-300 font-semibold">
                          Incoming Friend Story · Stage 2
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {deliv.storyTitle}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          From {deliv.senderChildNickname} to {deliv.recipientChildName} ·{' '}
                          {deliv.storyFormat} · {formatRelativeTime(deliv.createdAtMs)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openStoryById(deliv.storyId, true)}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview Story</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {REVIEW_REASON_CATEGORIES.map((cat) => {
                        const active = selectedCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategory(deliv.deliveryId, cat.id)}
                            className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      maxLength={400}
                      value={noteVal}
                      onChange={(e) => setNote(deliv.deliveryId, e.target.value)}
                      placeholder="Optional note for your household approval history…"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewStoryDelivery(deliv.deliveryId, 'approve', {
                            note: noteVal,
                            reasonCategory: '',
                          });
                          clearNote(deliv.deliveryId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve for Household</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewStoryDelivery(deliv.deliveryId, 'decline', {
                            note: noteVal,
                            reasonCategory: selectedCategory,
                          });
                          clearNote(deliv.deliveryId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Decline Permanently</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* 5. Library Videos (External URL & Direct Uploads) Awaiting Parent Approval */}
              {pendingLibraryMedia.map((item) => {
                const noteVal = getNote(item.mediaId);
                const isDirect = item.sourceType === 'direct_upload';
                const canPlay = isDirect || item.embeddable;
                const thumb = mediaBlobUrls[item.mediaId]?.posterUrl || item.thumbnailUrl;
                return (
                  <div
                    key={item.mediaId}
                    className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-surface-dark p-4 sm:p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-14 w-24 rounded-xl object-cover bg-slate-900 shrink-0"
                          />
                        ) : (
                          <div className="h-14 w-24 rounded-xl bg-slate-800 text-white text-[10px] font-medium flex items-center justify-center shrink-0 text-center px-2">
                            {MEDIA_PLATFORM_LABELS[item.platform]}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                            {isDirect
                              ? `Direct Video Upload · ${item.mimeType === 'video/webm' ? 'WebM' : 'MP4'}`
                              : `External Video URL · ${MEDIA_PLATFORM_LABELS[item.platform]}`}
                          </p>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.authorName} · {item.category} · {formatRelativeTime(item.createdAtMs)}
                          </p>
                          {item.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                              {item.description}
                            </p>
                          )}
                          {item.sourceUrl && (
                            <p className="text-[11px] text-slate-400 break-all mt-0.5">
                              Source URL: {item.sourceUrl}
                            </p>
                          )}
                          {!canPlay && item.embedNote && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium mt-1">
                              {item.embedNote}
                            </p>
                          )}
                        </div>
                      </div>
                      {canPlay && (
                        <button
                          type="button"
                          onClick={() => setAdultPreviewMedia(item)}
                          className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Preview</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={400}
                      value={noteVal}
                      onChange={(e) => setNote(item.mediaId, e.target.value)}
                      placeholder="Optional parent review note for approval history…"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      {canPlay && (
                        <button
                          type="button"
                          onClick={async () => {
                            await reviewCuratedMedia(item.mediaId, 'approve', noteVal);
                            clearNote(item.mediaId);
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-teal-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve & Publish to Feeds</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewCuratedMedia(item.mediaId, 'reject', noteVal);
                          clearNote(item.mediaId);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCuratedMedia(item.mediaId)}
                        className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-coral hover:bg-coral/10 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Immutable Approval History */}
          <div className="space-y-3 pt-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              <span>Approval History ({approvalHistory.length})</span>
            </h4>
            {approvalHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-4">
                Every submission, edit, approval, change request, rejection, and withdrawal is recorded here permanently.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark max-h-[380px] overflow-y-auto">
                {approvalHistory.slice(0, 60).map((entry) => {
                  const catMeta = getFriendlyReviewReasonMeta(entry.reasonCategory);
                  const actionColor =
                    entry.action === 'approved'
                      ? 'text-teal-700 dark:text-teal-300'
                      : entry.action === 'rejected' || entry.action === 'revoked'
                        ? 'text-rose-700 dark:text-rose-300'
                        : entry.action === 'changes_requested'
                          ? 'text-cobalt dark:text-sky-300'
                          : 'text-amber-700 dark:text-amber-300';
                  return (
                    <div key={entry.entryId} className="p-3.5 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`font-semibold uppercase tracking-wide text-[10px] ${actionColor}`}>
                            {entry.action.replace('_', ' ')}
                          </span>
                          {catMeta && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${catMeta.badgeClass}`}
                            >
                              {catMeta.label}
                            </span>
                          )}
                          <span className="text-slate-400">·</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {entry.contentTitle}
                          </span>
                          <span className="text-slate-400">
                            ({entry.contentFormat} · v{entry.version})
                          </span>
                        </div>
                        <span className="text-slate-400 tabular-nums">
                          {formatRelativeTime(entry.createdAtMs)}
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">
                        Child: <span className="text-slate-700 dark:text-slate-200">{entry.childName}</span>
                        {entry.reviewerName && (
                          <>
                            {' '}· Reviewer: <span className="text-slate-700 dark:text-slate-200">{entry.reviewerName}</span>
                          </>
                        )}
                      </p>
                      {entry.note && (
                        <p className="text-slate-600 dark:text-slate-300 italic">“{entry.note}”</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="h-4 w-4 text-coral" />
                <span>In-App Notification Center</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every child comment, edit, moderation intervention, and friend request appears here.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Mark All Read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setTab('moderation')}
                className="min-h-[36px] px-3 rounded-lg bg-ink text-white dark:bg-slate-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Alert Settings</span>
              </button>
            </div>
          </div>

          {adultNotifications.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark py-12 px-6 text-center">
              <Bell className="h-7 w-7 text-slate-400 mx-auto" />
              <h4 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                All caught up
              </h4>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                When a child posts or edits a comment on a video, or when moderation holds or
                blocks a message, an alert will appear right here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
              {adultNotifications.map((n) => {
                const isBlocked = n.type === 'comment_blocked';
                const isHeld = n.type === 'comment_held';
                const isEdited = n.type === 'comment_edited';
                const isFriend = n.type === 'friend_request';
                const isVideoShare = n.type === 'video_share_request';
                const isStoryCreator = n.type === 'story_creator_approval';
                const isStoryShare = n.type === 'story_share_request';
                const isContentPending = n.type === 'content_pending_approval';
                const isStoryNotif = isStoryCreator || isStoryShare;
                const linkedComment =
                  !isFriend && !isVideoShare && !isStoryNotif && !isContentPending
                    ? mediaComments.find((c) => c.commentId === n.commentId)
                    : undefined;
                const linkedShare = isVideoShare
                  ? sharedVideoShares.find((s) => s.shareId === n.commentId)
                  : undefined;
                const linkedDelivery = isStoryShare
                  ? storyDeliveries.find((d) => d.deliveryId === n.commentId)
                  : undefined;
                const linkedStory = isStoryCreator
                  ? stories.find((s) => s.storyId === n.commentId)
                  : linkedDelivery
                    ? stories.find((s) => s.storyId === linkedDelivery.storyId)
                    : undefined;

                const badgeLabel = isContentPending
                  ? 'Waiting for approval'
                  : isBlocked
                    ? 'Blocked by moderation'
                    : isHeld
                      ? 'Held for review'
                      : isEdited
                        ? 'Comment edited'
                        : isFriend
                          ? 'Friend request'
                          : isVideoShare
                            ? 'Friend-shared video'
                            : isStoryCreator
                              ? 'Story (Stage 1: Your child)'
                              : isStoryShare
                                ? 'Story (Stage 2: From friend)'
                                : 'Comment published';

                const badgeTone = isContentPending
                  ? 'text-amber-700 dark:text-amber-300'
                  : isBlocked
                    ? 'text-coral'
                    : isHeld
                      ? 'text-amber-700 dark:text-amber-400'
                      : isFriend || isVideoShare || isStoryNotif
                        ? 'text-cobalt dark:text-blue-400'
                        : 'text-teal-700 dark:text-teal-400';

                return (
                  <div
                    key={n.notificationId}
                    className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 ${
                      !n.read ? 'bg-slate-50/80 dark:bg-slate-800/35' : ''
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        {!n.read && (
                          <span
                            className="h-2 w-2 rounded-full bg-coral shrink-0"
                            aria-label="Unread"
                          />
                        )}
                        <span className={`font-semibold ${badgeTone}`}>{badgeLabel}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {n.childNickname}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {isVideoShare || isStoryShare
                            ? 'shared'
                            : isStoryCreator
                              ? 'created'
                              : 'on'}
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {n.mediaTitle}
                        </span>
                        <span className="text-slate-400 tabular-nums">
                          · {formatRelativeTime(n.createdAtMs)}
                        </span>
                      </div>

                      {isVideoShare && linkedShare ? (
                        <div className="flex items-center gap-3 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-2.5">
                          {linkedShare.thumbnailUrl ? (
                            <img
                              src={linkedShare.thumbnailUrl}
                              alt={linkedShare.title}
                              referrerPolicy="no-referrer"
                              className="h-12 w-20 rounded-lg object-cover bg-slate-900 shrink-0"
                            />
                          ) : (
                            <div className="h-12 w-20 rounded-lg bg-slate-800 text-white text-[10px] font-medium flex items-center justify-center shrink-0">
                              {MEDIA_PLATFORM_LABELS[linkedShare.platform]}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {linkedShare.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {linkedShare.senderChildNickname} → {linkedShare.recipientChildName} ·{' '}
                              {MEDIA_PLATFORM_LABELS[linkedShare.platform]}
                              {linkedShare.status !== 'pending' && (
                                <span
                                  className={`ml-1.5 font-semibold ${
                                    linkedShare.status === 'approved'
                                      ? 'text-teal-700 dark:text-teal-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  ·{' '}
                                  {linkedShare.status === 'approved'
                                    ? 'Approved for household'
                                    : linkedShare.status === 'revoked'
                                      ? 'Revoked'
                                      : 'Declined (silent)'}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      ) : isStoryNotif ? (
                        <div className="rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {n.mediaTitle}
                          </p>
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            {n.commentText}
                            {isStoryCreator && linkedStory && linkedStory.creatorApprovalStatus !== 'pending' && (
                              <span className="ml-1.5 font-semibold text-slate-600 dark:text-slate-300">
                                · {linkedStory.creatorApprovalStatus === 'approved' ? 'Approved' : linkedStory.creatorApprovalStatus === 'revoked' ? 'Revoked' : 'Declined (silent)'}
                              </span>
                            )}
                            {isStoryShare && linkedDelivery && linkedDelivery.status !== 'pending' && (
                              <span className="ml-1.5 font-semibold text-slate-600 dark:text-slate-300">
                                · {linkedDelivery.status === 'approved' ? 'Approved for household' : linkedDelivery.status === 'revoked' ? 'Revoked' : 'Declined (silent)'}
                              </span>
                            )}
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm text-slate-800 dark:text-slate-100 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 whitespace-pre-wrap break-words">
                          {n.commentText}
                        </p>
                      )}

                      {n.moderationReason && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          <span>{n.moderationReason}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isContentPending && (
                        <button
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.notificationId, true);
                            setTab('approvals');
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-amber-700 cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Review</span>
                        </button>
                      )}
                      {!isFriend && !isVideoShare && !isStoryNotif && !isContentPending && linkedComment && linkedComment.status === 'held' && (
                        <button
                          type="button"
                          onClick={() => moderateMediaComment(linkedComment.commentId, 'approve')}
                          className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      {!isFriend && !isVideoShare && !isStoryNotif && linkedComment && linkedComment.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => moderateMediaComment(linkedComment.commentId, 'hide')}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Hide
                        </button>
                      )}
                      {!isFriend && !isVideoShare && !isStoryNotif && linkedComment && (
                        <button
                          type="button"
                          onClick={() => moderateMediaComment(linkedComment.commentId, 'delete')}
                          aria-label="Delete comment"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-coral hover:bg-coral/10 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                      {isVideoShare && linkedShare && (
                        <>
                          <button
                            type="button"
                            onClick={() => previewSharedVideoShare(linkedShare)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                          {linkedShare.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  reviewSharedVideoShare(linkedShare.shareId, 'approve')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 hover:bg-teal-700 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  reviewSharedVideoShare(linkedShare.shareId, 'decline')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {linkedShare.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                reviewSharedVideoShare(linkedShare.shareId, 'revoke')
                              }
                              className="min-h-[34px] px-2.5 rounded-lg border border-coral/40 text-xs font-medium text-coral hover:bg-coral/10 cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </>
                      )}
                      {isStoryCreator && linkedStory && (
                        <>
                          <button
                            type="button"
                            onClick={() => openStoryById(linkedStory.storyId, true)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                          {normalizeApprovalStatus(linkedStory.creatorApprovalStatus) === 'pending_approval' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  reviewStoryCreatorApproval(linkedStory.storyId, 'approve')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  reviewStoryCreatorApproval(linkedStory.storyId, 'reject')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {linkedStory.creatorApprovalStatus === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                reviewStoryCreatorApproval(linkedStory.storyId, 'revoke')
                              }
                              className="min-h-[34px] px-2.5 rounded-lg border border-coral/40 text-xs font-medium text-coral hover:bg-coral/10 cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </>
                      )}
                      {isStoryShare && linkedDelivery && (
                        <>
                          {linkedStory && (
                            <button
                              type="button"
                              onClick={() => openStoryById(linkedStory.storyId, true)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Preview</span>
                            </button>
                          )}
                          {normalizeApprovalStatus(linkedDelivery.status) === 'pending_approval' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  reviewStoryDelivery(linkedDelivery.deliveryId, 'approve')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  reviewStoryDelivery(linkedDelivery.deliveryId, 'decline')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {linkedDelivery.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                reviewStoryDelivery(linkedDelivery.deliveryId, 'revoke')
                              }
                              className="min-h-[34px] px-2.5 rounded-lg border border-coral/40 text-xs font-medium text-coral hover:bg-coral/10 cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </>
                      )}
                      {isFriend && (
                        <button
                          type="button"
                          onClick={() => setTab('friends')}
                          className="min-h-[34px] px-2.5 rounded-lg bg-cobalt text-white text-xs font-medium cursor-pointer"
                        >
                          Review Request
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.notificationId, !n.read)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {n.read ? 'Mark Unread' : 'Mark Read'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'comments' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Comment History Dashboard</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Review every comment across your household, including held and blocked attempts.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="search"
              value={commentSearch}
              onChange={(e) => setCommentSearch(e.target.value)}
              placeholder="Search video title, child, or text…"
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
            />
            <select
              value={commentFilterChild}
              onChange={(e) => setCommentFilterChild(e.target.value)}
              aria-label="Filter by child"
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
            >
              <option value="all">All Child Profiles</option>
              {childrenProfiles.map((c) => (
                <option key={c.childId} value={c.childId}>
                  {c.displayName}
                </option>
              ))}
            </select>
            <select
              value={commentFilterStatus}
              onChange={(e) =>
                setCommentFilterStatus(e.target.value as 'all' | CommentModerationStatus)
              }
              aria-label="Filter by status"
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="held">Held for Review</option>
              <option value="blocked">Blocked</option>
            </select>
          </div>

          {filteredMediaComments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark py-12 px-6 text-center">
              <MessageCircle className="h-7 w-7 text-slate-400 mx-auto" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                No matching comments yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Comments left inside the embedded video player will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
              {filteredMediaComments.map((mc) => (
                <div
                  key={mc.commentId}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span
                        className={`font-semibold uppercase tracking-wide text-[10px] ${
                          mc.status === 'blocked'
                            ? 'text-coral'
                            : mc.status === 'held'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        {mc.status}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {mc.authorNickname}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">on</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {mc.mediaTitle}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        · {formatRelativeTime(mc.createdAtMs)}
                        {mc.edited ? ' (edited)' : ''}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                      {mc.text}
                    </p>
                    {mc.moderationReason && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {mc.moderationReason}
                        {mc.moderationFlags.length > 0 ? ` [${mc.moderationFlags.join(', ')}]` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {mc.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => moderateMediaComment(mc.commentId, 'approve')}
                        className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                    )}
                    {mc.status === 'published' && (
                      <button
                        type="button"
                        onClick={() => moderateMediaComment(mc.commentId, 'hide')}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Hide
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => moderateMediaComment(mc.commentId, 'delete')}
                      aria-label="Delete comment"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-coral hover:bg-coral/10 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'moderation' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Moderation Safety Rules & Dictionary */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 sm:p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Comment Moderation Rules
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Normal comments publish right away and notify you. Unsafe text or personal info is
                intercepted automatically.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  key: 'blockPersonalInfo' as const,
                  label: 'Block personal info (emails, phones, addresses, schools, links)',
                  val: moderationPolicy.blockPersonalInfo,
                },
                {
                  key: 'blockThreats' as const,
                  label: 'Detect threats and violent language',
                  val: moderationPolicy.blockThreats,
                },
                {
                  key: 'blockInsults' as const,
                  label: 'Detect insults and harassment',
                  val: moderationPolicy.blockInsults,
                },
                {
                  key: 'useCustomDictionary' as const,
                  label: 'Enforce custom restricted word & phrase dictionary',
                  val: moderationPolicy.useCustomDictionary,
                },
              ].map((t) => (
                <label key={t.key} className="flex items-start justify-between gap-4 cursor-pointer">
                  <span className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                    {t.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={t.val}
                    onChange={(e) => updateModerationPolicy({[t.key]: e.target.checked})}
                    className="mt-1 h-4 w-4 accent-coral shrink-0"
                  />
                </label>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                When a restricted phrase or insult is detected:
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['hold', 'block'] as const).map((actionMode) => (
                  <button
                    key={actionMode}
                    type="button"
                    onClick={() => updateModerationPolicy({autoAction: actionMode})}
                    className={`min-h-[38px] rounded-xl text-xs font-medium border cursor-pointer ${
                      moderationPolicy.autoAction === actionMode
                        ? 'bg-ink text-white border-ink dark:bg-coral dark:border-coral'
                        : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {actionMode === 'hold' ? 'Hold for Adult Review' : 'Block Immediately'}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Max comment length
                </span>
                <span className="font-mono font-semibold text-coral tabular-nums">
                  {moderationPolicy.maxCommentLength} chars
                </span>
              </div>
              <input
                type="range"
                min={60}
                max={400}
                step={20}
                value={moderationPolicy.maxCommentLength}
                onChange={(e) =>
                  updateModerationPolicy({maxCommentLength: Number(e.target.value)})
                }
                className="w-full accent-coral cursor-pointer"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Restricted Words & Phrases ({moderationPolicy.customRestrictedWords.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateModerationPolicy({
                      customRestrictedWords: [...DEFAULT_RESTRICTED_WORDS],
                    })
                  }
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset defaults</span>
                </button>
              </div>

              <form onSubmit={handleAddDictionaryWord} className="flex gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={newWordInput}
                  onChange={(e) => setNewWordInput(e.target.value)}
                  placeholder="Add word or phrase to filter…"
                  className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={newWordInput.trim().length < 2}
                  className="min-h-[40px] px-3.5 rounded-xl bg-coral text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
                >
                  Add
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pt-1">
                {moderationPolicy.customRestrictedWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${word}`}
                      onClick={() => handleRemoveDictionaryWord(word)}
                      className="text-slate-400 hover:text-coral cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Notification Preferences */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 sm:p-6 space-y-5 h-fit">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Adult Notification Preferences
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                In-app Notification Center is always available. Optionally enable browser push
                alerts where supported.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  key: 'notifyOnNormalComments' as const,
                  label: 'Notify on every normal published comment',
                  val: notificationPrefs.notifyOnNormalComments,
                },
                {
                  key: 'notifyOnEdits' as const,
                  label: 'Notify when a child edits a comment',
                  val: notificationPrefs.notifyOnEdits,
                },
                {
                  key: 'notifyOnModerationAlerts' as const,
                  label: 'Notify whenever moderation holds or blocks a comment',
                  val: notificationPrefs.notifyOnModerationAlerts,
                },
              ].map((t) => (
                <label key={t.key} className="flex items-start justify-between gap-4 cursor-pointer">
                  <span className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                    {t.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={t.val}
                    onChange={(e) => updateNotificationPrefs({[t.key]: e.target.checked})}
                    className="mt-1 h-4 w-4 accent-coral shrink-0"
                  />
                </label>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Browser Push Notifications
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Permission: <strong className="uppercase text-[11px]">{browserPerm}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleBrowserPush(!notificationPrefs.browserPushEnabled)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer ${
                    notificationPrefs.browserPushEnabled && browserPerm === 'granted'
                      ? 'bg-teal-600 text-white'
                      : 'bg-ink text-white dark:bg-coral'
                  }`}
                >
                  {notificationPrefs.browserPushEnabled && browserPerm === 'granted'
                    ? 'Enabled (Turn Off)'
                    : 'Enable Browser Alerts'}
                </button>
              </div>

              {browserPerm === 'granted' && (
                <button
                  type="button"
                  onClick={handleSendTestAlert}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Send Test Browser Alert
                </button>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                On iPhone/iPad Safari, install Kids Playground to the Home Screen first for the
                best system notification support.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'media' && (
        <div className="space-y-6">
          {/* Friend-Shared Videos Awaiting Household Approval */}
          {pendingIncomingVideoShares.length > 0 && (
            <section className="rounded-2xl border border-cobalt/30 dark:border-blue-700/60 bg-blue-50/60 dark:bg-blue-950/20 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-cobalt/15 dark:border-blue-800/50 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-cobalt dark:text-blue-400" />
                    <span>
                      Friend-Shared Videos Awaiting Review ({pendingIncomingVideoShares.length})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Preview privately before approving for your household. Declined shares never
                    notify children.
                  </p>
                </div>
              </div>
              <div className="divide-y divide-cobalt/10 dark:divide-blue-800/40">
                {pendingIncomingVideoShares.map((share) => (
                  <div
                    key={share.shareId}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {share.thumbnailUrl ? (
                        <img
                          src={share.thumbnailUrl}
                          alt={share.title}
                          referrerPolicy="no-referrer"
                          className="h-14 w-24 rounded-xl object-cover bg-slate-900 shrink-0"
                        />
                      ) : (
                        <div className="h-14 w-24 rounded-xl bg-slate-800 text-white text-xs font-medium flex items-center justify-center shrink-0">
                          {MEDIA_PLATFORM_LABELS[share.platform]}
                        </div>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-medium text-cobalt dark:text-blue-300">
                          {share.senderChildNickname} shared with {share.recipientChildName} ·{' '}
                          {MEDIA_PLATFORM_LABELS[share.platform]} ·{' '}
                          {formatRelativeTime(share.createdAtMs)}
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                          {share.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {share.authorName} · {share.category}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => previewSharedVideoShare(share)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewSharedVideoShare(share.shareId, 'approve')}
                        className="min-h-[36px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-teal-700 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewSharedVideoShare(share.shareId, 'decline')}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Stage 1: Your Child's Stories Awaiting Approval */}
          {pendingCreatorStories.length > 0 && (
            <section className="rounded-2xl border border-amber-300/60 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-amber-200/70 dark:border-amber-800/50">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                  <span>
                    Stage 1 · Your Child’s Stories Awaiting Approval ({pendingCreatorStories.length})
                  </span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Approve before this story is sent to selected friends’ households for independent review.
                </p>
              </div>
              <div className="divide-y divide-amber-200/50 dark:divide-amber-800/40">
                {pendingCreatorStories.map((story) => (
                  <div
                    key={story.storyId}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        {story.creatorChildNickname} · <span className="capitalize">{story.format}</span> story · v{story.version} · {formatRemainingTime(story.expiresAtMs, false)}
                      </p>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {story.title}
                      </h4>
                      {story.textContent && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {story.textContent}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openStoryById(story.storyId, true)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewStoryCreatorApproval(story.storyId, 'approve')}
                        className="min-h-[36px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-teal-700 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewStoryCreatorApproval(story.storyId, 'decline')}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Stage 2: Incoming Friend Stories Awaiting Household Approval */}
          {pendingIncomingStoryDeliveries.length > 0 && (
            <section className="rounded-2xl border border-teal-300/60 dark:border-teal-700/60 bg-teal-50/60 dark:bg-teal-950/20 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-teal-200/70 dark:border-teal-800/50">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  <span>
                    Stage 2 · Friend Stories Awaiting Household Review ({pendingIncomingStoryDeliveries.length})
                  </span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Already approved by the creator’s household. Your approval only controls access for your household.
                </p>
              </div>
              <div className="divide-y divide-teal-200/50 dark:divide-teal-800/40">
                {pendingIncomingStoryDeliveries.map((deliv) => {
                  const linkedStory = stories.find((s) => s.storyId === deliv.storyId);
                  return (
                    <div
                      key={deliv.deliveryId}
                      className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                          {deliv.senderChildNickname} → {deliv.recipientChildName} ·{' '}
                          {linkedStory ? `${linkedStory.format} story` : 'story'} ·{' '}
                          {formatRelativeTime(deliv.createdAtMs)}
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {linkedStory?.title || 'Friend Story'}
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {linkedStory && (
                          <button
                            type="button"
                            onClick={() => openStoryById(linkedStory.storyId, true)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => reviewStoryDelivery(deliv.deliveryId, 'approve')}
                          className="min-h-[36px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-teal-700 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewStoryDelivery(deliv.deliveryId, 'decline')}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Previously Reviewed Video Shares & Stories (with Revoke!) */}
          {(sharedVideoShares.some((s) => s.status !== 'pending') ||
            stories.some((s) => s.creatorApprovalStatus !== 'pending') ||
            storyDeliveries.some((d) => d.status !== 'pending')) && (
            <details className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark overflow-hidden">
              <summary className="px-5 py-3.5 text-sm font-semibold text-slate-900 dark:text-white cursor-pointer select-none">
                Previously Reviewed Shares & Stories
              </summary>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {sharedVideoShares
                  .filter((s) => s.status !== 'pending')
                  .slice(0, 15)
                  .map((share) => (
                    <div
                      key={`rev-share-${share.shareId}`}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          Video: {share.title}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {share.senderChildNickname} → {share.recipientChildName} ·{' '}
                          <span className="capitalize font-medium">{share.status}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => previewSharedVideoShare(share)}
                          className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Preview
                        </button>
                        {share.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => reviewSharedVideoShare(share.shareId, 'revoke')}
                            className="min-h-[32px] px-2.5 rounded-lg border border-coral/40 text-coral hover:bg-coral/10 cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                {stories
                  .filter((s) => s.creatorApprovalStatus !== 'pending')
                  .slice(0, 15)
                  .map((story) => (
                    <div
                      key={`rev-story-${story.storyId}`}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          Story (Stage 1): {story.title}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {story.creatorChildNickname} · {story.format} ·{' '}
                          <span className="capitalize font-medium">
                            {story.creatorApprovalStatus}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openStoryById(story.storyId, true)}
                          className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Preview
                        </button>
                        {story.creatorApprovalStatus === 'approved' && (
                          <button
                            type="button"
                            onClick={() => reviewStoryCreatorApproval(story.storyId, 'revoke')}
                            className="min-h-[32px] px-2.5 rounded-lg border border-coral/40 text-coral hover:bg-coral/10 cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                {storyDeliveries
                  .filter((d) => d.status !== 'pending')
                  .slice(0, 15)
                  .map((deliv) => {
                    const linkedStory = stories.find((s) => s.storyId === deliv.storyId);
                    return (
                      <div
                        key={`rev-deliv-${deliv.deliveryId}`}
                        className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            Story (Stage 2): {linkedStory?.title || deliv.storyId}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {deliv.senderChildNickname} → {deliv.recipientChildName} ·{' '}
                            <span className="capitalize font-medium">{deliv.status}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {linkedStory && (
                            <button
                              type="button"
                              onClick={() => openStoryById(linkedStory.storyId, true)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Preview
                            </button>
                          )}
                          {deliv.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => reviewStoryDelivery(deliv.deliveryId, 'revoke')}
                              className="min-h-[32px] px-2.5 rounded-lg border border-coral/40 text-coral hover:bg-coral/10 cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </details>
          )}

          {/* Two Independent Video-Addition Methods (External URL + Direct MP4/WebM Upload) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Film className="h-4 w-4 text-coral" />
                  <span>Add Video to Library</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Add a video by external link or direct MP4/WebM upload. Every new video requires parent approval before appearing in children’s feeds.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAddVideoMethod('url');
                    setUploadError('');
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    addVideoMethod === 'url'
                      ? 'bg-ink text-white dark:bg-coral'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>External URL</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddVideoMethod('upload');
                    setMediaError('');
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    addVideoMethod === 'upload'
                      ? 'bg-ink text-white dark:bg-coral'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Direct Upload (MP4/WebM)</span>
                </button>
              </div>
            </div>

            {addVideoMethod === 'url' ? (
              <form onSubmit={handleAddMediaUrl} className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="text-slate-500 dark:text-slate-400">
                    Embeds play inside PlayTok for {SUPPORTED_MEDIA_PLATFORMS_LABEL}. Unsupported links are never redirected to external platforms.
                  </p>
                  {mediaUrlInput.trim() && (
                    <span
                      className={`font-medium whitespace-nowrap ${
                        detectedPlatform && detectedPlatform !== 'external_link'
                          ? 'text-teal-700 dark:text-teal-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {detectedPlatform
                        ? detectedPlatform === 'external_link'
                          ? 'External site (embed check needed)'
                          : `Detected: ${MEDIA_PLATFORM_LABELS[detectedPlatform]}`
                        : 'Enter an https:// link'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <input
                    type="url"
                    value={mediaUrlInput}
                    onChange={(e) => {
                      setMediaUrlInput(e.target.value);
                      if (mediaError) setMediaError('');
                    }}
                    maxLength={500}
                    required
                    placeholder="https://www.youtube.com/watch?v=... or https://www.tiktok.com/@user/video/..."
                    aria-label="Paste external video URL"
                    className="md:col-span-9 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <select
                    value={mediaCategoryInput}
                    onChange={(e) => setMediaCategoryInput(e.target.value as CuratedMediaCategory)}
                    aria-label="Video category"
                    className="md:col-span-3 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  >
                    {CURATED_MEDIA_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={mediaUrlTitle}
                    onChange={(e) => setMediaUrlTitle(e.target.value)}
                    maxLength={140}
                    placeholder="Custom title (optional — auto-filled if blank)"
                    aria-label="Custom video title"
                    className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <input
                    type="text"
                    value={mediaUrlAuthor}
                    onChange={(e) => setMediaUrlAuthor(e.target.value)}
                    maxLength={80}
                    placeholder="Creator attribution (optional — auto-filled if blank)"
                    aria-label="Creator attribution"
                    className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>

                <textarea
                  value={mediaUrlDescription}
                  onChange={(e) => setMediaUrlDescription(e.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="Optional description or parent note about what this video teaches..."
                  aria-label="Video description"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Added links enter your approval queue first so children never see unapproved or external redirects.
                  </p>
                  <button
                    type="submit"
                    disabled={mediaResolving || !mediaUrlInput.trim()}
                    className="min-h-[42px] px-5 rounded-xl bg-coral text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-coral-hover transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {mediaResolving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Checking Link…</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        <span>Add URL to Queue</span>
                      </>
                    )}
                  </button>
                </div>

                {mediaError && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{mediaError}</span>
                  </div>
                )}
              </form>
            ) : (
              <form onSubmit={handleSubmitDirectUpload} className="space-y-3.5">
                <div
                  tabIndex={0}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setUploadDragOver(true);
                  }}
                  onDragLeave={() => setUploadDragOver(false)}
                  onDrop={handleDropUpload}
                  onPaste={handlePasteUpload}
                  className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors outline-none focus:ring-2 focus:ring-coral/50 ${
                    uploadDragOver
                      ? 'border-coral bg-coral/5 dark:bg-coral/10'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60'
                  }`}
                >
                  <input
                    ref={uploadInputRef}
                    type="file"
                    accept="video/mp4,video/webm,.mp4,.webm"
                    className="hidden"
                    onChange={(e) => handleSelectUploadFile(e.target.files?.[0] || null)}
                  />
                  <Upload className="h-6 w-6 text-coral mx-auto" />
                  {uploadFile ? (
                    <div className="mt-2 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {uploadFile.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {(uploadFile.size / (1024 * 1024)).toFixed(2)} MB ·{' '}
                        {uploadFile.type || 'Video file'}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-1">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                        Drag & drop an MP4 or WebM video here, or paste from clipboard (Ctrl+V / Cmd+V)
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Stored on this device via PlayTok’s local media storage (up to 100 MB per video) and plays in PlayTok’s native player.
                      </p>
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="min-h-[36px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {uploadFile ? 'Choose Another File' : 'Select MP4 / WebM File'}
                    </button>
                    <button
                      type="button"
                      onClick={handlePasteClipboardButton}
                      className="min-h-[36px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Clipboard className="h-3.5 w-3.5" />
                      <span>Paste Video</span>
                    </button>
                    {uploadFile && (
                      <button
                        type="button"
                        onClick={() => handleSelectUploadFile(null)}
                        className="min-h-[36px] px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <input
                    type="text"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    maxLength={140}
                    required
                    placeholder="Video title"
                    aria-label="Uploaded video title"
                    className="md:col-span-6 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <input
                    type="text"
                    value={uploadAuthor}
                    onChange={(e) => setUploadAuthor(e.target.value)}
                    maxLength={80}
                    placeholder="Creator attribution (e.g. Science Lab / Family)"
                    aria-label="Uploaded video creator"
                    className="md:col-span-3 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as CuratedMediaCategory)}
                    aria-label="Uploaded video category"
                    className="md:col-span-3 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  >
                    {CURATED_MEDIA_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <textarea
                    value={uploadDescription}
                    onChange={(e) => setUploadDescription(e.target.value)}
                    maxLength={500}
                    rows={2}
                    placeholder="Description (what kids will learn or see)..."
                    aria-label="Uploaded video description"
                    className="rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
                  />
                  <input
                    type="url"
                    value={uploadSourceUrl}
                    onChange={(e) => setUploadSourceUrl(e.target.value)}
                    maxLength={500}
                    placeholder="Optional original source URL (https://...) kept for parent attribution"
                    aria-label="Optional source URL attribution"
                    className="min-h-[42px] self-start rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>

                {uploadBusy && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                      <span>{uploadStage || 'Processing video...'}</span>
                      <span className="tabular-nums">{uploadProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-coral transition-all duration-200"
                        style={{width: `${uploadProgress}%`}}
                      />
                    </div>
                  </div>
                )}

                {uploadError && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{uploadError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Uploaded videos play offline in PlayTok’s native player after parent approval.
                  </p>
                  <button
                    type="submit"
                    disabled={uploadBusy || !uploadFile}
                    className="min-h-[42px] px-5 rounded-xl bg-coral text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-coral-hover transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {uploadBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Uploading…</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        <span>Upload to Queue</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {lastAddedItem && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {mediaBlobUrls[lastAddedItem.mediaId]?.posterUrl || lastAddedItem.thumbnailUrl ? (
                    <img
                      src={
                        mediaBlobUrls[lastAddedItem.mediaId]?.posterUrl ||
                        lastAddedItem.thumbnailUrl
                      }
                      alt={lastAddedItem.title}
                      referrerPolicy="no-referrer"
                      className="h-12 w-20 rounded-lg object-cover bg-slate-900 shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-20 rounded-lg bg-slate-800 text-white text-[10px] font-medium flex items-center justify-center shrink-0">
                      {MEDIA_PLATFORM_LABELS[lastAddedItem.platform]}
                    </div>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`text-xs font-medium ${
                        lastAddedItem.sourceType === 'external_url' && !lastAddedItem.embeddable
                          ? 'text-amber-700 dark:text-amber-400'
                          : isCuratedMediaPlayableForChild(lastAddedItem)
                            ? 'text-teal-700 dark:text-teal-400'
                            : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {lastAddedItem.sourceType === 'external_url' && !lastAddedItem.embeddable
                        ? 'Cannot embed inside PlayTok — see explanation below'
                        : isCuratedMediaPlayableForChild(lastAddedItem)
                          ? 'Approved & live in children’s feeds'
                          : 'Waiting for parent approval before appearing for kids'}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {lastAddedItem.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {lastAddedItem.authorName} · {lastAddedItem.category}
                    </p>
                    {lastAddedItem.sourceType === 'external_url' && !lastAddedItem.embeddable && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-200 leading-snug pt-0.5">
                        {lastAddedItem.embedNote}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(lastAddedItem.sourceType === 'direct_upload' || lastAddedItem.embeddable) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAdultPreviewMedia(lastAddedItem)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                      {(lastAddedItem.approvalStatus || 'pending_approval') === 'pending_approval' && (
                        <button
                          type="button"
                          onClick={() => reviewCuratedMedia(lastAddedItem.mediaId, 'approve')}
                          className="min-h-[36px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-teal-700 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve Now</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Filter Bar */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
              {(['All', ...CURATED_MEDIA_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setMediaFilterCat(cat)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    mediaFilterCat === cat
                      ? 'bg-ink text-white dark:bg-white dark:text-ink'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {curatedMedia.filter((m) => isCuratedMediaPlayableForChild(m)).length} live in playground · {pendingLibraryMedia.length} pending
            </p>
          </div>

          {/* Curated Media List */}
          {filteredCuratedMedia.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark py-12 px-6 text-center">
              <Film className="h-7 w-7 text-slate-400 mx-auto" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                No videos added yet
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Paste a compatible video link or upload an MP4/WebM file above to build your family’s safe video library.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
              {filteredCuratedMedia.map((item) => {
                const isDirect = item.sourceType === 'direct_upload';
                const canPlay = isDirect || item.embeddable;
                const status = item.approvalStatus || 'pending_approval';
                const isLive = isCuratedMediaPlayableForChild(item);
                const thumb = mediaBlobUrls[item.mediaId]?.posterUrl || item.thumbnailUrl;
                const isEditing = editingMediaId === item.mediaId;

                return (
                  <div key={item.mediaId} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-16 w-28 rounded-xl object-cover bg-slate-900 shrink-0"
                          />
                        ) : (
                          <div className="h-16 w-28 rounded-xl bg-slate-800 text-white text-xs font-medium flex items-center justify-center shrink-0 text-center px-2">
                            {MEDIA_PLATFORM_LABELS[item.platform]}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 font-semibold border ${
                                !canPlay
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                                  : isLive
                                    ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300'
                                    : status === 'rejected'
                                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-300'
                                      : status === 'approved'
                                        ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                        : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {!canPlay
                                ? 'Cannot Embed'
                                : isLive
                                  ? 'Approved & Live'
                                  : status === 'approved'
                                    ? 'Approved (Hidden)'
                                    : status === 'rejected'
                                      ? 'Rejected'
                                      : 'Pending Approval'}
                            </span>
                            <span className="font-medium text-slate-500 dark:text-slate-400">
                              {isDirect
                                ? item.mimeType === 'video/webm'
                                  ? 'Uploaded WebM'
                                  : 'Uploaded MP4'
                                : `External URL · ${MEDIA_PLATFORM_LABELS[item.platform]}`}
                            </span>
                            <span className="text-slate-400">· {item.authorName}</span>
                            <span className="text-slate-400">· {formatRelativeTime(item.createdAtMs)}</span>
                            {item.pinned && <span className="text-amber-600 font-semibold">· Pinned</span>}
                          </div>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                            {item.title}
                          </h4>
                          {item.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                              {item.description}
                            </p>
                          )}
                          {item.sourceUrl && (
                            <p className="text-[11px] text-slate-400 break-all">
                              Source URL: {item.sourceUrl}
                            </p>
                          )}
                          {item.embedNote && (
                            <p
                              className={`text-[11px] leading-snug ${
                                canPlay
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                              }`}
                            >
                              {item.embedNote}
                            </p>
                          )}
                          {status === 'rejected' && item.reviewerNote && (
                            <p className="text-[11px] text-rose-700 dark:text-rose-300 italic">
                              Parent note: “{item.reviewerNote}”
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canPlay && (
                          <button
                            type="button"
                            onClick={() => setAdultPreviewMedia(item)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                        )}

                        {canPlay && status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => reviewCuratedMedia(item.mediaId, 'approve')}
                            className="min-h-[36px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 hover:bg-teal-700 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                        )}

                        {status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => reviewCuratedMedia(item.mediaId, 'reject')}
                            className="min-h-[36px] px-2.5 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-1 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingMediaId(null) : startEditingMedia(item)
                          }
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{isEditing ? 'Close' : 'Edit'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateCuratedMedia(item.mediaId, {pinned: !item.pinned})}
                          className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 border cursor-pointer ${
                            item.pinned
                              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                          <span>{item.pinned ? 'Pinned' : 'Pin'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={!canPlay || status !== 'approved'}
                          onClick={() => updateCuratedMedia(item.mediaId, {enabled: !item.enabled})}
                          className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 border cursor-pointer disabled:opacity-45 ${
                            item.enabled && status === 'approved'
                              ? 'border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/30'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {item.enabled && status === 'approved' ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                          <span>{item.enabled && status === 'approved' ? 'Visible' : 'Hidden'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => removeCuratedMedia(item.mediaId)}
                          aria-label={`Remove ${item.title}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-coral hover:bg-coral/10 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3.5 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                          <input
                            type="text"
                            value={editMediaTitle}
                            onChange={(e) => setEditMediaTitle(e.target.value)}
                            maxLength={140}
                            placeholder="Video title"
                            aria-label="Edit video title"
                            className="md:col-span-5 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={editMediaAuthor}
                            onChange={(e) => setEditMediaAuthor(e.target.value)}
                            maxLength={80}
                            placeholder="Creator attribution"
                            aria-label="Edit creator attribution"
                            className="md:col-span-4 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                          />
                          <select
                            value={editMediaCategory}
                            onChange={(e) =>
                              setEditMediaCategory(e.target.value as CuratedMediaCategory)
                            }
                            aria-label="Edit video category"
                            className="md:col-span-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                          >
                            {CURATED_MEDIA_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          value={editMediaDescription}
                          onChange={(e) => setEditMediaDescription(e.target.value)}
                          maxLength={500}
                          rows={2}
                          placeholder="Video description..."
                          aria-label="Edit video description"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white resize-none"
                        />
                        {isDirect && (
                          <input
                            type="url"
                            value={editMediaSourceUrl}
                            onChange={(e) => setEditMediaSourceUrl(e.target.value)}
                            maxLength={500}
                            placeholder="Optional source URL attribution (https://...)"
                            aria-label="Edit source URL attribution"
                            className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                          />
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMediaId(null)}
                            className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditingMedia(item.mediaId)}
                            className="min-h-[34px] px-3.5 rounded-lg bg-ink text-white dark:bg-coral text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Save Changes</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Unread Alerts',
                val: unreadNotificationCount,
                sub: `${heldCommentsCount} held comments`,
              },
              {
                label: 'Curated Media',
                val: curatedMedia.filter((m) => isCuratedMediaPlayableForChild(m)).length,
                sub: 'Live in playground',
              },
              {label: 'Pending Child Posts', val: pendingPosts.length, sub: 'Awaiting review'},
              {label: 'Friend Requests', val: pendingFriends.length, sub: 'Adult + child consent'},
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
                <p className="mt-1.5 text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  {k.val}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Household Expiration & Safety Policy */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 space-y-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Privacy & Expiration Defaults
              </h3>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Temporary share expiration window
                  </span>
                  <span className="font-mono font-semibold text-coral tabular-nums">
                    {settings.defaultExpirationDays} days
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={14}
                  value={settings.defaultExpirationDays}
                  onChange={(e) => updateSettings({defaultExpirationDays: Number(e.target.value)})}
                  className="w-full accent-coral cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Enforced server-side for synchronized copies. Originals in My Space are never
                  auto-deleted.
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-start justify-between gap-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/70 p-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Mandatory parental approval is always ON</span>
                    </p>
                    <p className="text-[11px] text-teal-700/90 dark:text-teal-300/80">
                      Enforced in Firestore Security Rules. Child videos, audio, drawings, text stories, and edited posts can never publish without adult approval.
                    </p>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300 shrink-0 mt-0.5">
                    Locked
                  </span>
                </div>
                {[
                  {
                    key: 'allowExternalLinks' as const,
                    label: 'Allow explicit external tab opening for non-embeddable approved sites',
                    val: settings.allowExternalLinks,
                  },
                  {
                    key: 'allowCameraRecording' as const,
                    label: 'Allow local video camera recording inside Create Studio',
                    val: settings.allowCameraRecording,
                  },
                ].map((toggle) => (
                  <label key={toggle.key} className="flex items-start justify-between gap-4 cursor-pointer">
                    <span className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                      {toggle.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={toggle.val}
                      onChange={(e) => updateSettings({[toggle.key]: e.target.checked})}
                      className="mt-1 h-4 w-4 accent-coral shrink-0"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Screen Time & Quiet Hours Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Clock className="h-4 w-4 text-coral" />
                    <span>Daily Time Limit & Quiet Hours</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Used today: <strong className="text-slate-900 dark:text-white tabular-nums">{dailyUsedMinutes}m</strong>
                    {effectiveDailyLimitMinutes > 0
                      ? ` · ${remainingPlaygroundMinutes ?? 0}m remaining of ${effectiveDailyLimitMinutes}m`
                      : ' · No daily cap active'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => grantExtraPlaygroundMinutes(15)}
                    className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    +15m
                  </button>
                  <button
                    type="button"
                    onClick={resetDailyPlaygroundTime}
                    className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Daily watch & play allowance
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {label: 'Off', val: 0},
                    {label: '15m', val: 15},
                    {label: '30m', val: 30},
                    {label: '45m', val: 45},
                    {label: '60m', val: 60},
                    {label: '90m', val: 90},
                    {label: '2h', val: 120},
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => updateSettings({dailyTimeLimitMinutes: opt.val})}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        dailyLimitMinutes === opt.val
                          ? 'bg-coral text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div>
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <MoonStar className="h-4 w-4 text-indigo-500" />
                      <span>Enable Quiet Hours lock</span>
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {isQuietHoursActive
                        ? 'Quiet hours are currently active on this device.'
                        : 'Automatically pauses playback during bedtime or homework hours.'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.quietHoursEnabled)}
                    onChange={(e) => updateSettings({quietHoursEnabled: e.target.checked})}
                    className="mt-1 h-4 w-4 accent-coral shrink-0"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs">
                    <span className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Start time
                    </span>
                    <input
                      type="time"
                      value={settings.quietHoursStart || '20:00'}
                      onChange={(e) => updateSettings({quietHoursStart: e.target.value})}
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      End time
                    </span>
                    <input
                      type="time"
                      value={settings.quietHoursEnd || '07:00'}
                      onChange={(e) => updateSettings({quietHoursEnd: e.target.value})}
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Streamlined Two-Device Child Pairing Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>Pair a Child Device</span>
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Create a pairing link or QR code to set up a phone or tablet for a child and
                  sync approved videos, moderation rules, and screen-time limits.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                  aria-label="Choose child profile to pair"
                  value={pairChildId}
                  onChange={(e) => setPairChildId(e.target.value)}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-white"
                >
                  {childrenProfiles.map((c) => (
                    <option key={c.childId} value={c.childId}>
                      Child: {c.displayName} (Ages {c.ageGroup})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleGenerateDevicePair}
                  className="min-h-[42px] px-4 rounded-xl bg-coral text-white text-xs font-semibold hover:bg-coral-hover inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <QrCode className="h-4 w-4" />
                  <span>Create Pairing QR & Link</span>
                </button>
              </div>

              {latestDevicePairInvite ? (
                <QrCodeCard invitation={latestDevicePairInvite} />
              ) : (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  1. Pick your child profile and click <strong>Create Pairing QR & Link</strong>.<br />
                  2. Open the link or scan the QR on the child’s device, then sign in once with
                  your parent account inside Settings → Manage.
                </div>
              )}
            </div>

            {/* Cloud & Install Card */}
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <div className="space-y-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Cross-Device Status & Security Notes
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {adultUser
                    ? `Cloud sync is connected to ${adultUser.email}. ${lastSyncedAtMs ? `Last synced ${formatRelativeTime(lastSyncedAtMs)}.` : 'Ready to sync.'}`
                    : 'Running in local-first IndexedDB mode. Connect a verified Google or email account to synchronize children, approvals, approved sites, time limits, and pairing invites across devices.'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Firestore security rules enforce verified adult emails, 14-day maximum share
                  expiration on reads, single-use QR redemption, and dual-adult friend approval.
                </p>
                <PWAInstallButton />
              </div>

              {/* Security Adult Password Card */}
              <form
                onSubmit={handleUpdatePassword}
                className="space-y-3 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-coral" />
                    <span>{hasAdultPassword ? 'Change Adult Password' : 'Set Adult Password'}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPwFields((v) => !v)}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showPwFields ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      <span>{showPwFields ? 'Hide' : 'Show'}</span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {hasAdultPassword ? 'Password active' : 'Recommended'}
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  {hasAdultPassword && (
                    <input
                      type={showPwFields ? 'text' : 'password'}
                      autoComplete="current-password"
                      maxLength={128}
                      value={currentPassword}
                      onChange={(e) => {
                        setCurrentPassword(e.target.value);
                        if (pwErr) setPwErr('');
                      }}
                      placeholder="Current Adult Password"
                      className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type={showPwFields ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={128}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (pwErr) setPwErr('');
                      }}
                      placeholder="New Password (8+ chars)"
                      className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type={showPwFields ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={128}
                      value={confirmNewPassword}
                      onChange={(e) => {
                        setConfirmNewPassword(e.target.value);
                        if (pwErr) setPwErr('');
                      }}
                      placeholder="Confirm Password"
                      className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={pwBusy}
                      className="min-h-[38px] rounded-lg bg-ink text-white dark:bg-coral text-xs font-medium disabled:opacity-50 cursor-pointer"
                    >
                      {pwBusy ? 'Saving…' : hasAdultPassword ? 'Update Password' : 'Save Password'}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Use at least 8 characters with letters and numbers/symbols, or a 12+ character passphrase.
                </p>
                {pwErr && <p className="text-[11px] font-medium text-coral">{pwErr}</p>}
                {pwMsg && (
                  <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                    {pwMsg}
                  </p>
                )}
              </form>
            </div>

            {/* Data Privacy & Permanent Account/Household Deletion */}
            <div className="lg:col-span-2 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-surface-dark p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                    <span>Household Data &amp; Account Deletion</span>
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Permanently erase all child profiles, creations, media uploads, friend requests,
                    history, and synced cloud records for this household.
                  </p>
                </div>
                {!deleteHouseOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteHouseOpen(true);
                      setDeleteHouseErr('');
                    }}
                    className="min-h-[40px] px-4 rounded-xl border border-rose-300 dark:border-rose-700 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                  >
                    Delete All Household Data
                  </button>
                )}
              </div>

              {deleteHouseOpen && (
                <form
                  onSubmit={handleDeleteAllHouseholdData}
                  className="rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/70 p-4 space-y-3"
                >
                  <label className="flex items-start gap-2.5 text-xs text-rose-950 dark:text-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deleteHouseAck}
                      onChange={(e) => {
                        setDeleteHouseAck(e.target.checked);
                        if (deleteHouseErr) setDeleteHouseErr('');
                      }}
                      className="mt-0.5 h-4 w-4 accent-rose-600 shrink-0"
                    />
                    <span>
                      I understand this permanently deletes all household data from this device and cloud storage and cannot be undone.
                    </span>
                  </label>
                  {hasAdultPassword && (
                    <div className="relative max-w-sm">
                      <input
                        type={showDeleteHousePw ? 'text' : 'password'}
                        autoComplete="current-password"
                        maxLength={128}
                        value={deleteHousePw}
                        onChange={(e) => {
                          setDeleteHousePw(e.target.value);
                          if (deleteHouseErr) setDeleteHouseErr('');
                        }}
                        placeholder="Enter Adult Password to confirm"
                        className="w-full min-h-[40px] rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 pl-3 pr-10 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDeleteHousePw((v) => !v)}
                        aria-label={showDeleteHousePw ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[30px] min-w-[30px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                      >
                        {showDeleteHousePw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  )}
                  {deleteHouseErr && <p className="text-xs font-medium text-coral">{deleteHouseErr}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={deleteHouseBusy}
                      className="min-h-[38px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      {deleteHouseBusy ? 'Deleting All Data…' : 'Permanently Delete Everything'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteHouseOpen(false);
                        setDeleteHousePw('');
                        setDeleteHouseAck(false);
                        setDeleteHouseErr('');
                      }}
                      className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'children' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {childrenProfiles.map((child) => (
              <div
                key={child.childId}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-11 w-11 rounded-full text-white font-semibold flex items-center justify-center shrink-0"
                      style={{backgroundColor: child.avatarColor}}
                    >
                      {child.avatarInitial}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                        {child.displayName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Ages {child.ageGroup} · {child.defaultExpirationDays}-day share expiry
                      </p>
                    </div>
                  </div>
                  {childrenProfiles.length > 1 &&
                    (confirmDeleteChildId === child.childId ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteChildProfile(child.childId);
                            setConfirmDeleteChildId(null);
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteChildId(null)}
                          className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChildId(child.childId)}
                        aria-label={`Remove profile for ${child.displayName}`}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    ))}
                </div>
                <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-sm">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-slate-700 dark:text-slate-200">Allow sharing copies</span>
                    <input
                      type="checkbox"
                      checked={child.sharingEnabled}
                      onChange={(e) =>
                        updateChildProfile(child.childId, {sharingEnabled: e.target.checked})
                      }
                      className="h-4 w-4 accent-coral"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-slate-700 dark:text-slate-200">Allow comments & replies</span>
                    <input
                      type="checkbox"
                      checked={child.commentsEnabled}
                      onChange={(e) =>
                        updateChildProfile(child.childId, {commentsEnabled: e.target.checked})
                      }
                      className="h-4 w-4 accent-coral"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-slate-700 dark:text-slate-200">
                      Allow external tab for blocked Explore sites
                    </span>
                    <input
                      type="checkbox"
                      checked={child.externalLinksEnabled}
                      onChange={(e) =>
                        updateChildProfile(child.childId, {externalLinksEnabled: e.target.checked})
                      }
                      className="h-4 w-4 accent-coral"
                    />
                  </label>
                </div>

                {(() => {
                  const childPrefs = getAccessibilityPrefsForChild(child.childId);
                  return (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                          <BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                          Reading &amp; Display
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-teal-700 dark:text-teal-400">
                          <Lock className="h-3 w-3" />
                          Private to household
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <label className="space-y-1">
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            Reading style
                          </span>
                          <select
                            aria-label={`Reading style for ${child.displayName}`}
                            value={childPrefs.readingLevel}
                            onChange={(e) => {
                              const next = applyReadingLevelPreset(
                                childPrefs,
                                e.target.value as ReadingLevel,
                              );
                              updateAccessibilityPrefs(next, child.childId);
                            }}
                            className="w-full min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                          >
                            <option value="early">Early reader</option>
                            <option value="developing">Developing reader</option>
                            <option value="confident">Confident reader</option>
                            <option value="custom">Custom</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            Font style
                          </span>
                          <select
                            aria-label={`Font style for ${child.displayName}`}
                            value={childPrefs.dyslexiaFont}
                            onChange={(e) =>
                              updateAccessibilityPrefs(
                                {dyslexiaFont: e.target.value as DyslexiaFont},
                                child.childId,
                              )
                            }
                            className="w-full min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                          >
                            <option value="standard">Standard</option>
                            <option value="lexend">Lexend</option>
                            <option value="atkinson">Hyperlegible</option>
                          </select>
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-700 dark:text-slate-200">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={childPrefs.ttsEnabled}
                            onChange={(e) =>
                              updateAccessibilityPrefs({ttsEnabled: e.target.checked}, child.childId)
                            }
                            className="h-3.5 w-3.5 accent-coral"
                          />
                          Read aloud
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={childPrefs.highContrast}
                            onChange={(e) =>
                              updateAccessibilityPrefs(
                                {highContrast: e.target.checked},
                                child.childId,
                              )
                            }
                            className="h-3.5 w-3.5 accent-coral"
                          />
                          High contrast
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={childPrefs.voiceDictationEnabled}
                            onChange={(e) =>
                              updateAccessibilityPrefs(
                                {voiceDictationEnabled: e.target.checked},
                                child.childId,
                              )
                            }
                            className="h-3.5 w-3.5 accent-coral"
                          />
                          Voice typing
                        </label>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Never displayed publicly to friends or used to rank children.
                      </p>
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddChild}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                First Name or Nickname (no last names)
              </label>
              <input
                type="text"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                maxLength={40}
                placeholder="e.g. Sam or Sunny"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Age Group
              </label>
              <select
                value={childAge}
                onChange={(e) => setChildAge(e.target.value as AgeGroup)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option value="6-8">Ages 6–8</option>
                <option value="9-11">Ages 9–11</option>
                <option value="12+">Ages 12+</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-center gap-1.5 pb-2">
              {AVATAR_COLORS.slice(0, 4).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChildColor(c)}
                  className={`h-6 w-6 rounded-full cursor-pointer ${childColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''}`}
                  style={{backgroundColor: c}}
                />
              ))}
            </div>
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-xl bg-coral text-white text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-coral-hover cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Child</span>
            </button>
            <p className="sm:col-span-12 text-[11px] text-slate-500 dark:text-slate-400">
              Child profiles never require Google accounts, emails, or real full names. Only the
              first word appears as a nickname in comments.
            </p>
          </form>
        </div>
      )}

      {tab === 'content' && (
        <div className="space-y-4">
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
            {sharedPosts.map((post) => {
              const postComments = comments.filter((c) => c.postId === post.postId);
              const noteVal = getNote(post.postId);
              return (
                <div key={post.postId} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{post.authorName}</span>
                        <span>· v{post.version || 1}</span>
                        <span>· {formatRemainingTime(post.expiresAtMs, post.isKeepsake)}</span>
                        <span>· {post.likesCount} likes</span>
                        <span>· {postComments.length} comments</span>
                      </div>
                      <ApprovalStatusBadge status={post.approvalStatus} note={post.reviewerNote} compact />
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {post.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{post.caption}</p>
                      <input
                        type="text"
                        maxLength={400}
                        value={noteVal}
                        onChange={(e) => setNote(post.postId, e.target.value)}
                        placeholder="Optional friendly note for child…"
                        className="w-full max-w-md min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {post.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await moderatePost(post.postId, 'approve', noteVal);
                            clearNote(post.postId);
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await moderatePost(post.postId, 'request_changes', noteVal);
                          clearNote(post.postId);
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-cobalt text-white text-xs font-medium cursor-pointer"
                      >
                        Request Changes
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await moderatePost(post.postId, 'reject', noteVal);
                          clearNote(post.postId);
                        }}
                        className="min-h-[36px] px-3 rounded-lg border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => moderatePost(post.postId, 'extend')}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>+3d</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => moderatePost(post.postId, 'keepsake')}
                        className="min-h-[36px] px-3 rounded-lg border border-amber-300 dark:border-amber-700 text-xs font-medium text-amber-800 dark:text-amber-300 cursor-pointer"
                      >
                        Keepsake
                      </button>
                      <button
                        type="button"
                        onClick={() => moderatePost(post.postId, 'delete')}
                        aria-label="Delete shared copy"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-coral hover:bg-coral/10 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {postComments.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      {postComments.map((c) => (
                        <p key={c.commentId} className="text-xs text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-900 dark:text-white">{c.authorName}:</strong> {c.text}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'friends' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Dual-Consent Friend Approvals & Revocations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every friendship requires BOTH adult authorization and the receiving child’s independent acceptance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpenQrScannerModal(true)}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              <span>Scan Invite QR</span>
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
            {friendRequests.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400 text-center">
                No friend invitations or connections yet.
              </p>
            ) : (
              friendRequests.map((fr) => {
                const childConsent = getNormalizedChildConsent(fr);
                const statusInfo = getFriendshipDisplayStatus(fr);
                const isChildRefused = Boolean(fr.childDeclined || childConsent === 'declined');
                const canAdultApprove =
                  fr.status === 'pending' &&
                  !isChildRefused &&
                  !fr.blocked &&
                  !fr.requesterChildWithdrawn;
                const isRequesterHousehold =
                  fr.requesterAdultUid === (adultUser?.uid || 'local_adult') &&
                  fr.recipientAdultUid !== (adultUser?.uid || 'local_adult');
                const otherAdultUid = isRequesterHousehold
                  ? fr.recipientAdultUid
                  : fr.requesterAdultUid;
                const otherLabel = isRequesterHousehold
                  ? fr.recipientChildName
                  : fr.requesterChildName;
                const badgeTone =
                  fr.status === 'approved'
                    ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                    : fr.status === 'pending'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300';

                return (
                  <div
                    key={fr.requestId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {fr.requesterChildName} ↔ {fr.recipientChildName}
                        </h4>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeTone}`}
                        >
                          {statusInfo.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Approval 1 (Adults): A {fr.requesterAdultApproved ? 'Yes' : 'Pending'} · B{' '}
                        {fr.recipientAdultApproved ? 'Yes' : 'Pending'} · Approval 2 (Child):{' '}
                        <strong className="capitalize text-slate-700 dark:text-slate-200">
                          {isChildRefused ? 'declined' : childConsent}
                        </strong>
                      </p>
                      {isChildRefused && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                          A child’s refusal cannot be overridden.
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canAdultApprove && (
                        <button
                          type="button"
                          onClick={() => respondFriendRequest(fr.requestId, 'approve')}
                          className="min-h-[36px] px-3 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      {(fr.status === 'pending' || fr.status === 'approved') && (
                        <button
                          type="button"
                          onClick={() =>
                            respondFriendRequest(
                              fr.requestId,
                              fr.status === 'approved' ? 'revoke' : 'decline',
                            )
                          }
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-coral flex items-center gap-1 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{fr.status === 'approved' ? 'Revoke' : 'Decline'}</span>
                        </button>
                      )}
                      {fr.status !== 'blocked' && !fr.blocked && (
                        <button
                          type="button"
                          onClick={() =>
                            blockFriendAccount({
                              targetAdultUid: otherAdultUid,
                              targetLabel: otherLabel,
                              requestId: fr.requestId,
                            })
                          }
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>Block</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Blocked Accounts Management */}
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Ban className="h-4 w-4 text-slate-500" />
              <span>Blocked Accounts ({blockedAccounts.length})</span>
            </h4>
            {blockedAccounts.length === 0 ? (
              <p className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-4 text-xs text-slate-500 dark:text-slate-400">
                No blocked accounts. Blocked accounts cannot send repeat friend invitations to this household.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
                {blockedAccounts.map((blk) => (
                  <div
                    key={blk.blockId}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {blk.blockedLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Blocked {formatRelativeTime(blk.createdAtMs)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => unblockFriendAccount(blk.blockId)}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleCreateInvite}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <select
              value={invType}
              onChange={(e) => setInvType(e.target.value as InviteType)}
              className="sm:col-span-4 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="adult_to_child">Adult-to-Child Family Link</option>
              <option value="adult_to_adult">Adult-to-Adult Invitation</option>
              <option value="child_to_child">Child-to-Child Friend QR</option>
            </select>
            <input
              type="text"
              value={invLabel}
              onChange={(e) => setInvLabel(e.target.value)}
              maxLength={60}
              placeholder="Label (e.g. Grandma Tablet or Maya)"
              className="sm:col-span-5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="sm:col-span-3 min-h-[42px] rounded-xl bg-ink text-white dark:bg-coral text-xs font-medium cursor-pointer"
            >
              Create Single-Use QR
            </button>
          </form>

          {invitations.slice(0, 3).map((inv) => (
            <QrCodeCard key={inv.inviteId} invitation={inv} />
          ))}
        </div>
      )}

      {tab === 'sites' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddSite}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark p-5 space-y-3"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Add Approved Explore Destination
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={siteTitle}
                onChange={(e) => setSiteTitle(e.target.value)}
                maxLength={80}
                placeholder="Website title"
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="url"
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                maxLength={300}
                placeholder="https://example.org"
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={siteCat}
                onChange={(e) => setSiteCat(e.target.value as SiteCategory)}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                {SITE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={siteDesc}
                onChange={(e) => setSiteDesc(e.target.value)}
                maxLength={240}
                placeholder="Short description for kids"
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteEmbed}
                  onChange={(e) => setSiteEmbed(e.target.checked)}
                  className="h-4 w-4 accent-coral"
                />
                <span>Site allows iframe embedding (leave unchecked if blocked by site headers)</span>
              </label>
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-coral text-white text-xs font-medium hover:bg-coral-hover cursor-pointer"
              >
                Approve Website
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
            {approvedSites.map((site) => (
              <div key={site.siteId} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <Globe className="h-5 w-5 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {site.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {site.domain} · {site.category} · {site.embeddable ? 'Embeddable' : 'External fallback'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeApprovedSite(site.siteId)}
                  aria-label={`Remove ${site.title}`}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-coral hover:bg-coral/10 cursor-pointer shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-surface-dark">
          {auditEvents.map((ev) => (
            <div key={ev.eventId} className="p-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-slate-800 dark:text-slate-100">{ev.summary}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {ev.actorName} · {ev.category}
                </p>
              </div>
              <span className="text-xs text-slate-400 whitespace-nowrap tabular-nums">
                {formatRelativeTime(ev.createdAtMs)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

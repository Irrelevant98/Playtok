import type {
  AccessibilityPreferences,
  ActivityEntry,
  AdultNotification,
  ApprovalHistoryEntry,
  ApprovedSite,
  AuditEvent,
  BlockedAccount,
  ChildNotification,
  ChildProfile,
  CuratedMediaItem,
  FriendRequest,
  FriendStory,
  HouseholdSettings,
  LocalCreation,
  MediaComment,
  PostComment,
  QrInvitation,
  SharedPost,
  SharedVideoShare,
  StoredMediaBlob,
  StoryDelivery,
} from '../types';
import {
  DEFAULT_ACTIVITY,
  DEFAULT_APPROVED_SITES,
  DEFAULT_CHILDREN,
  DEFAULT_LOCAL_COMMENTS,
  DEFAULT_LOCAL_FRIENDS,
  DEFAULT_LOCAL_POSTS,
  DEFAULT_SETTINGS,
} from './seedData';

const DB_NAME = 'kids-playground-db';
const DB_VERSION = 9;

const STORES = {
  settings: 'settings',
  children: 'children',
  creations: 'creations',
  sharedPosts: 'sharedPosts',
  comments: 'comments',
  approvedSites: 'approvedSites',
  friendRequests: 'friendRequests',
  invitations: 'invitations',
  activity: 'activity',
  auditEvents: 'auditEvents',
  curatedMedia: 'curatedMedia',
  mediaBlobs: 'mediaBlobs',
  mediaComments: 'mediaComments',
  adultNotifications: 'adultNotifications',
  sharedVideoShares: 'sharedVideoShares',
  childNotifications: 'childNotifications',
  stories: 'stories',
  storyDeliveries: 'storyDeliveries',
  approvalHistory: 'approvalHistory',
  blockedAccounts: 'blockedAccounts',
  accessibilityPreferences: 'accessibilityPreferences',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryStores = new Map<StoreName, Map<string, unknown>>();

function getMemoryStore(store: StoreName): Map<string, unknown> {
  let map = memoryStores.get(store);
  if (!map) {
    map = new Map<string, unknown>();
    memoryStores.set(store, map);
  }
  return map;
}

const STORE_KEY_PATHS: Record<StoreName, string> = {
  settings: 'key',
  children: 'childId',
  creations: 'id',
  sharedPosts: 'postId',
  comments: 'commentId',
  approvedSites: 'siteId',
  friendRequests: 'requestId',
  invitations: 'inviteId',
  activity: 'id',
  auditEvents: 'eventId',
  curatedMedia: 'mediaId',
  mediaBlobs: 'mediaId',
  mediaComments: 'commentId',
  adultNotifications: 'notificationId',
  sharedVideoShares: 'shareId',
  childNotifications: 'notificationId',
  stories: 'storyId',
  storyDeliveries: 'deliveryId',
  approvalHistory: 'entryId',
  blockedAccounts: 'blockId',
  accessibilityPreferences: 'childId',
};

function ensureObjectStores(db: IDBDatabase) {
  (Object.keys(STORE_KEY_PATHS) as StoreName[]).forEach((store) => {
    if (!db.objectStoreNames.contains(store)) {
      db.createObjectStore(store, {keyPath: STORE_KEY_PATHS[store]});
    }
  });
}

function attachDbLifecycle(db: IDBDatabase) {
  db.onversionchange = () => {
    try {
      db.close();
    } catch {
      // ignore close errors
    }
    dbPromise = null;
  };
  db.onclose = () => {
    dbPromise = null;
  };
}

function openCurrentVersionFallback(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      resolve(db);
    };

    const timer = window.setTimeout(() => finish(null), 1500);
    try {
      const req = indexedDB.open(DB_NAME);
      req.onsuccess = () => {
        window.clearTimeout(timer);
        const db = req.result;
        attachDbLifecycle(db);
        finish(db);
      };
      req.onerror = () => {
        window.clearTimeout(timer);
        finish(null);
      };
      req.onblocked = () => {
        window.clearTimeout(timer);
        finish(null);
      };
    } catch {
      window.clearTimeout(timer);
      finish(null);
    }
  });
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    let blockFallbackTimer: number | null = null;

    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      if (blockFallbackTimer !== null) {
        window.clearTimeout(blockFallbackTimer);
        blockFallbackTimer = null;
      }
      window.clearTimeout(hardTimeout);
      if (!db) {
        dbPromise = null;
      }
      resolve(db);
    };

    // Never allow IndexedDB open/upgrade to hang app startup indefinitely
    const hardTimeout = window.setTimeout(async () => {
      console.warn('IndexedDB open timed out; falling back safely.');
      const fallback = await openCurrentVersionFallback();
      finish(fallback);
    }, 2500);

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        ensureObjectStores(request.result);
      };

      request.onblocked = () => {
        console.warn('IndexedDB upgrade blocked by another open tab; using fallback.');
        if (blockFallbackTimer === null) {
          blockFallbackTimer = window.setTimeout(async () => {
            const fallback = await openCurrentVersionFallback();
            finish(fallback);
          }, 500);
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        attachDbLifecycle(db);
        if (settled) {
          // Upgrade completed after fallback won the race — keep new connection for future calls
          dbPromise = Promise.resolve(db);
          return;
        }
        finish(db);
      };

      request.onerror = async () => {
        console.warn('IndexedDB upgrade failed; attempting existing version:', request.error);
        const fallback = await openCurrentVersionFallback();
        finish(fallback);
      };
    } catch (err) {
      console.warn('IndexedDB open threw; falling back to in-memory storage:', err);
      finish(null);
    }
  });

  return dbPromise;
}

async function getAll<T>(store: StoreName): Promise<T[]> {
  try {
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(store)) {
      return Array.from(getMemoryStore(store).values()) as T[];
    }
    return await new Promise<T[]>((resolve) => {
      try {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve((req.result as T[]) || []);
        req.onerror = () => resolve(Array.from(getMemoryStore(store).values()) as T[]);
      } catch {
        resolve(Array.from(getMemoryStore(store).values()) as T[]);
      }
    });
  } catch {
    return Array.from(getMemoryStore(store).values()) as T[];
  }
}

async function getOne<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  try {
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(store)) {
      return getMemoryStore(store).get(String(key)) as T | undefined;
    }
    return await new Promise<T | undefined>((resolve) => {
      try {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => resolve(getMemoryStore(store).get(String(key)) as T | undefined);
      } catch {
        resolve(getMemoryStore(store).get(String(key)) as T | undefined);
      }
    });
  } catch {
    return getMemoryStore(store).get(String(key)) as T | undefined;
  }
}

async function putOne<T>(store: StoreName, value: T): Promise<void> {
  const keyField = STORE_KEY_PATHS[store];
  const recordKey = String((value as Record<string, unknown>)[keyField] ?? '');
  try {
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(store)) {
      if (recordKey) getMemoryStore(store).set(recordKey, value);
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          if (recordKey) getMemoryStore(store).set(recordKey, value);
          resolve();
        };
        tx.onabort = () => {
          if (recordKey) getMemoryStore(store).set(recordKey, value);
          resolve();
        };
      } catch {
        if (recordKey) getMemoryStore(store).set(recordKey, value);
        resolve();
      }
    });
  } catch {
    if (recordKey) getMemoryStore(store).set(recordKey, value);
  }
}

async function deleteOne(store: StoreName, key: IDBValidKey): Promise<void> {
  getMemoryStore(store).delete(String(key));
  try {
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(store)) {
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // already deleted from memory fallback
  }
}

export async function initializeLocalData(): Promise<{
  settings: HouseholdSettings;
  children: ChildProfile[];
  creations: LocalCreation[];
  sharedPosts: SharedPost[];
  comments: PostComment[];
  approvedSites: ApprovedSite[];
  friendRequests: FriendRequest[];
  invitations: QrInvitation[];
  activity: ActivityEntry[];
  auditEvents: AuditEvent[];
  curatedMedia: CuratedMediaItem[];
  mediaBlobs: StoredMediaBlob[];
  mediaComments: MediaComment[];
  adultNotifications: AdultNotification[];
  sharedVideoShares: SharedVideoShare[];
  childNotifications: ChildNotification[];
  stories: FriendStory[];
  storyDeliveries: StoryDelivery[];
  approvalHistory: ApprovalHistoryEntry[];
  blockedAccounts: BlockedAccount[];
  accessibilityPreferences: AccessibilityPreferences[];
}> {
  let settings = await getOne<HouseholdSettings>(STORES.settings, 'main');
  if (!settings) {
    settings = {...DEFAULT_SETTINGS, updatedAtMs: Date.now()};
    await putOne(STORES.settings, settings);

    for (const c of DEFAULT_CHILDREN) await putOne(STORES.children, c);
    for (const s of DEFAULT_APPROVED_SITES) await putOne(STORES.approvedSites, s);
    for (const p of DEFAULT_LOCAL_POSTS) await putOne(STORES.sharedPosts, p);
    for (const list of Object.values(DEFAULT_LOCAL_COMMENTS)) {
      for (const c of list) await putOne(STORES.comments, c);
    }
    for (const fr of DEFAULT_LOCAL_FRIENDS) await putOne(STORES.friendRequests, fr);
    for (const act of DEFAULT_ACTIVITY) await putOne(STORES.activity, act);
    await putOne<AuditEvent>(STORES.auditEvents, {
      eventId: 'audit_init_1',
      familyId: 'local_family',
      ownerAdultUid: 'local_adult',
      category: 'policy',
      summary: 'Initialized local-first Kids Playground with 3-day default share expiration.',
      actorName: 'System Setup',
      createdAtMs: Date.now() - 86400000,
    });
  }

  const [
    children,
    creations,
    sharedPosts,
    comments,
    approvedSites,
    friendRequests,
    invitations,
    activity,
    auditEvents,
    curatedMedia,
    mediaBlobs,
    mediaComments,
    adultNotifications,
    sharedVideoShares,
    childNotifications,
    stories,
    storyDeliveries,
    approvalHistory,
    blockedAccounts,
    accessibilityPreferences,
  ] = await Promise.all([
    getAll<ChildProfile>(STORES.children),
    getAll<LocalCreation>(STORES.creations),
    getAll<SharedPost>(STORES.sharedPosts),
    getAll<PostComment>(STORES.comments),
    getAll<ApprovedSite>(STORES.approvedSites),
    getAll<FriendRequest>(STORES.friendRequests),
    getAll<QrInvitation>(STORES.invitations),
    getAll<ActivityEntry>(STORES.activity),
    getAll<AuditEvent>(STORES.auditEvents),
    getAll<CuratedMediaItem>(STORES.curatedMedia),
    getAll<StoredMediaBlob>(STORES.mediaBlobs),
    getAll<MediaComment>(STORES.mediaComments),
    getAll<AdultNotification>(STORES.adultNotifications),
    getAll<SharedVideoShare>(STORES.sharedVideoShares),
    getAll<ChildNotification>(STORES.childNotifications),
    getAll<FriendStory>(STORES.stories),
    getAll<StoryDelivery>(STORES.storyDeliveries),
    getAll<ApprovalHistoryEntry>(STORES.approvalHistory),
    getAll<BlockedAccount>(STORES.blockedAccounts),
    getAll<AccessibilityPreferences>(STORES.accessibilityPreferences),
  ]);

  return {
    settings,
    children,
    creations: creations.sort((a, b) => b.createdAtMs - a.createdAtMs),
    sharedPosts: sharedPosts.sort((a, b) => b.createdAtMs - a.createdAtMs),
    comments: comments.sort((a, b) => a.createdAtMs - b.createdAtMs),
    approvedSites: approvedSites.sort((a, b) => b.createdAtMs - a.createdAtMs),
    friendRequests: friendRequests.sort((a, b) => b.createdAtMs - a.createdAtMs),
    invitations: invitations.sort((a, b) => b.createdAtMs - a.createdAtMs),
    activity: activity.sort((a, b) => b.createdAtMs - a.createdAtMs),
    auditEvents: auditEvents.sort((a, b) => b.createdAtMs - a.createdAtMs),
    curatedMedia: curatedMedia.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAtMs - a.createdAtMs),
    mediaBlobs,
    mediaComments: mediaComments.sort((a, b) => a.createdAtMs - b.createdAtMs),
    adultNotifications: adultNotifications.sort((a, b) => b.createdAtMs - a.createdAtMs),
    sharedVideoShares: sharedVideoShares.sort((a, b) => b.createdAtMs - a.createdAtMs),
    childNotifications: childNotifications.sort((a, b) => b.createdAtMs - a.createdAtMs),
    stories: stories.sort((a, b) => b.createdAtMs - a.createdAtMs),
    storyDeliveries: storyDeliveries.sort((a, b) => b.createdAtMs - a.createdAtMs),
    approvalHistory: approvalHistory.sort((a, b) => b.createdAtMs - a.createdAtMs),
    blockedAccounts: blockedAccounts.sort((a, b) => b.createdAtMs - a.createdAtMs),
    accessibilityPreferences,
  };
}

export const localStore = {
  saveSettings: (s: HouseholdSettings) => putOne(STORES.settings, s),
  saveChild: (c: ChildProfile) => putOne(STORES.children, c),
  deleteChild: (id: string) => deleteOne(STORES.children, id),
  saveCreation: (c: LocalCreation) => putOne(STORES.creations, c),
  deleteCreation: (id: string) => deleteOne(STORES.creations, id),
  saveSharedPost: (p: SharedPost) => putOne(STORES.sharedPosts, p),
  deleteSharedPost: (id: string) => deleteOne(STORES.sharedPosts, id),
  saveComment: (c: PostComment) => putOne(STORES.comments, c),
  deleteComment: (id: string) => deleteOne(STORES.comments, id),
  saveSite: (s: ApprovedSite) => putOne(STORES.approvedSites, s),
  deleteSite: (id: string) => deleteOne(STORES.approvedSites, id),
  saveFriendRequest: (f: FriendRequest) => putOne(STORES.friendRequests, f),
  deleteFriendRequest: (id: string) => deleteOne(STORES.friendRequests, id),
  saveInvitation: (i: QrInvitation) => putOne(STORES.invitations, i),
  deleteInvitation: (id: string) => deleteOne(STORES.invitations, id),
  saveActivity: (a: ActivityEntry) => putOne(STORES.activity, a),
  saveAuditEvent: (e: AuditEvent) => putOne(STORES.auditEvents, e),
  saveCuratedMedia: (m: CuratedMediaItem) => putOne(STORES.curatedMedia, m),
  deleteCuratedMedia: (id: string) => deleteOne(STORES.curatedMedia, id),
  saveMediaBlob: (b: StoredMediaBlob) => putOne(STORES.mediaBlobs, b),
  deleteMediaBlob: (id: string) => deleteOne(STORES.mediaBlobs, id),
  saveMediaComment: (c: MediaComment) => putOne(STORES.mediaComments, c),
  deleteMediaComment: (id: string) => deleteOne(STORES.mediaComments, id),
  saveAdultNotification: (n: AdultNotification) => putOne(STORES.adultNotifications, n),
  deleteAdultNotification: (id: string) => deleteOne(STORES.adultNotifications, id),
  saveSharedVideoShare: (s: SharedVideoShare) => putOne(STORES.sharedVideoShares, s),
  deleteSharedVideoShare: (id: string) => deleteOne(STORES.sharedVideoShares, id),
  saveChildNotification: (n: ChildNotification) => putOne(STORES.childNotifications, n),
  deleteChildNotification: (id: string) => deleteOne(STORES.childNotifications, id),
  saveStory: (s: FriendStory) => putOne(STORES.stories, s),
  deleteStory: (id: string) => deleteOne(STORES.stories, id),
  saveStoryDelivery: (d: StoryDelivery) => putOne(STORES.storyDeliveries, d),
  deleteStoryDelivery: (id: string) => deleteOne(STORES.storyDeliveries, id),
  saveApprovalHistory: (e: ApprovalHistoryEntry) => putOne(STORES.approvalHistory, e),
  saveBlockedAccount: (b: BlockedAccount) => putOne(STORES.blockedAccounts, b),
  deleteBlockedAccount: (id: string) => deleteOne(STORES.blockedAccounts, id),
  saveAccessibilityPrefs: (p: AccessibilityPreferences) =>
    putOne(STORES.accessibilityPreferences, p),
};

export async function wipeAllLocalPlaygroundData(): Promise<void> {
  const db = await openDb();
  if (db) {
    const storeNames = Object.values(STORES);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      for (const storeName of storeNames) {
        tx.objectStore(storeName).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('kp_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  }
}

export async function getStorageEstimate(): Promise<{usedBytes: number; quotaBytes: number}> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage || 0,
        quotaBytes: est.quota || 0,
      };
    } catch {
      return {usedBytes: 0, quotaBytes: 0};
    }
  }
  return {usedBytes: 0, quotaBytes: 0};
}

// ---- Web Crypto PBKDF2 Salted Adult Password Helpers ----
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export function validateAdultPasswordStrength(password: string): {
  valid: boolean;
  message?: string;
} {
  const clean = password.trim();
  if (clean.length < 8) {
    return {valid: false, message: 'Password must be at least 8 characters long.'};
  }
  if (clean.length > 128) {
    return {valid: false, message: 'Password must be 128 characters or fewer.'};
  }
  const hasLetter = /[a-zA-Z]/.test(clean);
  const hasNumberOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(clean);
  if (clean.length < 12 && (!hasLetter || !hasNumberOrSymbol)) {
    return {
      valid: false,
      message: 'Use letters and numbers (or a passphrase of 12+ characters).',
    };
  }
  return {valid: true};
}

async function derivePbkdf2Hash(
  secret: string,
  saltHex?: string,
  iterations = 150000,
): Promise<{hash: string; salt: string}> {
  const enc = new TextEncoder();
  const saltBytes = saltHex
    ? hexToBytes(saltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    {name: 'PBKDF2'},
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return {
    hash: bytesToHex(new Uint8Array(derived)),
    salt: bytesToHex(saltBytes),
  };
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashAdultPassword(
  password: string,
  saltHex?: string,
): Promise<{hash: string; salt: string}> {
  return derivePbkdf2Hash(password.trim(), saltHex, 150000);
}

export async function verifyAdultPassword(
  password: string,
  storedHash: string,
  storedSalt: string,
  iterations = 150000,
): Promise<boolean> {
  const computed = await derivePbkdf2Hash(password.trim(), storedSalt, iterations);
  return timingSafeHexEqual(computed.hash, storedHash);
}

export async function verifyStoredAdultPassword(
  candidate: string,
  settings: Pick<
    HouseholdSettings,
    'adultPasswordHash' | 'adultPasswordSalt' | 'adultPasscodeHash' | 'adultPasscodeSalt'
  >,
): Promise<{valid: boolean; needsMigration: boolean}> {
  if (settings.adultPasswordHash && settings.adultPasswordSalt) {
    const valid = await verifyAdultPassword(
      candidate,
      settings.adultPasswordHash,
      settings.adultPasswordSalt,
      150000,
    );
    return {valid, needsMigration: false};
  }
  if (settings.adultPasscodeHash && settings.adultPasscodeSalt) {
    const valid = await verifyAdultPassword(
      candidate,
      settings.adultPasscodeHash,
      settings.adultPasscodeSalt,
      100000,
    );
    return {valid, needsMigration: valid};
  }
  return {valid: false, needsMigration: false};
}

// Legacy aliases preserved only if referenced elsewhere
export const hashAdultPasscode = hashAdultPassword;
export const verifyAdultPasscode = (passcode: string, storedHash: string, storedSalt: string) =>
  verifyAdultPassword(passcode, storedHash, storedSalt, 100000);

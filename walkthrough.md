# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 14

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Weak PIN Gate & Zero-Auth Bypass | `src/components/AdultAuthGate.tsx`, `src/components/TimeLimitOverlay.tsx`, `src/lib/localDb.ts`, `src/hooks/useAppContext.tsx` | 100 | Adult Controls used a short 4+ digit numeric PIN, and `TimeLimitOverlay` allowed granting extra screen time or bypassing quiet hours when no PIN was configured. | High | Fixed | Replaced numeric PIN authentication with salted PBKDF2-SHA-256 (150,000 iterations) Adult Password protection requiring 8+ mixed characters or a 12+ character passphrase, and blocked screen-time/quiet-hours overrides until an Adult Password is configured and verified. |
| Hardcoded Admin Email Backdoor | `firestore.rules` | 21 | A hardcoded email address was granted elevated read/write access across household records in Firestore security rules. | High | Fixed | Removed the hardcoded admin helper and all privileged bypass rules across collections; re-deployed rules after linting. |
| QR Code Enumeration & Unbound Friend Requests | `firestore.rules`, `src/lib/cloudSync.ts` | 275 | Pairing codes used predictable 4-digit numbers and `friendRequests` could be created without proving possession of an active `child_to_child` QR invite. | High | Fixed | Switched pairing codes to 8-character cryptographic random codes (`KP-XXXXXXXX`), added `/qrCodeIndex/{shortCode}` single-document lookup, and atomically bound `friendRequests` creation to consuming an unused `qrInvitations` record via Firestore `writeBatch`. |
| Subcollection Exposure & Unvalidated Like Counts | `firestore.rules`, `src/lib/cloudSync.ts` | 135 | Shared post comments and likes did not enforce parent post expiration/approval checks, and `likesCount` could be tampered with directly without tracking per-user likes. | Medium | Fixed | Added `isPostReadableByCircle(postId)` enforcing parent approval and expiration/keepsake checks, and bound `likesCount` increments/decrements atomically to per-user `/likes/{uid}` existence checks. |
| Child Moderation Bypass | `src/sections/ForYouSection.tsx`, `src/hooks/useAppContext.tsx` | 853 | Children could toggle a post's keepsake status from the feed, bypassing expiration windows, and `moderatePost` lacked an `adultUnlocked` guard. | Medium | Fixed | Replaced the interactive child keepsake button with a read-only indicator and enforced `adultUnlocked` inside `moderatePost`. |
| Unmoderated Shared Post Comments | `src/hooks/useAppContext.tsx`, `src/components/CommentsBottomSheet.tsx` | 2564 | Comments on friend/family shared posts skipped the moderation pipeline and exposed full author names. | Medium | Fixed | Routed shared-post comments through `checkCommentModeration`, returned `ModerationResult` feedback for held/blocked states, alerted supervising adults, and truncated child names to first-name nicknames. |
| Cross-Household & Held Comment Leakage | `firestore.rules`, `src/sections/InboxSection.tsx`, `src/sections/MySpaceSection.tsx` | 186 | `mediaComments` allowed circle reads on held/blocked comments, `InboxSection` showed comments without filtering to playable media, and `MySpaceSection` displayed all `local_adult` posts across child profiles. | Medium | Fixed | Restricted friend-circle reads on `mediaComments` to `status == 'published'`, filtered `InboxSection` comments to playable media IDs, and strictly scoped `MySpaceSection` to `activeChild.childId` and approved keepsakes. |
| Curated Browser Sandbox & External Exit Gate | `src/sections/ExploreSection.tsx` | 136 | Explore iframes included `allow-same-origin` alongside `allow-scripts`, and external browser tabs could be opened without verifying the Adult Password. | Medium | Fixed | Removed `allow-same-origin` from the iframe `sandbox` attribute and added an Adult Password verification step inside the external tab confirmation modal. |
| Unsafe Defaults & Voice Dictation Disclosure | `src/types.ts`, `src/lib/seedData.ts`, `src/hooks/useAppContext.tsx`, `src/components/AccessibilityDrawer.tsx` | 503 | New child profiles defaulted to external links enabled and voice typing on without explaining browser speech processing. | Low | Fixed | Defaulted `externalLinksEnabled` and `voiceDictationEnabled` to `false` and added a plain-language privacy explanation next to the voice typing toggle. |
| Cloud Deletion & Stale Cache Retention | `src/hooks/useAppContext.tsx`, `src/lib/cloudSync.ts`, `src/lib/localDb.ts`, `src/components/AdultManagementPanel.tsx` | 2046 | Removing a child profile or wiping household data left cached records locally or in Firestore, and `syncNow` did not prune remotely deleted items. | Medium | Fixed | Added `deleteChildProfile`, `deleteHouseholdAccountAndData`, cloud cascade deletion (`deleteCloudChild`, `deleteAllCloudHouseholdData`), local IndexedDB/storage wiping, and sync tombstone pruning; added deletion controls in Adult Controls. |
| Device Screen-Time Bypass | `src/hooks/useAppContext.tsx`, `src/lib/cloudSync.ts`, `firebase-blueprint.json`, `firestore.rules` | 1755 | Screen-time consumption stayed strictly in device `localStorage`, allowing screen-time limits to be bypassed on paired devices. | Medium | Fixed | Synced daily screen-time usage, bonus minutes, and quiet-hours overrides across household devices via Firestore `moderationPolicies`. |
| Missing Server Headers, CSP & Rate Limits | `server.ts` | 411 | Express server lacked a Content-Security-Policy, HSTS, `Permissions-Policy`, cross-origin POST protection, and per-IP rate limiting on `/api/media/resolve` and `/api/moderation/check`. | Medium | Fixed | Added CSP, `Permissions-Policy`, conditional HSTS, same-origin validation for `POST /api/*`, and sliding-window per-IP rate limiting on resolve/moderation routes. |
| Transitive Build Dependency Advisories | `package.json` (`bun audit`) | — | `bun audit` reported 4 moderate and 1 low advisories in build/lint dependencies (`glob` and `minimatch` inside `vite-plugin-pwa`, `eslint`, and `@firebase/eslint-plugin-security-rules`), with no runtime server/browser exposure. | Low | Needs Follow-Up | Tracked for upstream build-tooling upgrades (`vite-plugin-pwa` / `eslint`); runtime client and Express endpoints are unaffected. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Adult Credential Storage | `src/lib/localDb.ts` | Adult passwords are salted with 16 random bytes and hashed with 150,000-iteration PBKDF2-SHA-256 via Web Crypto (`timingSafeHexEqual`), with automatic migration from legacy hashes. |
| Media URL SSRF Protection | `server.ts` | Restricts media resolution to `https://` port 443, rejects localhost/IP/private hosts and embedded credentials, limits redirects (`max 3` within TikTok hosts), and allowlists thumbnail CDN domains. |
| Dual-Consent Friendship Rules | `firestore.rules`, `src/types.ts` | Friendships require verified adult approval from both households plus explicit acceptance from the receiving child; child refusals cannot be overridden by adults. |
| Mandatory Content Moderation | `firestore.rules`, `src/hooks/useAppContext.tsx` | New and edited child posts, stories, and uploaded videos always enter `pending_approval` and cannot publish without authorized adult review. |

## PoC Verification

### Adult Password Gate & Zero-Auth Screen-Time Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Weak Numeric PIN / Missing Password Setup Enforcement |
| Impact | High |
| Affected File | `src/components/TimeLimitOverlay.tsx:60` |
| Test Scenario | Click `Parent Password` on the screen-time lock overlay when `!hasAdultPassword` and attempt to grant `+15 min` or pause Quiet Hours without configuring an Adult Password. |

#### How It Was Fixed
`TimeLimitOverlay.tsx` requires configuring a strong Adult Password (8+ characters with letters and numbers/symbols, or a 12+ character passphrase) before displaying grant/override controls, and `grantExtraPlaygroundMinutes` / `overrideQuietHoursForToday` in `useAppContext.tsx` reject calls unless `adultUnlocked` is true or a valid password verifies against the PBKDF2 hash.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Child clicks `Parent Password` on `TimeLimitOverlay` when `!hasAdultPassword && !adultUnlocked`. | Opens `handleSetupPassword` form instead of action buttons |
| 2 | Even if invoked programmatically, `grantExtraPlaygroundMinutes(15, '')` checks `if (!adultUnlocked)` and `!hasAdultPassword \|\| !password`. | Early return `false` at `src/hooks/useAppContext.tsx:1794` |
| 3 | Adult enters weak value like `1234` in `handleSetupPassword`. | Blocked by `validateAdultPasswordStrength` (`src/lib/localDb.ts:539`) |
| 4 | Valid password is salted, hashed with PBKDF2 (150k iterations), and unlocks the controls. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Screen-time overrides and Adult Controls can no longer be unlocked with weak 4-digit numeric PINs or bypassed when no password has been set yet.

### Cross-Site API Request & Rate-Limit Flooding
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Same-Origin Check and Endpoint Rate Limiting |
| Impact | Medium |
| Affected File | `server.ts:459` |
| Test Scenario | Send a forged cross-origin request (`POST /api/media/resolve` with `Origin: https://untrusted.example`) or >25 rapid requests within 60 seconds from one IP. |

#### How It Was Fixed
Added `verifySameOriginPost` middleware on `/api` to verify `Origin`/`Referer` hosts against the expected host, and attached sliding-window `createRateLimiter` instances (`25/min` on `/api/media/resolve`, `90/min` on `/api/moderation/check`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Cross-origin POST reaches `app.use('/api', verifySameOriginPost)` at `server.ts:540`. | Origin host compared against `Host` / `X-Forwarded-Host` |
| 2 | Host mismatch triggers `res.status(403).json({error: 'Cross-origin requests are not allowed.'})` at `server.ts:476`. | Request rejected before reaching resolver |
| 3 | Rapid same-origin bursts reach `mediaResolveLimiter` at `server.ts:542`, returning HTTP `429` with `Retry-After` after 25 requests in 60s. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Cross-origin API POST requests and automated resolve/moderation request floods are blocked at the Express middleware layer.

### Unbound Friend Request & Hardcoded Admin Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Access Control / Privilege Escalation in Database Rules |
| Impact | High |
| Affected File | `firestore.rules:275` |
| Test Scenario | Attempt direct Firestore write to `/friendRequests/{id}` without an active unused `child_to_child` QR invitation, or read household data as a non-member account. |

#### How It Was Fixed
Removed the hardcoded email admin bypass from `firestore.rules` and added atomic `get`/`getAfter` rules binding `/friendRequests` creation to consuming an unexpired, unused `qrInvitations/{inviteId}` record belonging to `recipientAdultUid`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-household user attempts read/write on `/children/{id}` or `/sharedPosts/{id}`. | Hardcoded email check no longer exists; denied unless UID matches household/approved friend |
| 2 | Unpaired client writes directly to `/friendRequests/{reqId}` without a batch consuming `/qrInvitations/{inviteId}`. | Firestore evaluates `get(...)` and `getAfter(...)` on `qrInvitations/$(request.resource.data.inviteId)` |
| 3 | Missing or unconsumed QR invite causes Firestore rule evaluation to fail with `PERMISSION_DENIED`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Direct database writes cannot bypass QR invitation pairing or escalate privileges through a hardcoded email account.

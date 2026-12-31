# Kids Playground Security Specification

## 1. Data Invariants
1. **PII Isolation**: Adult email addresses stored in `/adults/{adultUid}` are readable exclusively by the owning verified adult (`request.auth.uid == adultUid`).
2. **Closed Social Graph**: `/sharedPosts/{postId}` and its `/comments` and `/likes` subcollections have no public reads; only adults/households listed in `allowedAdultUids` (bounded `<= 20`) or the post owner can access approved, non-expired posts and their subcollections.
3. **Server-Enforced Temporary Expiration**: Temporary shared posts (`isKeepsake == false`) and their subcollections cannot be read or interacted with after `expiresAtMs <= request.time.toMillis()`. On creation, `expiresAtMs` is bounded to at most 14 days from `request.time`.
4. **Dual-Adult & Child Friend Consent**: A `/friendRequests/{requestId}` document must reference a valid unused `/qrInvitations/{inviteId}` belonging to `recipientAdultUid`, and can only transition to `status == 'approved'` when BOTH `requesterAdultApproved == true`, `recipientAdultApproved == true`, `recipientChildConsent == 'accepted'`, and `childDeclined == false`.
5. **Single-Use Expiring QR Invitations**: `/qrInvitations/{inviteId}` and `/qrCodeIndex/{shortCode}` contain no credentials or emails, expire after `expiresAtMs`, cannot be listed cross-tenant, and can only be marked `used: true` once by a verified adult.
6. **Curated Explore & Media URLs**: `/approvedSites/{siteId}` strictly enforces `https://` URLs with length bounds, owned by the adult guardian; `/curatedMedia/{mediaId}` strictly requires `approvalStatus == 'approved'` before `enabled == true`.
7. **Strict Timestamps, Moderation Isolation & Immutability**: All `createdAt` / `updatedAt` fields must equal `request.time` on write; ownership fields (`ownerAdultUid`, `createdByAdultUid`, `familyId`) are immutable; held/blocked `/mediaComments` are never readable cross-household.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Shadow Field Injection on `sharedPosts`**: Adding `isPublic: true` -> denied by `hasOnly(...)`.
2. **Identity Spoofing on `children`**: Setting `ownerAdultUid` to another adult's UID -> denied by `data.ownerAdultUid == request.auth.uid`.
3. **Expired Post & Subcollection Read**: Reading `sharedPosts/{id}`, `/comments`, or `/likes` where `expiresAtMs < request.time.toMillis()` and `isKeepsake == false` -> denied.
4. **Unbounded Expiration Creation**: Creating `sharedPosts` with `expiresAtMs` 10 years in future -> denied by 14-day ceiling.
5. **Single-Adult / Child-Refusal Friend Bypass**: Setting `status: 'approved'` while `recipientAdultApproved == false` or `recipientChildConsent != 'accepted'` -> denied.
6. **Reusing Consumed QR Invite**: Updating `qrInvitations` where `existing().used == true` -> denied (terminal lock).
7. **Cross-Tenant Adult Email Read**: Adult B reading `/adults/{adultA}` -> denied.
8. **Unverified Email Access**: Request with `email_verified == false` -> denied.
9. **Malicious Explore URL**: Creating `/approvedSites` with `javascript:alert(1)` or `http://insecure.example` -> denied.
10. **ID Poisoning**: Document ID > 128 chars or containing special characters -> denied by `isValidId`.
11. **Oversized Comment Spam & Held Comment Leak**: Comment `text` > 300 chars or cross-household listing of non-published `/mediaComments` -> denied.
12. **Blanket List Scraping**: Listing `/sharedPosts` or `/qrCodeIndex` without matching ownership / `allowedAdultUids` -> denied.

## 3. Security Hardening Applied in `security/harden-comment-moderation`

1. **Server moderation baseline cannot be disabled by the browser**: the moderation endpoint always applies its built-in insult, threat, and personal-information checks. Client requests cannot raise the comment limit above 280 characters.
2. **No direct client publication of cloud media comments**: Firestore rejects newly created `mediaComments` whose status is `published`. New cloud comments must start as `held` or `blocked`.

## 4. Remaining Critical Architecture Requirement

The current app uses the authenticated adult's Firebase identity for child-facing actions as well as adult actions. Firestore therefore cannot reliably distinguish a child session from the supervising adult merely by checking `request.auth.uid`. The current owner-authorized update rule can still permit a modified client running under that same UID to change a held comment's status. Before Playtok is used with real children, approval and publication must move behind a trusted server endpoint or Cloud Function that verifies an adult-only authorization mechanism and reads the authoritative moderation policy from trusted storage. Until that exists, do not treat client-side PINs, local moderation results, or this rules change as proof that publication is adult-approved.

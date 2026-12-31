# Kids Playground Security Specification

## 1. Data Invariants
1. **PII Isolation**: Adult email addresses stored in `/adults/{adultUid}` are readable exclusively by the owning verified adult (`request.auth.uid == adultUid`) or the bootstrapped platform admin.
2. **Closed Social Graph**: `/sharedPosts/{postId}` has no public reads; only adults/households listed in `allowedAdultUids` (bounded `<= 20`) or the post owner can read a post.
3. **Server-Enforced Temporary Expiration**: Temporary shared posts (`isKeepsake == false`) cannot be read after `expiresAtMs <= request.time.toMillis()`. On creation, `expiresAtMs` is bounded to at most 14 days from `request.time`.
4. **Dual-Adult Friend Approval**: A `/friendRequests/{requestId}` document can only transition to `status == 'approved'` when BOTH `requesterAdultApproved == true` AND `recipientAdultApproved == true` and `childDeclined == false`.
5. **Single-Use Expiring QR Invitations**: `/qrInvitations/{inviteId}` contains no credentials or emails, expires after `expiresAtMs`, and can only be marked `used: true` once by a verified adult.
6. **Curated Explore URLs**: `/approvedSites/{siteId}` strictly enforces `https://` URLs with length bounds, owned by the adult guardian.
7. **Strict Timestamps & Immutability**: All `createdAt` / `updatedAt` fields must equal `request.time` on write; ownership fields (`ownerAdultUid`, `createdByAdultUid`, `familyId`) are immutable.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Shadow Field Injection on `sharedPosts`**: Adding `isPublic: true` -> denied by `hasOnly(...)`.
2. **Identity Spoofing on `children`**: Setting `ownerAdultUid` to another adult's UID -> denied by `data.ownerAdultUid == request.auth.uid`.
3. **Expired Post Read**: Reading `sharedPosts/{id}` where `expiresAtMs < request.time.toMillis()` and `isKeepsake == false` -> denied.
4. **Unbounded Expiration Creation**: Creating `sharedPosts` with `expiresAtMs` 10 years in future -> denied by 14-day ceiling.
5. **Single-Adult Friend Bypass**: Requester adult setting `status: 'approved'` while `recipientAdultApproved == false` -> denied.
6. **Reusing Consumed QR Invite**: Updating `qrInvitations` where `existing().used == true` -> denied (terminal lock).
7. **Cross-Tenant Adult Email Read**: Adult B reading `/adults/{adultA}` -> denied.
8. **Unverified Email Spoofing**: Request with matching admin email string but `email_verified == false` -> denied.
9. **Malicious Explore URL**: Creating `/approvedSites` with `javascript:alert(1)` or `http://insecure.example` -> denied.
10. **ID Poisoning**: Document ID > 128 chars or containing special characters -> denied by `isValidId`.
11. **Oversized Comment Spam**: Comment `text` > 300 chars -> denied by `.size() <= 300`.
12. **Blanket List Scraping**: Listing `/sharedPosts` without matching `request.auth.uid in resource.data.allowedAdultUids` -> denied.

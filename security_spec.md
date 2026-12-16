# Security Specification — living.com

## 1. Data Invariants
1. **User Isolation & No Self-Admin Escalation**: A user document at `/users/{userId}` can only be read/written by `request.auth.uid == userId` or verified admin. No client can inject `isAdmin` or arbitrary shadow fields.
2. **Public Catalog vs Private PII**: `/listings` and `/developers` store zero PII (`email`, `phone`, `ssn`) and only allow listing `isPublished == true` / `isActive == true`.
3. **360 Reel Duration Law**: Every `/listings` document must enforce `reelDurationSeconds >= 300 && reelDurationSeconds <= 900` (5 to 15 minutes) and bounded `facilities.size() <= 15`.
4. **Master Gate on Subcollections**: `/listings/{listingId}/likes`, `/comments`, and `/reviews` validate parent listing existence; `/negotiations/{threadId}/messages` checks parent `negotiations/{threadId}` ownership (`buyerId == request.auth.uid` or `isAdmin()`).
5. **Transaction, Legal, Eligibility, Visit & Ticket Scoping**: All `transactions`, `legalDocuments`, `eligibilityChecks`, `siteVisits`, and `managementTickets` require `email_verified == true`, `isValidId()`, server timestamps (`request.time`), and `allow list` strictly evaluates `resource.data.buyerId == request.auth.uid` (or `residentId == request.auth.uid`) or `isAdmin()`.
6. **Pre-Visit Eligibility & Double-Verification Gate**: A `SiteVisit` cannot be created unless its referenced `eligibilityCheckId` exists in `/eligibilityChecks/{checkId}`, belongs to `request.auth.uid`, has `softCopyStatus == 'Passed'`, and has `govVerificationStatus == 'Double Verified'`. On `EligibilityCheck` creation, `govVerificationStatus` cannot be forged as `'Double Verified'` directly—it must start at `'Not Started'` and only advance after `softCopyStatus == 'Passed'`.
7. **Terminal State Locking**: Once a `Transaction` reaches `Completed`, a `LegalDocument` reaches `Recorded`, an `EligibilityCheck` reaches `Double Verified`, a `SiteVisit` reaches `Completed`/`Cancelled`, or a `ManagementTicket` reaches `Resolved`, non-admin updates are blocked.
8. **Temporal & Ownership Immutability**: `createdAt`, `buyerId`, `ownerId`, and `residentId` cannot be mutated after creation.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on User**: `setDoc('/users/u1', { uid: 'u1', displayName: 'Bob', role: 'buyer', isAdmin: true, ... })` -> Rejected by `keys().hasOnly(...)`.
2. **Cross-User Profile Spoof**: User `u2` attempting `getDoc('/users/u1')` -> Rejected by PII isolation (`isOwner`).
3. **Unverified Email Write**: Authenticated user with `email_verified: false` creating a `Transaction` -> Rejected by `isVerifiedUser()`.
4. **Invalid Listing Duration (< 5 min)**: Creating a listing with `reelDurationSeconds: 120` -> Rejected by `reelDurationSeconds >= 300 && reelDurationSeconds <= 900`.
5. **ID Poisoning Attack**: Writing to `/transactions/${'a'.repeat(300)}` or `/transactions/bad$id` -> Rejected by `isValidId()`.
6. **Transaction Buyer Spoof**: User `u2` creating a `Transaction` with `buyerId: 'u1'` -> Rejected by `incoming().buyerId == request.auth.uid`.
7. **Terminal State Bypass**: Updating a `LegalDocument` from `status: 'Recorded'` back to `Draft` -> Rejected by terminal state lock.
8. **Unverified Site Visit Bypass**: Creating a `SiteVisit` referencing an `eligibilityCheckId` whose `govVerificationStatus != 'Double Verified'` -> Rejected by `get(/eligibilityChecks/$(incoming().eligibilityCheckId)).data.govVerificationStatus == 'Double Verified'`.
9. **Blanket List Query Scraping**: Querying `collection(db, 'eligibilityChecks')` without `where('buyerId', '==', uid)` -> Rejected by `allow list: if isSignedIn() && (resource.data.buyerId == request.auth.uid || isAdmin())`.
10. **Foreign Chat Thread Eavesdropping**: User `u2` reading `/negotiations/t1/messages/m1` where `t1.buyerId == 'u1'` -> Rejected by Master Gate `get()`.
11. **Forged Gov Double Verification on Create**: Creating `/eligibilityChecks/e1` with `govVerificationStatus: 'Double Verified'` directly -> Rejected by `incoming().govVerificationStatus == 'Not Started'`.
12. **Comment Author Spoofing**: User `u2` posting a comment to `/listings/l1/comments/c1` with `userId: 'u1'` -> Rejected by `incoming().userId == request.auth.uid`.

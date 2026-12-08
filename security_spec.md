# Security Specification & Hardened Rules Audit

## 1. Data Invariants
1. Only verified Google users belonging to the explicit team (`milad.gh.alavijeh@gmail.com` as CEO, `s.afshar.et@gmail.com` as Operator) can read or write `/workspaces/{workspaceId}`.
2. Every workspace document ID (`workspaceId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
3. Operators cannot self-approve (`ceoReviewStatus == 'approved'`), modify `ceoNotes` / `ceoReviewedBy`, or edit a workspace once `ceoReviewStatus == 'approved'` (terminal state lock; only CEO can transition or reopen).
4. `createdAt`, `createdByUid`, `createdByEmail`, `workspaceId`, and `ceoEmail` are immutable after creation; `updatedAt` must equal `request.time`.
5. `allow list` never delegates filtering to the client: every returned document must satisfy `resource.data.ceoEmail == request.auth.token.email || resource.data.operatorEmail == request.auth.token.email`.

## 2. Adversarial Payloads Blocked ("Dirty Dozen")
1. Unauthenticated read/write -> DENIED (`isSignedIn()` requires `request.auth != null`).
2. Unverified email spoofing (`email: 'milad.gh.alavijeh@gmail.com'`, `email_verified: false`) -> DENIED (`email_verified == true` enforced).
3. Non-team user (`attacker@gmail.com`, `email_verified: true`) -> DENIED (`isTeamMember()` rejects).
4. Shadow field injection on create (extra key `isAdmin: true`) -> DENIED (`keys().hasOnly(...)`).
5. Shadow field injection on update (extra key `ceoEmail` or `createdAt`) -> DENIED (`affectedKeys().hasOnly(...)`).
6. Operator self-approval on create (`ceoReviewStatus: 'approved'` by `s.afshar.et@gmail.com`) -> DENIED (`isCeo()` required).
7. Operator self-approval on update (`ceoReviewStatus: 'approved'` by `s.afshar.et@gmail.com`) -> DENIED (`isOperatorWorkAction()` restricts status to `['draft', 'pending_review']`).
8. Operator modifying `ceoNotes` or `ceoReviewedBy` -> DENIED (`affectedKeys().hasOnly(...)` excludes CEO fields).
9. Operator editing after CEO final approval (`existing().ceoReviewStatus == 'approved'`) -> DENIED (terminal lock).
10. Identity spoofing on create (`createdByUid != request.auth.uid` or `createdByEmail != request.auth.token.email`) -> DENIED.
11. Client-forged timestamp (`createdAt != request.time` or `updatedAt != request.time`) -> DENIED.
12.Oversized ID / string / array poisoning (`workspaceId` > 128 chars or `uploadedFileNames.size() > 10`) -> DENIED.

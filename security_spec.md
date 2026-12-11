# FARSAMO REAL ESTATE — Security Specification

## 1. Data Invariants
1. Public visitors can only list or read `siteSettings` and `properties` documents where `isPublished == true`. Unpublished/draft records are readable only by verified Super Administrators.
2. Only verified Super Administrators (`isAdmin()` with `request.auth.token.email_verified == true`) can create, update, or delete `siteSettings`, `properties`, or `admins` documents.
3. Inquiries contain customer PII (`customerPhone`, `customerEmail`, `message`). Only the creating authenticated user (`ownerUid == request.auth.uid`) or verified Super Administrators can read or list inquiries; blanket inquiry listing is denied.
4. All document IDs must match `^[a-zA-Z0-9_\\-]+$` and have length `<= 128`.
5. All string fields enforce explicit `.size()` upper bounds, and all timestamps enforce `request.time`.
6. No client-supplied `role` or `isAdmin` escalation is allowed; `/admins/{uid}` is writable only by an existing verified Super Administrator.

## 2. Dirty Dozen Payloads (Tested for PERMISSION_DENIED)
1. Unauthenticated create on `/properties/prop_1`
2. Unauthenticated update on `/siteSettings/main`
3. Authenticated non-admin attempting to list unpublished properties (`isPublished: false`)
4. Authenticated non-admin attempting to write a shadow field `ghostField: true` on `/inquiries/inq_1`
5. Authenticated non-admin attempting to read another user's inquiry `/inquiries/inq_other`
6. Authenticated user with `email_verified: false` claiming admin email attempting admin update
7. Authenticated user injecting a 2KB ID string into `/inquiries/{longId}`
8. Authenticated user spoofing `ownerUid` on inquiry creation (`ownerUid: "someone_else"`)
9. Authenticated user spoofing `createdAt` timestamp on inquiry creation (`createdAt: "2020-01-01"`)
10. Authenticated user attempting to escalate privileges by creating `/admins/my_uid` with `role: "super_admin"`
11. Authenticated non-admin attempting to delete `/properties/prop_1`
12. Blanket `list` query on `/inquiries` without `where("ownerUid", "==", uid)` as a non-admin

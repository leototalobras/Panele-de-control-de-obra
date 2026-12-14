# Security Specification — TOTAL OBRAS Colaborativo

## 1. Data Invariants
1. **Identity & Email Verification**: All standard read/write operations require an authenticated Firebase user with `request.auth.token.email_verified == true`.
2. **No Self-Assigned Privileges**: A user creating `members/{uid}` cannot assign themselves `admin`, `jefe_obra`, `coordinador`, `tecnico`, or `status: 'active'` unless they are the verified bootstrap admin (`leo.totalobras@gmail.com`) or present a valid, unaccepted `invites/{inviteId}` matching their verified email, role, and department. Uninvited users can only register as `role: 'lector'`, `status: 'pending'`.
3. **PII Isolation**: Emails live strictly in `members/{uid}/private/info` (readable only by owner or admin) and `invites/{inviteId}` (listable only by admin or the exact verified recipient email). `members/{uid}` never contains email or phone fields.
4. **Tiered Role Enforcement**:
   - `admin`: Full CRUD on `boardColumns`, `obras`, `channels`, `invites`, `members` role/status updates, and chat moderation.
   - `jefe_obra`: Create/update `obras`, create `channels`, post/edit own chat & obra comments. Cannot delete columns, delete obras, or change member roles.
   - `coordinador`: Create/update `obras` (assignments, dates, phases, departments, notes, column moves), post/edit own chat & obra comments.
   - `tecnico`: Update ONLY `phase`, `departments`, `notes`, `updatedAt` on `obras`, plus post/edit own chat & obra comments. Cannot move columns, change priority, or delete obras.
   - `lector`: Strictly read-only across board, chat, and logs.
   - `pending` / `suspended`: Zero workspace access; can only read own profile.
5. **Temporal & Relational Integrity**: `createdAt` and `updatedAt` must equal `request.time`. `createdBy`/`authorUid`/`actorUid` must equal `request.auth.uid` and remain immutable. Every `obra` must reference an existing `boardColumns/{colId}`. Every `comment` must reference an existing `obras/{obraId}`. Every `message` must reference an existing `channels/{channelId}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: Regular user creates `members/{uid}` with `{ role: "admin", status: "active" }` without an invite -> `PERMISSION_DENIED`.
2. **Self-Activation Update**: Pending user updates own `members/{uid}` changing `status: "active"` or `role: "jefe_obra"` -> `PERMISSION_DENIED`.
3. **Unverified Email Spoof**: User with `email: "leo.totalobras@gmail.com"` and `email_verified: false` attempts admin write -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection**: Admin or Jefe creates `obras/{id}` with extra field `isVerified: true` -> `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
5. **Tecnico Column Move / Priority Escalation**: User with role `tecnico` updates `colId` or `priority` on `obras/{id}` -> `PERMISSION_DENIED` (blocked by `affectedKeys().hasOnly(['phase', 'departments', 'notes', 'updatedAt'])`).
6. **Lector Chat Injection**: User with role `lector` attempts to create a document in `channels/general/messages/{id}` -> `PERMISSION_DENIED`.
7. **PII Scraping**: Non-admin user attempts `get` on another user's `members/{otherUid}/private/info` -> `PERMISSION_DENIED`.
8. **Invite Scraping**: Non-admin user runs unrestricted `list` on `invites` without filtering to their own email -> `PERMISSION_DENIED`.
9. **ID Poisoning**: User attempts to write `obras/invalid$id!with*spaces` or a 500-char ID -> `PERMISSION_DENIED` (blocked by `isValidId`).
10. **Array Exhaustion**: User sends 50 items in `departments` array on `obras/{id}` -> `PERMISSION_DENIED` (blocked by `departments.size() <= 15`).
11. **Timestamp Forgery**: User sends `createdAt: Timestamp(2020-01-01)` instead of serverTimestamp (`request.time`) -> `PERMISSION_DENIED`.
12. **Audit Log Tampering**: Even an `admin` attempts to update or delete an `activityLogs/{logId}` entry -> `PERMISSION_DENIED`.

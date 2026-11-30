# Security Specification & Payload-First TDD — Dashboard Terpadu Rumah Qur'an Temi

## 1. Data Invariants
1. **Strict Institution Isolation**: Every operational document (`students`, `teachers`, `classes`, `subjects`, `achievements`, `tahfidz_records`, `tahfidz_targets`, `grades`, `financial_transactions`, `student_bills`, `payments`, `attachments`) MUST belong to a valid `institutionId` (`tkq`, `sdit`, or `mdtu`). Users without `super_admin` role may ONLY read or mutate documents matching their `users/{uid}.institutionId`.
2. **Role-Based Access Segregation (RBAC)**:
   - `super_admin`: Full access across all institutions and system settings.
   - `admin_lembaga`: Manage academic/student/teacher/class/achievement/tahfidz data for their assigned institution only; no write access to financial ledgers or user role configuration.
   - `kepala_lembaga`: Read-only access to all data (including finance) of their assigned institution only; cannot mutate operational records.
   - `guru`: Read academic/student/tahfidz/achievement data for their institution; create/update/delete `grades`, `tahfidz_records`, `achievements`, and achievement `attachments`; ZERO read or write access to `financial_transactions`, `student_bills`, `payments`, `financial_categories`.
   - `bendahara`: Read/write `financial_categories`, `financial_transactions`, `student_bills`, `payments`, and transaction `attachments` for their institution; read `students`/`classes` of their institution for billing lookup; ZERO write access to `grades`, `tahfidz_records`, `students`, `teachers`, `achievements`.
3. **Anti-Self-Privilege-Escalation**: Users cannot assign themselves `super_admin` or alter their own `role`, `institutionId`, or `isActive` on `users/{uid}`. Only verified `super_admin` (including bootstrapped `kaniaisnaeni723@gmail.com`) can modify roles.
4. **Immutable Audit & Creation Integrity**: `createdAt == request.time`, `updatedAt == request.time`, `createdBy == request.auth.uid`, and `createdAt` / `createdBy` / `institutionId` cannot be spoofed or altered after creation (except by Super Admin).
5. **Cancelled Financial Record Integrity**: Cancelled (`status == 'dibatalkan'`) transactions and payments are terminal for non-Super-Admin users and cannot be reactivated without Super Admin intervention.
6. **Parent Portal Split-Collection Isolation (No-Login Safety)**: Unauthenticated parent portal visitors may ONLY query `parent_portal_directory` (where `portalEnabled == true`, containing zero PII such as address/phone/NIS and zero grades/finance) and `get` a specific `parent_portal_profiles/{portalKey}` or `parent_portal_attachments/{attachmentId}` document (`list` is strictly denied on `parent_portal_profiles` and `parent_portal_attachments`). All writes to portal collections, `student_reports`, and `parent_announcements` require verified `super_admin`, `admin_lembaga`, or `guru` within the matching institution.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Role Escalation**: User creates/updates `users/{ownUid}` with `{ "role": "super_admin", "institutionId": "all" }` -> `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: Token with `email: "kaniaisnaeni723@gmail.com"` and `email_verified: false` attempts write -> `PERMISSION_DENIED`.
3. **Cross-Institution Student Read**: `admin_lembaga` of `tkq` attempts `get` or `list` on `students` with `institutionId == "sdit"` -> `PERMISSION_DENIED`.
4. **Teacher Financial Snooping**: User with `role == "guru"` attempts `get` or `list` on `financial_transactions` -> `PERMISSION_DENIED`.
5. **Treasurer Grade Tampering**: User with `role == "bendahara"` attempts `create` or `update` on `grades` -> `PERMISSION_DENIED`.
6. **Principal Write Attempt**: User with `role == "kepala_lembaga"` attempts `create` on `students` -> `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Authenticated `admin_lembaga` sends `students` create with extra field `{ "isVerified": true }` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Write to `/students/{1500_char_id}` or ID with invalid characters `../admin` -> `PERMISSION_DENIED`.
9. **Spoofed Timestamp**: Create `tahfidz_records` with client-backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Negative / Invalid Financial Amount**: Create `financial_transactions` with `amount: -50000` -> `PERMISSION_DENIED`.
11. **Attachment Payload Bomb**: Create `attachments` with `dataUrl` exceeding `450000` chars or invalid `mimeType: "text/html"` -> `PERMISSION_DENIED`.
12. **Activity Log Forgery**: User creates `activity_logs` with `userId` != `request.auth.uid` -> `PERMISSION_DENIED`.
13. **Parent Portal Mass Enumeration**: Unauthenticated client attempts `list` on `parent_portal_profiles` or `students` -> `PERMISSION_DENIED`.
14. **Parent Portal Write Tampering**: Unauthenticated client or `bendahara` attempts to write `parent_portal_profiles` or `student_reports` -> `PERMISSION_DENIED`.
15. **Parent Portal Finance / Internal Attachment Snooping**: Unauthenticated client attempts `get` on `attachments/{txReceiptId}` or `financial_transactions/{id}` -> `PERMISSION_DENIED`.


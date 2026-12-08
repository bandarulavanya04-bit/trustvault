# TrustVault threat model

## Scope and security boundaries

TrustVault stores document metadata in PostgreSQL and document bytes in a private Supabase Storage bucket. The browser receives no public document URL. View and download requests go through the application server, which authenticates the session and checks the current document status and access grant before reading the private object.

The database and Supabase service key are trusted infrastructure. A database administrator or an attacker who obtains those server-side credentials can alter application data; the audit chain is tamper-evident against ordinary application use, not proof against a fully compromised database administrator. A recipient who has already received or downloaded document bytes can keep their copy; revocation blocks future application requests.

## Threats, controls, and verification

| Threat | Controls in the application | Verification |
| --- | --- | --- |
| A user guesses or changes a document ID, or calls an API directly (IDOR/BOLA). | Server routes load the session, document, and current grant. The policy helpers deny access unless the actor is the owner, an admin, or a current recipient. Private storage keys are not accepted as authorization. | With accounts A and B, upload as A. Before sharing, request B's document metadata, view, and download endpoints directly using A's document ID. Each must be denied (currently the routes return 404). |
| A previously authorized user keeps access after revocation. | Read and download endpoints look up the grant on every request. Read access is proxied through the server; the app does not issue persistent read/download URLs. Revocation deletes the grant in a transaction. | Grant B access, save the document ID and endpoint URLs, revoke B, then repeat direct metadata/view/download requests. All must be denied. Already delivered bytes cannot be recalled. |
| A VIEW grant is used to download, or a recipient changes a permission. | The server applies separate `canView` and `canDownload` checks. Sharing and revocation use `canManage`, which requires the owner or an admin. | Give B VIEW permission. B's view endpoint should succeed, while the download endpoint and B's share/revoke/delete API attempts must be denied. |
| A non-owner manages or deletes another user's document by supplying its ID. | Share, revoke, and delete routes load the document and check `canManage` on the server before mutation. | As B, directly POST to the share endpoint and DELETE the grant/document for A's ID. Confirm no grant or document state changes. |
| A user accesses an unfinished or deleted upload. | Uploads start as PENDING; policy checks require ACTIVE. The finalize endpoint verifies the uploaded byte count and MIME type before activating the record. Deleted records are no longer readable. | Request a pending upload's metadata/view/download before finalization, then repeat after deletion. Both states must deny access. |
| An uploaded object is public or its key is guessable. | The server initializes and validates a private bucket. Storage keys are server-generated random values; the service key is server-only. Browser upload tokens authorize upload only, not document reads. | Confirm the bucket is private. Attempt anonymous access to the object's storage path; it must fail. Confirm only the owner can finalize the pending upload. |
| Stored file content is mislabeled or altered during upload. | The finalize endpoint reads the uploaded object, verifies size and MIME type, and stores a SHA-256 checksum. View responses allow only PDF, text, PNG, and JPEG inline and use `nosniff`. | Upload a supported file and verify success. Try mismatched metadata or an unsupported type; finalization must reject it. |
| A caller forges a cross-site state-changing request. | Mutating routes use same-origin validation. Session cookies are HttpOnly, Secure in production, SameSite=Lax, and expire. | Send a mutation with a foreign Origin header; it must be rejected. Confirm the session token is not readable by browser JavaScript. |
| An application user edits or deletes audit rows. | Audit writes are chained with SHA-256 hashes and serialized with a transaction advisory lock. The initial migration installs database triggers rejecting UPDATE and DELETE on `AuditEvent`. Audit-reading routes allow only the document owner or an admin. | Exercise login, upload, share, revoke, view, and download; confirm one corresponding entry each. Run `npm run audit:verify`. Attempt an UPDATE/DELETE in a controlled database test and confirm the trigger rejects it. |

## Test evidence and remaining verification

`tests/policy.test.ts` contains unit tests for unauthorised access, VIEW versus DOWNLOAD, owner/admin management, and pending uploads. These test the policy helpers; they do **not** by themselves prove the deployed API behavior or the hard gates.

The deployed application previously returned database prepared-statement errors in Vercel runtime logs. After changing the pooler configuration, rerun the two-account checks above against the latest Ready deployment before claiming G1-G5 are verified. Record actual pass/fail results rather than treating a successful build as a security test.

Relevant implementation: `lib/policy.ts`, `lib/auth.ts`, `lib/audit.ts`, `lib/storage-server.ts`, `app/api/documents/`, and `prisma/migrations/20261207213000_init/migration.sql`.

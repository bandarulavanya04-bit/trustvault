# TrustVault

A Next.js, Prisma, and PostgreSQL secure document-sharing application.

## Setup

```bash
copy .env.example .env
docker compose up -d db
npm install
npm run prisma:generate
npm run prisma:migrate
npm run db:seed
npm run dev
```

Full Docker stack:

```bash
docker compose up --build
```

Demo password: `Demo-Password-123!`

## Commands

- `npm run dev` - local development server
- `npm run build` - production build
- `npm run prisma:migrate` - deploy migrations
- `npm run db:seed` - seed demo users
- `npm test` - run automated tests
- `npm run audit:verify` - verify the audit hash chain

## API

- `POST /api/auth/signup` - `{"email","password"}`
- `POST /api/auth/login` - `{"email","password"}`
- `POST /api/auth/logout`
- `POST /api/documents` - multipart file and optional displayName
- `GET /api/documents/owned`
- `GET /api/documents/shared`
- `GET /api/documents/:id`
- `GET /api/documents/:id/view`
- `GET /api/documents/:id/download`
- `POST /api/documents/:id/shares` - `{"recipientEmail","permission"}`
- `DELETE /api/documents/:id/shares/:recipientId`
- `DELETE /api/documents/:id`
- `GET /api/documents/:id/audit`
- `GET /api/admin/audit`

## Security architecture

Opaque random session tokens are stored only as SHA-256 hashes. Passwords use bcrypt cost 12. Cookie state changes validate same-origin requests. Upload bytes are stored outside public assets under server-generated random keys. The server rechecks owner, admin, and active grant state for every metadata/view/download request.

Share, revoke, delete, and audit writes use transactions. Audit entries use canonical JSON fields and a SHA-256 chain. A PostgreSQL advisory lock serializes chain writes. A database trigger rejects UPDATE and DELETE on `AuditEvent`.

Database hash-chain verification detects database edits by ordinary roles and does not claim resistance to a full database administrator rewriting the entire database.

Already delivered bytes cannot be revoked from a recipient's device. Revocation only applies to future application requests.

## Threat model

- **IDOR/BOLA:** IDs are opaque but not authorization; centralized policy functions check each request.
- **Stale links:** metadata and file routes re-query active owner/grant state.
- **Session theft:** HttpOnly, Secure in production, SameSite=Lax, expiration, and token hashing.
- **CSRF:** same-origin validation for cookie-authenticated mutations.
- **Path traversal:** random storage keys and private file directory.
- **Unsafe rendering:** view allows only PDF/text/PNG/JPEG inline; downloads use attachment/octet-stream.
- **Audit tampering:** append-only trigger and verification command.
- **Race conditions:** transaction advisory lock serializes audited writes.
- **Storage exposure:** private proxy only after authorization; no public URLs or storage keys.

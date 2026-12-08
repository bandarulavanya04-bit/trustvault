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

Before running locally, replace the Supabase placeholders in `.env`. The app uses a private Supabase Storage bucket for document files; the bucket is created automatically on the first upload.

Run the app and database with Docker:

```bash
docker compose up --build
```

## Free deployment on Vercel and Supabase

1. Create a Supabase project on the Free plan. In **Connect**, copy the Transaction pooler URL for `DATABASE_URL` and the Session pooler URL for `DIRECT_URL`. Add `pgbouncer=true&connection_limit=1` to the transaction URL query (use `&` if it already has a query).
2. From Supabase **Project Settings > API Keys**, copy the project URL, the public/anon key, and the secret/service-role key.
3. Import this GitHub repository into a Vercel Hobby project.
4. Add these environment variables to Vercel:
   - `DATABASE_URL`
   - `DIRECT_URL`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Deploy. The `vercel-build` command runs Prisma migrations. The private document bucket is created on the first upload.
6. Open the deployed URL and create an account.

Do not put the Supabase service-role key in a `NEXT_PUBLIC_` variable or share it in chat. Vercel Hobby and Supabase Free do not require a paid plan. If either service asks for payment details during setup, stop rather than entering them.

Free-tier limits apply: Supabase provides up to 500 MB of database space and 1 GB of file storage, and may pause projects after a week without activity. Free plans have limited backups and availability, so do not use this deployment for important or highly sensitive documents.

The local seed script creates demo accounts with the password `Demo-Password-123!`. Use it for local testing only; do not run the seed script on a public production deployment.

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

See [THREATS.md](./THREATS.md) for the threat model and verification plan, and [PROMPTS.md](./PROMPTS.md) for the AI prompt log.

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

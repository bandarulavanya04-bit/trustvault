# AI prompt log

This log was reconstructed on 2026-12-08 from the actual conversation and GitHub commit history. I did not keep this file from the beginning of development. The commit links below point to related real commits; they are not claims that each operational troubleshooting conversation created a separate code commit.

## 2026-12-07 — Initial TrustVault build

- **What I asked:** “Create this project,” with the TrustVault requirements.
- **What the AI produced:** The initial app structure for accounts, document metadata, sharing, server-side access checks, and audit records.
- **What was wrong or incomplete:** The first document-storage approach was local to the app server. That is not durable or appropriate for serverless deployment, and it did not provide the private object-storage setup I needed.
- **What I did instead:** I continued the implementation with private Supabase Storage, signed uploads, pending/finalized upload states, and server-side reads.
- **Related commits:** [Initial TrustVault implementation](https://github.com/bandarulavanya04-bit/trustvault/commit/9d58a4cb7dface8df94747f2ae8cdfd758a6dd53) · [Use private Supabase storage](https://github.com/bandarulavanya04-bit/trustvault/commit/99d60c9aee3b04ee70fb26d84707a70224c731d1)

## 2026-12-07 — Free deployment without a payment method

- **What I asked:** To publish the project directly, for free, without entering payment details.
- **What the AI produced:** A Render deployment configuration.
- **What was wrong:** Render's setup required payment details, which did not meet my constraint. I stopped that deployment path rather than entering payment information.
- **What I did instead:** I switched to Vercel Hobby and Supabase Free and updated the deployment/storage implementation for that stack.
- **Related commits:** [Prepare TrustVault for Render deployment](https://github.com/bandarulavanya04-bit/trustvault/commit/19730a0b8f9dda0f3e772e4194cd7ba5bc83115d) · [Use private Supabase storage](https://github.com/bandarulavanya04-bit/trustvault/commit/99d60c9aee3b04ee70fb26d84707a70224c731d1)

## 2026-12-07 — Private uploads and server-side document access

- **What I asked:** To make the deployed app store confidential uploads privately and keep access checks on the server.
- **What the AI produced:** A Supabase Storage upload flow and server-side view/download handlers that re-check the current owner or grant.
- **What I checked:** A UI-only restriction would not satisfy the requirement. The API handlers and policy functions must deny requests even when a caller changes an ID or calls an endpoint directly.
- **What I did instead:** I kept the checks in the server routes and added policy tests. I documented that those unit tests alone do not prove the deployed API's G1-G4 behavior; the two-account direct-request checks are still required.
- **Related commits:** [Use private Supabase storage](https://github.com/bandarulavanya04-bit/trustvault/commit/99d60c9aee3b04ee70fb26d84707a70224c731d1)

## 2026-12-08 — Audit trail claims and limits

- **What I asked:** Whether the project met the assessment's requirement for a complete, append-only, tamper-evident audit trail.
- **What the AI produced:** A review of the audit writer, migration triggers, hash-chain verifier, and API routes.
- **What needed correction:** Calling a hash chain absolutely “tamper-proof” would overstate what it proves. A database administrator with full control could rewrite the database and its chain. Also, the existing policy tests do not test audit completeness or the deployed API.
- **What I did instead:** I describe the property as tamper-evident, document the database-administrator limitation, and include a test procedure for checking action entries and running `npm run audit:verify`. The deployed end-to-end checks still need to be recorded.
- **Related commits:** [Initial TrustVault implementation](https://github.com/bandarulavanya04-bit/trustvault/commit/9d58a4cb7dface8df94747f2ae8cdfd758a6dd53)

## 2026-12-08 — Diagnosing account and upload failures

- **What I asked:** Why sign-up and uploads were failing after deployment.
- **What the AI first got wrong:** It initially interpreted “Unable to create account” as evidence that the email already existed. That was a guess, not a diagnosis. The Vercel runtime logs later showed Prisma errors saying prepared statements already existed or did not exist through the Supabase transaction pooler.
- **What I did instead:** I used the runtime logs, not the generic UI text, to identify the pooler configuration issue; I updated the database connection configuration and rotated the database password after accidentally exposing the old connection string. I still need to confirm the latest deployment works by testing sign-in and uploads again.
- **Related commit:** [Use private Supabase storage](https://github.com/bandarulavanya04-bit/trustvault/commit/99d60c9aee3b04ee70fb26d84707a70224c731d1)

## 2026-12-09 — Making document actions clear

- **What I asked:** Why revoking a recipient's access was not working, and requested clear responses when sharing, uploading, or revoking.
- **What was wrong:** The dashboard asked the owner to provide a raw recipient ID, which is not visible in the normal sharing flow, and ignored the DELETE response. Upload and sharing success were also not clearly confirmed to the user.
- **What I did instead:** I added an owner/admin-authorized endpoint to list current recipients, changed the dashboard to show their email and permission with a revoke button, and added visible success/error messages for sharing, uploading, and revoking. The server-side revoke handler still checks ownership and writes the REVOKE audit event. The live two-account check is still needed to confirm that the recipient's old view/download URLs fail immediately after revocation.
- **Related commits:** [Fix document access revocation flow](https://github.com/bandarulavanya04-bit/trustvault/commit/70bf6f89429c9a8a67758324da6c384be910acf8) · [Show feedback for document actions](https://github.com/bandarulavanya04-bit/trustvault/commit/4553994fa8a3b167aa324bb99a47075f9a6e4f45)

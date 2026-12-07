CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');
CREATE TYPE "DocumentStatus" AS ENUM ('ACTIVE', 'DELETED');
CREATE TYPE "Permission" AS ENUM ('VIEW', 'DOWNLOAD');
CREATE TYPE "AuditAction" AS ENUM ('LOGIN', 'UPLOAD', 'SHARE', 'REVOKE', 'VIEW', 'DOWNLOAD', 'DELETE');

CREATE TABLE "User" ("id" TEXT PRIMARY KEY, "email" TEXT NOT NULL UNIQUE, "passwordHash" TEXT NOT NULL, "role" "Role" NOT NULL DEFAULT 'USER', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE "Session" ("id" TEXT PRIMARY KEY, "tokenHash" TEXT NOT NULL UNIQUE, "userId" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE TABLE "Document" ("id" TEXT PRIMARY KEY, "ownerId" TEXT NOT NULL, "originalName" TEXT NOT NULL, "displayName" TEXT NOT NULL, "mimeType" TEXT NOT NULL, "size" INTEGER NOT NULL, "storageKey" TEXT NOT NULL UNIQUE, "checksum" TEXT, "status" "DocumentStatus" NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Document_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE TABLE "AccessGrant" ("id" TEXT PRIMARY KEY, "documentId" TEXT NOT NULL, "recipientId" TEXT NOT NULL, "permission" "Permission" NOT NULL, "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "AccessGrant_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE, CONSTRAINT "AccessGrant_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE, CONSTRAINT "AccessGrant_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, CONSTRAINT "AccessGrant_documentId_recipientId_key" UNIQUE ("documentId","recipientId"));
CREATE TABLE "AuditEvent" ("id" TEXT PRIMARY KEY, "actorId" TEXT NOT NULL, "action" "AuditAction" NOT NULL, "documentId" TEXT, "targetUserId" TEXT, "permission" "Permission", "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "requestId" TEXT NOT NULL, "ipAddress" TEXT, "userAgent" TEXT, "previousHash" TEXT NOT NULL, "entryHash" TEXT NOT NULL, CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, CONSTRAINT "AuditEvent_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, CONSTRAINT "AuditEvent_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE TABLE "AuditChainHead" ("id" INTEGER PRIMARY KEY DEFAULT 1, "previousHash" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL);

CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX "Document_ownerId_idx" ON "Document"("ownerId");
CREATE INDEX "Document_status_idx" ON "Document"("status");
CREATE INDEX "AccessGrant_recipientId_idx" ON "AccessGrant"("recipientId");
CREATE INDEX "AccessGrant_documentId_idx" ON "AccessGrant"("documentId");
CREATE INDEX "AuditEvent_documentId_idx" ON "AuditEvent"("documentId");
CREATE INDEX "AuditEvent_actorId_idx" ON "AuditEvent"("actorId");
CREATE INDEX "AuditEvent_occurredAt_idx" ON "AuditEvent"("occurredAt");

CREATE OR REPLACE FUNCTION reject_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit events are append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_no_update BEFORE UPDATE ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER audit_no_delete BEFORE DELETE ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();

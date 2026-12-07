import crypto from "crypto";
import type { AuditAction, Permission, Prisma } from "@prisma/client";

export function canonicalAuditFields(input: {
  id: string;
  actorId: string;
  action: AuditAction;
  documentId: string | null;
  targetUserId: string | null;
  permission: Permission | null;
  occurredAt: Date;
  requestId: string;
  ipAddress: string | null;
  userAgent: string | null;
  previousHash: string;
}) {
  return JSON.stringify({
    id: input.id,
    actorId: input.actorId,
    action: input.action,
    documentId: input.documentId,
    targetUserId: input.targetUserId,
    permission: input.permission,
    occurredAt: input.occurredAt.toISOString(),
    requestId: input.requestId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    previousHash: input.previousHash,
  });
}

export async function appendAudit(
  tx: Prisma.TransactionClient,
  input: {
    actorId: string;
    action: AuditAction;
    documentId?: string;
    targetUserId?: string;
    permission?: Permission;
    requestId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(73155291)`;
  const head = await tx.auditChainHead.findUnique({ where: { id: 1 } });
  const previousHash = head?.previousHash ?? "GENESIS";
  const occurredAt = new Date();
  const id = crypto.randomUUID();
  const fields = {
    id,
    actorId: input.actorId,
    action: input.action,
    documentId: input.documentId ?? null,
    targetUserId: input.targetUserId ?? null,
    permission: input.permission ?? null,
    occurredAt,
    requestId: input.requestId,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    previousHash,
  };
  const entryHash = crypto.createHash("sha256").update(canonicalAuditFields(fields)).digest("hex");
  await tx.auditEvent.create({
    data: { ...fields, entryHash, documentId: input.documentId, targetUserId: input.targetUserId, permission: input.permission },
  });
  await tx.auditChainHead.upsert({
    where: { id: 1 },
    update: { previousHash: entryHash },
    create: { id: 1, previousHash: entryHash },
  });
  return entryHash;
}

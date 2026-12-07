import { NextRequest } from "next/server";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requestMetadata } from "@/lib/auth";
import { appendAudit } from "@/lib/audit";
import { canManage, canReadMetadata } from "@/lib/policy";
import { forbidden, json, notFound, validateStateRequest } from "@/lib/http";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.status !== "ACTIVE") return notFound();
  const grant = await prisma.accessGrant.findUnique({ where: { documentId_recipientId: { documentId: id, recipientId: user.id } } });
  if (!canReadMetadata(user, document, grant)) return notFound();
  return json({
    id: document.id,
    displayName: document.displayName,
    mimeType: document.mimeType,
    size: document.size,
    owner: document.ownerId === user.id,
    permission: document.ownerId === user.id || user.role === "ADMIN" ? "OWNER" : grant?.permission,
  });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.status !== "ACTIVE") return notFound();
  if (!canManage(user, document)) return forbidden();
  const meta = await requestMetadata();
  await prisma.$transaction(async (tx) => {
    await tx.document.update({ where: { id }, data: { status: "DELETED" } });
    await appendAudit(tx, { actorId: user.id, action: "DELETE", documentId: id, requestId: meta.requestId, ipAddress: meta.ipAddress, userAgent: meta.userAgent });
  });
  await fs.unlink(path.join(path.resolve(process.env.STORAGE_DIR || "./private-files"), document.storageKey)).catch(() => undefined);
  return json({ ok: true });
}

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requestMetadata } from "@/lib/auth";
import { appendAudit } from "@/lib/audit";
import { canManage } from "@/lib/policy";
import { forbidden, json, notFound, validateStateRequest } from "@/lib/http";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string; recipientId: string }> }) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const { id, recipientId } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.status !== "ACTIVE") return notFound();
  if (!canManage(user, document)) return forbidden();
  const grant = await prisma.accessGrant.findUnique({
    where: { documentId_recipientId: { documentId: id, recipientId } },
  });
  if (!grant) return json({ ok: true });
  const meta = await requestMetadata();
  await prisma.$transaction(async (tx) => {
    await tx.accessGrant.delete({ where: { id: grant.id } });
    await appendAudit(tx, {
      actorId: user.id,
      action: "REVOKE",
      documentId: id,
      targetUserId: recipientId,
      permission: grant.permission,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  });
  return json({ ok: true });
}

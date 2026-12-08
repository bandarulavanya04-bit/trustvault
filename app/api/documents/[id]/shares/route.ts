import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, normalizeEmail, requestMetadata } from "@/lib/auth";
import { appendAudit } from "@/lib/audit";
import { canManage } from "@/lib/policy";
import { forbidden, json, notFound, validateStateRequest } from "@/lib/http";

const schema = z.object({
  recipientEmail: z.string().email().max(254),
  permission: z.enum(["VIEW", "DOWNLOAD"]),
});

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.status !== "ACTIVE") return notFound();
  if (!canManage(user, document)) return forbidden();

  const grants = await prisma.accessGrant.findMany({
    where: { documentId: id },
    select: {
      recipientId: true,
      permission: true,
      recipient: { select: { email: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return json(grants.map((grant) => ({
    recipientId: grant.recipientId,
    email: grant.recipient.email,
    permission: grant.permission,
  })));
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return json({ error: "Invalid share request" }, 400);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.status !== "ACTIVE") return notFound();
  if (!canManage(user, document)) return forbidden();
  const recipient = await prisma.user.findUnique({ where: { email: normalizeEmail(parsed.data.recipientEmail) } });
  if (!recipient) return json({ error: "Recipient could not be found" }, 404);
  if (recipient.id === document.ownerId) return json({ error: "Cannot grant access to the owner" }, 400);
  const meta = await requestMetadata();
  const grant = await prisma.$transaction(async (tx) => {
    const result = await tx.accessGrant.upsert({
      where: { documentId_recipientId: { documentId: id, recipientId: recipient.id } },
      update: { permission: parsed.data.permission, createdById: user.id },
      create: { documentId: id, recipientId: recipient.id, permission: parsed.data.permission, createdById: user.id },
    });
    await appendAudit(tx, {
      actorId: user.id,
      action: "SHARE",
      documentId: id,
      targetUserId: recipient.id,
      permission: parsed.data.permission,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return result;
  });
  return json({ id: grant.id, recipientId: recipient.id, permission: grant.permission });
}

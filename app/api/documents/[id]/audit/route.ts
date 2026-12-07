import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canReadAudit } from "@/lib/policy";
import { json, notFound } from "@/lib/http";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document) return notFound();
  if (!canReadAudit(user, document)) return notFound();
  const events = await prisma.auditEvent.findMany({
    where: { documentId: id },
    orderBy: { occurredAt: "asc" },
  });
  return json(events);
}

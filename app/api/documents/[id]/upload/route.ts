import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { json, notFound, validateStateRequest } from "@/lib/http";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.ownerId !== user.id) return notFound();
  if (document.status === "CANCELLED") return json({ ok: true });
  if (document.status !== "PENDING") {
    return json({ error: "Upload is already complete" }, 409);
  }

  await prisma.document.updateMany({
    where: { id, ownerId: user.id, status: "PENDING" },
    data: { status: "CANCELLED" },
  });
  return json({ ok: true });
}

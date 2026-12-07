import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { json } from "@/lib/http";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.role !== "ADMIN") return json({ error: "Forbidden" }, 403);
  return json(await prisma.auditEvent.findMany({ orderBy: { occurredAt: "asc" } }));
}

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { json } from "@/lib/http";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const documents = await prisma.document.findMany({
    where: { ownerId: user.id, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
  return json(documents.map((d) => ({
    id: d.id, displayName: d.displayName, mimeType: d.mimeType, size: d.size, createdAt: d.createdAt,
  })));
}

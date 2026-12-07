import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { json } from "@/lib/http";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const grants = await prisma.accessGrant.findMany({
    where: { recipientId: user.id, document: { status: "ACTIVE" } },
    include: { document: true },
  });
  return json(grants.map((g) => ({
    id: g.document.id,
    displayName: g.document.displayName,
    mimeType: g.document.mimeType,
    size: g.document.size,
    permission: g.permission,
  })));
}

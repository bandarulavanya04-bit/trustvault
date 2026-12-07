import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requestMetadata } from "@/lib/auth";
import { appendAudit } from "@/lib/audit";
import { canDownload } from "@/lib/policy";
import { json, notFound } from "@/lib/http";

function safeFilename(name: string) {
  return name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
}

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.status !== "ACTIVE") return notFound();
  const grant = await prisma.accessGrant.findUnique({ where: { documentId_recipientId: { documentId: id, recipientId: user.id } } });
  if (!canDownload(user, document, grant)) return notFound();
  let bytes: Buffer;
  try {
    bytes = await fs.readFile(path.join(path.resolve(process.env.STORAGE_DIR || "./private-files"), document.storageKey));
  } catch {
    return json({ error: "Document unavailable" }, 404);
  }
  const meta = await requestMetadata();
  await prisma.$transaction(async (tx) => appendAudit(tx, {
    actorId: user.id,
    action: "DOWNLOAD",
    documentId: id,
    requestId: meta.requestId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  }));
  const response = new NextResponse(new Uint8Array(bytes), { status: 200 });
  response.headers.set("Content-Type", "application/octet-stream");
  response.headers.set("Content-Disposition", `attachment; filename="${safeFilename(document.displayName)}"`);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Cache-Control", "private, no-store, no-cache, max-age=0");
  return response;
}

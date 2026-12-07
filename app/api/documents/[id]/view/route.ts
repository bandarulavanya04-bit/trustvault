import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requestMetadata } from "@/lib/auth";
import { appendAudit } from "@/lib/audit";
import { canView } from "@/lib/policy";
import { json, notFound } from "@/lib/http";
import { readStoredDocument } from "@/lib/storage-server";

function contentDisposition(name: string, inline: boolean) {
  const ascii = name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"`;
}

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.status !== "ACTIVE") return notFound();
  const grant = await prisma.accessGrant.findUnique({ where: { documentId_recipientId: { documentId: id, recipientId: user.id } } });
  if (!canView(user, document, grant)) return notFound();
  let bytes: Buffer;
  try {
    bytes = (await readStoredDocument(document.storageKey)).bytes;
  } catch (error) {
    console.error("Unable to read document for viewing", error);
    return json({ error: "Document storage is unavailable" }, 503);
  }
  const meta = await requestMetadata();
  await prisma.$transaction(async (tx) => appendAudit(tx, {
    actorId: user.id,
    action: "VIEW",
    documentId: id,
    requestId: meta.requestId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  }));
  const inlineSafe = new Set(["application/pdf", "text/plain", "image/png", "image/jpeg"]);
  const response = new NextResponse(new Uint8Array(bytes), { status: 200 });
  response.headers.set("Content-Type", inlineSafe.has(document.mimeType) ? document.mimeType : "application/octet-stream");
  response.headers.set("Content-Disposition", contentDisposition(document.displayName, inlineSafe.has(document.mimeType)));
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Cache-Control", "private, no-store, no-cache, max-age=0");
  return response;
}

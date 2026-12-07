import crypto from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requestMetadata } from "@/lib/auth";
import { appendAudit } from "@/lib/audit";
import { json, notFound, validateStateRequest } from "@/lib/http";
import { readStoredDocument } from "@/lib/storage-server";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const document = await prisma.document.findUnique({ where: { id } });
  if (!document || document.ownerId !== user.id || document.status !== "PENDING") return notFound();

  let storedDocument: Awaited<ReturnType<typeof readStoredDocument>>;
  try {
    storedDocument = await readStoredDocument(document.storageKey);
  } catch (error) {
    console.error("Unable to verify uploaded document", error);
    return json({ error: "Unable to verify the uploaded document. Please retry." }, 503);
  }

  const uploadedType = storedDocument.contentType.split(";")[0].trim().toLowerCase();
  if (storedDocument.bytes.length !== document.size || uploadedType !== document.mimeType) {
    await prisma.document.updateMany({
      where: { id, ownerId: user.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    return json({ error: "Uploaded file does not match the selected file details" }, 400);
  }

  const checksum = crypto.createHash("sha256").update(storedDocument.bytes).digest("hex");
  const meta = await requestMetadata();
  const completed = await prisma.$transaction(async (tx) => {
    const result = await tx.document.updateMany({
      where: { id, ownerId: user.id, status: "PENDING" },
      data: { status: "ACTIVE", checksum },
    });
    if (result.count !== 1) return null;
    const activeDocument = await tx.document.findUniqueOrThrow({ where: { id } });
    await appendAudit(tx, {
      actorId: user.id,
      action: "UPLOAD",
      documentId: activeDocument.id,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return activeDocument;
  });

  if (!completed) return json({ error: "Upload is no longer available" }, 409);
  return json({
    id: completed.id,
    displayName: completed.displayName,
    mimeType: completed.mimeType,
    size: completed.size,
    createdAt: completed.createdAt,
  });
}

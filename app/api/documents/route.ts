import { NextRequest } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { json, validateStateRequest } from "@/lib/http";
import { ALLOWED_DOCUMENT_TYPES, MAX_DOCUMENT_SIZE } from "@/lib/storage-config";
import {
  createDocumentUploadUrl,
  ensureDocumentsBucket,
  removeStoredDocument,
} from "@/lib/storage-server";

const uploadSchema = z.object({
  originalName: z.string().trim().min(1).max(255),
  displayName: z.string().trim().max(180).optional(),
  mimeType: z.enum(ALLOWED_DOCUMENT_TYPES),
  size: z.number().int().positive().max(MAX_DOCUMENT_SIZE),
});

const uploadUrlLifetimeMs = 2 * 60 * 60 * 1000;
const maxPendingUploads = 3;

export async function POST(request: NextRequest) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const body = await request.json().catch(() => null);
  const parsed = uploadSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid document upload details" }, 400);

  const expiresBefore = new Date(Date.now() - uploadUrlLifetimeMs);
  try {
    await ensureDocumentsBucket();
    const expiredUploads = await prisma.document.findMany({
      where: {
        ownerId: user.id,
        status: { in: ["PENDING", "CANCELLED"] },
        createdAt: { lt: expiresBefore },
      },
      select: { id: true, storageKey: true },
    });
    for (const upload of expiredUploads) {
      await removeStoredDocument(upload.storageKey);
      await prisma.document.deleteMany({
        where: { id: upload.id, status: { in: ["PENDING", "CANCELLED"] } },
      });
    }
  } catch (error) {
    console.error("Unable to prepare private document storage", error);
    return json({ error: "Private document storage is unavailable" }, 503);
  }

  const recentPendingUploads = await prisma.document.count({
    where: {
      ownerId: user.id,
      status: { in: ["PENDING", "CANCELLED"] },
      createdAt: { gte: expiresBefore },
    },
  });
  if (recentPendingUploads >= maxPendingUploads) {
    return json({ error: "Too many unfinished uploads. Try again after two hours." }, 429);
  }

  const { originalName, mimeType, size } = parsed.data;
  const displayName = parsed.data.displayName || originalName;
  const storageKey = `${user.id}/${crypto.randomUUID()}`;
  let documentId: string | null = null;
  try {
    const document = await prisma.document.create({
      data: {
        ownerId: user.id,
        originalName,
        displayName,
        mimeType,
        size,
        storageKey,
        status: "PENDING",
      },
    });
    documentId = document.id;
    const signedUpload = await createDocumentUploadUrl(storageKey);
    return json({ id: document.id, storageKey: signedUpload.path, token: signedUpload.token }, 201);
  } catch (error) {
    console.error("Unable to create signed document upload URL", error);
    if (documentId) {
      try {
        await prisma.document.delete({ where: { id: documentId } });
      } catch (cleanupError) {
        console.error("Unable to remove pending document upload", cleanupError);
      }
    }
    return json({ error: "Unable to prepare private document upload" }, 503);
  }
}

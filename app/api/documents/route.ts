import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requestMetadata } from "@/lib/auth";
import { appendAudit } from "@/lib/audit";
import { json, validateStateRequest } from "@/lib/http";

const allowed = new Set(["application/pdf", "text/plain", "image/png", "image/jpeg"]);
const schema = z.object({ displayName: z.string().trim().min(1).max(180).optional() });

export async function POST(request: NextRequest) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "File is required" }, 400);
  if (file.size > 20 * 1024 * 1024) return json({ error: "File exceeds 20 MB" }, 413);
  if (!allowed.has(file.type)) return json({ error: "Unsupported file type" }, 415);
  const displayName = schema.safeParse({ displayName: form.get("displayName") || undefined }).success
    ? String(form.get("displayName") || file.name).slice(0, 180)
    : file.name.slice(0, 180);
  const bytes = Buffer.from(await file.arrayBuffer());
  const checksum = crypto.createHash("sha256").update(bytes).digest("hex");
  const storageKey = `${crypto.randomUUID()}-${crypto.randomBytes(8).toString("hex")}`;
  const storageDir = path.resolve(process.env.STORAGE_DIR || "./private-files");
  const storagePath = path.join(storageDir, storageKey);
  await fs.mkdir(storageDir, { recursive: true, mode: 0o700 });
  try {
    await fs.writeFile(storagePath, bytes, { mode: 0o600, flag: "wx" });
  } catch {
    return json({ error: "Unable to store file" }, 500);
  }
  try {
    const meta = await requestMetadata();
    const document = await prisma.$transaction(async (tx) => {
      const created = await tx.document.create({
        data: {
          ownerId: user.id,
          originalName: file.name.slice(0, 255),
          displayName,
          mimeType: file.type,
          size: file.size,
          storageKey,
          checksum,
        },
      });
      await appendAudit(tx, {
        actorId: user.id,
        action: "UPLOAD",
        documentId: created.id,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return created;
    });
    return json({ id: document.id, displayName: document.displayName, mimeType: document.mimeType, size: document.size, createdAt: document.createdAt }, 201);
  } catch {
    await fs.unlink(storagePath).catch(() => undefined);
    return json({ error: "Unable to upload document" }, 500);
  }
}

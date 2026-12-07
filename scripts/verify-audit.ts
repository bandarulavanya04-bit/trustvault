import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const events = await prisma.auditEvent.findMany({ orderBy: { occurredAt: "asc" } });
  let previous = "GENESIS";
  for (const event of events) {
    const canonical = JSON.stringify({
      id: event.id,
      actorId: event.actorId,
      action: event.action,
      documentId: event.documentId,
      targetUserId: event.targetUserId,
      permission: event.permission,
      occurredAt: event.occurredAt.toISOString(),
      requestId: event.requestId,
      ipAddress: event.ipAddress,
      userAgent: event.userAgent,
      previousHash: event.previousHash,
    });
    const expected = crypto.createHash("sha256").update(canonical).digest("hex");
    if (event.previousHash !== previous || event.entryHash !== expected) {
      console.error(`INVALID audit entry: ${event.id}`);
      process.exitCode = 1;
      return;
    }
    previous = event.entryHash;
  }
  console.log(`Audit chain valid: ${events.length} entries`);
}

main().finally(() => prisma.$disconnect());

import { describe, expect, it } from "vitest";
import { canDownload, canReadMetadata, canView, canManage } from "../lib/policy";
import type { User, Document, AccessGrant } from "@prisma/client";

const user = (id: string, role: "USER" | "ADMIN" = "USER") => ({ id, role } as User);
const document = (ownerId: string, status: "ACTIVE" | "PENDING" = "ACTIVE") =>
  ({ id: "doc", ownerId, status } as Document);
const grant = (recipientId: string, permission: "VIEW" | "DOWNLOAD") =>
  ({ documentId: "doc", recipientId, permission } as AccessGrant);

describe("document authorization", () => {
  it("denies unauthorized metadata, view and download", () => {
    const actor = user("b");
    const doc = document("a");
    expect(canReadMetadata(actor, doc)).toBe(false);
    expect(canView(actor, doc)).toBe(false);
    expect(canDownload(actor, doc)).toBe(false);
  });

  it("VIEW can view but cannot download", () => {
    const actor = user("b");
    const doc = document("a");
    const viewGrant = grant("b", "VIEW");
    expect(canView(actor, doc, viewGrant)).toBe(true);
    expect(canDownload(actor, doc, viewGrant)).toBe(false);
  });

  it("DOWNLOAD can view and download", () => {
    const actor = user("b");
    const doc = document("a");
    const downloadGrant = grant("b", "DOWNLOAD");
    expect(canView(actor, doc, downloadGrant)).toBe(true);
    expect(canDownload(actor, doc, downloadGrant)).toBe(true);
  });

  it("only owner or admin can manage", () => {
    expect(canManage(user("a"), document("a"))).toBe(true);
    expect(canManage(user("admin", "ADMIN"), document("a"))).toBe(true);
    expect(canManage(user("b"), document("a"))).toBe(false);
  });

  it("keeps pending uploads hidden and unmanageable until finalized", () => {
    const owner = user("a");
    const pending = document("a", "PENDING");
    expect(canReadMetadata(owner, pending)).toBe(false);
    expect(canView(owner, pending)).toBe(false);
    expect(canDownload(owner, pending)).toBe(false);
    expect(canManage(owner, pending)).toBe(false);
  });
});

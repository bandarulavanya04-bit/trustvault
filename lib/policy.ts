import type { Document, AccessGrant, User } from "@prisma/client";

export type PolicyDocument = Document & { grants?: AccessGrant[] };

export function isAdmin(user: User) {
  return user.role === "ADMIN";
}

export function canReadMetadata(actor: User, document: PolicyDocument, grant?: AccessGrant | null) {
  return document.status === "ACTIVE" && (isAdmin(actor) || document.ownerId === actor.id || grant?.recipientId === actor.id);
}

export function canView(actor: User, document: PolicyDocument, grant?: AccessGrant | null) {
  return document.status === "ACTIVE" && (isAdmin(actor) || document.ownerId === actor.id || grant?.permission === "VIEW" || grant?.permission === "DOWNLOAD");
}

export function canDownload(actor: User, document: PolicyDocument, grant?: AccessGrant | null) {
  return document.status === "ACTIVE" && (isAdmin(actor) || document.ownerId === actor.id || grant?.permission === "DOWNLOAD");
}

export function canManage(actor: User, document: PolicyDocument) {
  return document.status === "ACTIVE" && (isAdmin(actor) || document.ownerId === actor.id);
}

export function canReadAudit(actor: User, document: PolicyDocument) {
  return isAdmin(actor) || document.ownerId === actor.id;
}

export const DOCUMENTS_BUCKET = "trustvault-documents";
export const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;
export const ALLOWED_DOCUMENT_TYPES = [
  "application/pdf",
  "text/plain",
  "image/png",
  "image/jpeg",
] as const;

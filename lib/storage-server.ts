import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  ALLOWED_DOCUMENT_TYPES,
  DOCUMENTS_BUCKET,
  MAX_DOCUMENT_SIZE,
} from "@/lib/storage-config";

let client: SupabaseClient | undefined;

function getStorageClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Supabase storage is not configured.");
  client ??= createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}

function validateBucket(bucket: {
  public: boolean;
  file_size_limit?: number;
  allowed_mime_types?: string[];
}) {
  const allowedTypes = [...(bucket.allowed_mime_types ?? [])].sort();
  const expectedTypes = [...ALLOWED_DOCUMENT_TYPES].sort();
  if (
    bucket.public ||
    bucket.file_size_limit !== MAX_DOCUMENT_SIZE ||
    allowedTypes.length !== expectedTypes.length ||
    allowedTypes.some((type, index) => type !== expectedTypes[index])
  ) {
    throw new Error("The document bucket must be private and use TrustVault upload limits.");
  }
}

export async function ensureDocumentsBucket() {
  const storage = getStorageClient().storage;
  const current = await storage.getBucket(DOCUMENTS_BUCKET);
  if (current.data) {
    validateBucket(current.data);
    return;
  }

  const created = await storage.createBucket(DOCUMENTS_BUCKET, {
    public: false,
    fileSizeLimit: MAX_DOCUMENT_SIZE,
    allowedMimeTypes: [...ALLOWED_DOCUMENT_TYPES],
  });
  if (!created.error) return;

  const afterRace = await storage.getBucket(DOCUMENTS_BUCKET);
  if (afterRace.data) {
    validateBucket(afterRace.data);
    return;
  }

  console.error("Unable to initialize Supabase document storage", {
    lookupError: current.error?.message,
    createError: created.error.message,
    retryError: afterRace.error?.message,
  });
  throw new Error("Unable to initialize private document storage.");
}

export async function createDocumentUploadUrl(storageKey: string) {
  const { data, error } = await getStorageClient()
    .storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUploadUrl(storageKey);
  if (error) {
    console.error("Supabase signed upload URL creation failed", error.message);
    throw new Error("Unable to create a secure document upload URL.");
  }
  return data;
}

export async function readStoredDocument(storageKey: string) {
  const { data, error } = await getStorageClient()
    .storage
    .from(DOCUMENTS_BUCKET)
    .download(storageKey);
  if (error) {
    console.error("Supabase document download failed", error.message);
    throw new Error("Unable to read the document from private storage.");
  }
  if (!data) throw new Error("Supabase returned no document content.");
  return {
    bytes: Buffer.from(await data.arrayBuffer()),
    contentType: data.type,
  };
}

export async function removeStoredDocument(storageKey: string) {
  const { error } = await getStorageClient()
    .storage
    .from(DOCUMENTS_BUCKET)
    .remove([storageKey]);
  if (error) {
    console.error("Supabase document removal failed", error.message);
    throw new Error("Unable to remove the document from private storage.");
  }
}

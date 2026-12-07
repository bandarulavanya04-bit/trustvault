import { NextRequest, NextResponse } from "next/server";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function notFound() {
  return json({ error: "Document not found" }, 404);
}

export function forbidden() {
  return json({ error: "Forbidden" }, 403);
}

export function validateStateRequest(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

import { NextRequest } from "next/server";
import { destroyCurrentSession, SESSION_COOKIE } from "@/lib/auth";
import { json, validateStateRequest } from "@/lib/http";

export async function POST(request: NextRequest) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  await destroyCurrentSession();
  const response = json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return response;
}

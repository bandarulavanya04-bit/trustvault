import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { appendAudit } from "@/lib/audit";
import { createSession, normalizeEmail, requestMetadata, verifyPassword, SESSION_COOKIE } from "@/lib/auth";
import { json, validateStateRequest } from "@/lib/http";

const schema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

export async function POST(request: NextRequest) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return json({ error: "Invalid email or password" }, 401);
  const email = normalizeEmail(parsed.data.email);
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    const valid = user ? await verifyPassword(parsed.data.password, user.passwordHash) : false;
    if (!valid || !user) return json({ error: "Invalid email or password" }, 401);
    const meta = await requestMetadata();
    const token = await createSession(user.id);
    await prisma.$transaction(async (tx) => {
      await appendAudit(tx, { actorId: user.id, action: "LOGIN", requestId: meta.requestId, ipAddress: meta.ipAddress, userAgent: meta.userAgent });
    });
    const response = json({ user: { id: user.id, email: user.email, role: user.role } });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 12 * 60 * 60,
    });
    return response;
  } catch (error) {
    console.error("Login request failed", error);
    return json({ error: "Sign-in is unavailable. Check that the database is running, then try again." }, 503);
  }
}

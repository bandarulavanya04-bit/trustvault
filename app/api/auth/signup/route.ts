import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, hashPassword, normalizeEmail, SESSION_COOKIE } from "@/lib/auth";
import { json, validateStateRequest } from "@/lib/http";

const schema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(12).max(128),
});

export async function POST(request: NextRequest) {
  if (!validateStateRequest(request)) return json({ error: "Invalid request" }, 403);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return json({ error: "Invalid email or password" }, 400);
  const email = normalizeEmail(parsed.data.email);
  try {
    if (await prisma.user.findUnique({ where: { email } })) {
      return json({ error: "Unable to create account" }, 409);
    }
    const user = await prisma.user.create({
      data: { email, passwordHash: await hashPassword(parsed.data.password) },
    });
    const token = await createSession(user.id);
    const response = json({ user: { id: user.id, email: user.email, role: user.role } }, 201);
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 12 * 60 * 60,
    });
    return response;
  } catch (error) {
    console.error("Signup request failed", error);
    return json({ error: "Sign-up is unavailable. Check that the database is running, then try again." }, 503);
  }
}

import { getCurrentUser } from "@/lib/auth";
import { json } from "@/lib/http";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  return json({ id: user.id, email: user.email, role: user.role });
}

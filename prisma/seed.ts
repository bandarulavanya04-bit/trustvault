import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Demo-Password-123!", 12);
  await prisma.user.upsert({
    where: { email: "admin@trustvault.local" },
    update: {},
    create: { email: "admin@trustvault.local", passwordHash, role: Role.ADMIN },
  });
  await prisma.user.upsert({
    where: { email: "owner@trustvault.local" },
    update: {},
    create: { email: "owner@trustvault.local", passwordHash },
  });
  await prisma.user.upsert({
    where: { email: "recipient@trustvault.local" },
    update: {},
    create: { email: "recipient@trustvault.local", passwordHash },
  });
  console.log("Seeded demo users. Password: Demo-Password-123!");
}

main().finally(() => prisma.$disconnect());

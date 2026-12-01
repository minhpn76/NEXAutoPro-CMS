// `npm run db:seed`: plans, plus the admin from ADMIN_EMAIL / ADMIN_PASSWORD when set.
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { seedPlans } from "../src/lib/seed";
import { hashPassword } from "../src/lib/auth/password";
import { newReferralCode } from "../src/lib/auth/codes";

async function main() {
  await seedPlans(prisma);
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    await prisma.user.upsert({
      where: { email },
      update: { role: "ADMIN" },
      create: {
        email, role: "ADMIN", displayName: "Admin", passwordHash: await hashPassword(password),
        emailVerifiedAt: new Date(), referralCode: newReferralCode(),
      },
    });
    console.log(`admin ready: ${email}`);
  }
}
main().finally(() => prisma.$disconnect());

// Quick script to verify admin login works and check the password hash
import { PrismaClient } from '../src/generated/prisma/client.js';
import { verifyPassword } from '../src/lib/password.js';

const prisma = new PrismaClient();

const email = process.env.ADMIN_BOOTSTRAP_EMAIL ?? 'admin@example.com';
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? '';

const user = await prisma.user.findUnique({
  where: { email: email.toLowerCase() },
  select: { email: true, role: true, isActive: true, passwordHash: true },
});

if (!user) {
  console.log('❌  User not found:', email);
  process.exit(1);
}

console.log('User found:', user.email, '|', user.role, '| active:', user.isActive, '| has hash:', Boolean(user.passwordHash));

if (!user.passwordHash) {
  console.log('❌  No password hash — this is an OAuth-only account');
  process.exit(1);
}

const valid = await verifyPassword(user.passwordHash, password);
console.log(valid ? '✅  Password correct' : `❌  Password incorrect (tried: "${password}")`);

await prisma.$disconnect();

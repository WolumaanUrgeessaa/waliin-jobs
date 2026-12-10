import { env } from '../config/env.js';
import { closePrisma, prisma } from '../lib/prisma.js';
import { hashPassword } from '../lib/password.js';

async function bootstrapAdmin(): Promise<void> {
  await prisma.user.upsert({
    where: { email: env.ADMIN_BOOTSTRAP_EMAIL.toLowerCase() },
    update: { isActive: true, role: 'ADMIN' },
    create: {
      email: env.ADMIN_BOOTSTRAP_EMAIL.toLowerCase(),
      name: 'Administrator',
      role: 'ADMIN',
      isActive: true,
      passwordHash: await hashPassword(env.ADMIN_BOOTSTRAP_PASSWORD),
    },
  });
  console.info('Administrator account bootstrapped.');
}

bootstrapAdmin()
  .catch((error: unknown) => {
    console.error('Administrator bootstrap failed.');
    console.error(error instanceof Error ? error.message : 'Unknown error');
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePrisma();
  });

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { acquireAdminBootstrapLock, readAdminBootstrapConfig } from '../integrations/adminBootstrap';
import { ROLE_PERMISSIONS } from '../config/rbac';

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/(postgres(?:ql)?:\/\/)[^:@/]+(?::[^@/]*)?@/gi, '$1[redacted]@');
}

async function main(): Promise<void> {
  const config = readAdminBootstrapConfig(process.env);
  const passwordHash = await bcrypt.hash(config.password, 12);
  const prisma = new PrismaClient({ datasources: { db: { url: config.databaseUrl } } });

  try {
    await prisma.$transaction(async (transaction) => {
      await acquireAdminBootstrapLock(transaction);

      if (await transaction.user.count() !== 0) {
        throw new Error('Administrator bootstrap is one-time and requires an empty users table.');
      }

      const role = await transaction.role.upsert({
        where: { name: 'SUPER_ADMIN' },
        update: {},
        create: {
          name: 'SUPER_ADMIN',
          description: 'SUPER_ADMIN role for URBAN SENTINEL',
          permissions: ROLE_PERMISSIONS.SUPER_ADMIN,
        },
      });

      await transaction.user.create({
        data: {
          email: config.email,
          passwordHash,
          fullName: config.fullName,
          roleId: role.id,
        },
      });
    });
  } finally {
    await prisma.$disconnect();
  }

  console.log('First SUPER_ADMIN account created. Sign in through /api/v1/auth/login.');
}

main().catch((error: unknown) => {
  console.error(`Administrator bootstrap failed: ${sanitizeError(error)}`);
  process.exitCode = 1;
});

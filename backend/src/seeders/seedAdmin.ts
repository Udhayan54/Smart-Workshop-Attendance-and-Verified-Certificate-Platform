import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { UserModel } from '../modules/users/user.model';
import { ContentModel } from '../modules/support/content.model';
import { getOrCreateSettings } from '../modules/support/settings.model';

const seedAdminSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'SEED_ADMIN_NAME must be at least 2 characters')
    .max(100, 'SEED_ADMIN_NAME must be at most 100 characters'),
  email: z
    .string({ required_error: 'SEED_ADMIN_EMAIL is required' })
    .trim()
    .toLowerCase()
    .email('SEED_ADMIN_EMAIL must be a valid email address')
    .max(254),
  password: z
    .string({ required_error: 'SEED_ADMIN_PASSWORD is required' })
    .min(8, 'SEED_ADMIN_PASSWORD must be at least 8 characters')
    .max(128, 'SEED_ADMIN_PASSWORD must be at most 128 characters')
    .regex(/[A-Za-z]/, 'SEED_ADMIN_PASSWORD must contain at least one letter')
    .regex(/[0-9]/, 'SEED_ADMIN_PASSWORD must contain at least one number'),
});

async function seed(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('seed:admin is a development-only command and cannot run in production');
  }

  const parsed = seedAdminSchema.safeParse({
    name: process.env.SEED_ADMIN_NAME?.trim() || 'Platform Administrator',
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    // Log only validation messages, never the submitted password value.
    const messages = parsed.error.issues.map((i) => i.message).join('; ');
    throw new Error(`Invalid seed admin configuration: ${messages}`);
  }

  const { name: adminName, email: adminEmail, password: adminPassword } = parsed.data;

  await connectDatabase();

  const existingByEmail = await UserModel.findOne({ email: adminEmail });
  if (existingByEmail) {
    logger.info({ email: adminEmail }, 'Account with SEED_ADMIN_EMAIL already exists; skipping creation');
  } else {
    const existingAdmin = await UserModel.findOne({ role: 'Administrator' });
    if (existingAdmin) {
      logger.info(
        { existingAdminEmail: existingAdmin.email },
        'An Administrator account already exists; skipping duplicate creation'
      );
    } else {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      await UserModel.create({
        name: adminName,
        email: adminEmail,
        passwordHash,
        role: 'Administrator',
        status: 'active',
      });
      logger.info({ email: adminEmail }, 'First Administrator account created');
    }
  }

  await getOrCreateSettings();

  await ContentModel.updateOne(
    { key: 'about' },
    {
      $setOnInsert: {
        key: 'about',
        title: 'About Smart Workshop Platform',
        body: 'A platform for discovering workshops, managing attendance, and issuing verifiable certificates.',
        isPublished: true,
      },
    },
    { upsert: true }
  );

  await disconnectDatabase();
}

seed().catch((err) => {
  logger.fatal({ err }, 'Seed script failed');
  process.exit(1);
});

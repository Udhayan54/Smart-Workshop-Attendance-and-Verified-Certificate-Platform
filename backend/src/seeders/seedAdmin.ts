import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { logger } from '../config/logger';
import { UserModel } from '../modules/users/user.model';
import { ContentModel } from '../modules/support/content.model';
import { getOrCreateSettings } from '../modules/support/settings.model';

async function seed(): Promise<void> {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || 'Platform Administrator';

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD environment variables must be set before running seed:admin'
    );
  }

  await connectDatabase();

  const existingAdmin = await UserModel.findOne({ email: adminEmail });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await UserModel.create({
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: 'Administrator',
      status: 'active',
    });
    logger.info({ email: adminEmail }, 'First Administrator account created');
  } else {
    logger.info({ email: adminEmail }, 'Administrator account already exists; skipping creation');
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

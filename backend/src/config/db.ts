import mongoose from 'mongoose';
import { env } from './env';
import { logger } from './logger';

mongoose.set('strictQuery', true);

export interface DbStatus {
  state: 'disconnected' | 'connected' | 'connecting' | 'disconnecting' | 'uninitialized';
  readyState: number;
  databaseName: string | null;
  replicaSet: string | null;
}

const STATE_MAP: Record<number, DbStatus['state']> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
  99: 'uninitialized',
};

export async function connectDatabase(): Promise<void> {
  mongoose.connection.on('error', (err) => {
    logger.error({ err }, 'MongoDB connection error');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  await mongoose.connect(env.MONGODB_URI, {
    maxPoolSize: env.MONGODB_MAX_POOL_SIZE,
    serverSelectionTimeoutMS: 5000,
  });

  const status = await getDatabaseStatus();
  logger.info(
    {
      database: status.databaseName,
      replicaSet: status.replicaSet ?? 'standalone',
    },
    'MongoDB connected successfully'
  );

  if (!status.replicaSet) {
    logger.warn(
      'MongoDB is running as standalone (no replica set detected). Replica-set configuration is required for multi-document transactions in production.'
    );
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected gracefully');
  }
}

export async function getDatabaseStatus(): Promise<DbStatus> {
  const readyState = mongoose.connection.readyState;
  const state = STATE_MAP[readyState] ?? 'uninitialized';

  let replicaSet: string | null = null;
  if (readyState === 1 && mongoose.connection.db) {
    try {
      const hello = await mongoose.connection.db.admin().command({ hello: 1 });
      if (typeof hello.setName === 'string' && hello.setName.length > 0) {
        replicaSet = hello.setName;
      }
    } catch {
      replicaSet = null;
    }
  }

  return {
    state,
    readyState,
    databaseName: mongoose.connection.db?.databaseName ?? null,
    replicaSet,
  };
}

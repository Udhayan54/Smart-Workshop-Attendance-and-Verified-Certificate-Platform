import mongoose, { ClientSession } from 'mongoose';
import { getDatabaseStatus } from '../../config/db';

/**
 * Runs `fn` inside a MongoDB transaction when connected to a replica set.
 * Falls back to direct execution (no session) on standalone local instances
 * so development/unit tests run without failing on transaction support.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const status = await getDatabaseStatus();
  if (!status.replicaSet) {
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

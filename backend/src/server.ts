import { Server } from 'http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { isSwaggerEnabled } from './config/swagger';

let server: Server | null = null;

async function startServer(): Promise<void> {
  try {
    await connectDatabase();

    const app = createApp();
    const listenCallback = () => {
      logger.info(
        {
          port: env.PORT,
          host: env.NODE_ENV === 'development' ? '127.0.0.1' : '0.0.0.0',
          apiPrefix: env.API_PREFIX,
          healthUrl: `http://localhost:${env.PORT}${env.API_PREFIX}/health`,
          ...(isSwaggerEnabled() ? { swaggerUrl: `http://localhost:${env.PORT}/api-docs` } : {}),
        },
        'Smart Workshop backend server is running'
      );
    };
    server =
      env.NODE_ENV === 'development'
        ? app.listen(env.PORT, '127.0.0.1', listenCallback)
        : app.listen(env.PORT, listenCallback);
  } catch (err) {
    logger.fatal({ err }, 'Failed to start server');
    process.exit(1);
  }
}

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutting down server...');

  if (server) {
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
    logger.info('HTTP server closed');
  }

  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

void startServer();

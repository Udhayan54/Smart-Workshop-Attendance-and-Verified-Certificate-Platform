import { Router, Request, Response } from 'express';
import { getDatabaseStatus } from '../../config/db';
import { env } from '../../config/env';
import { sendSuccess } from '../utils/response';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const db = await getDatabaseStatus();
  const isHealthy = db.state === 'connected';
  const statusCode = isHealthy ? 200 : 503;

  sendSuccess(
    res,
    {
      status: isHealthy ? 'healthy' : 'degraded',
      service: 'smart-workshop-backend',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: db,
    },
    isHealthy ? 'Service and database are healthy' : 'Database is not connected',
    statusCode
  );
});

export const healthRouter = router;

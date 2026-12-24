import type { Request, Response } from 'express';
import { checkAiServiceHealth } from '../services/aiClient.js';

export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({
    status: 'ok',
    service: 'echovault-api',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
  });
}

export async function getServicesHealth(_req: Request, res: Response): Promise<void> {
  const aiHealth = await checkAiServiceHealth();
  const overallStatus = aiHealth.status === 'ok' ? 'ok' : 'degraded';

  res.status(200).json({
    status: overallStatus,
    timestamp: new Date().toISOString(),
    services: {
      api: {
        status: 'ok',
        service: 'echovault-api',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
      },
      ai: aiHealth,
    },
  });
}

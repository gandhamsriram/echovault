import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { graphRouter } from './routes/graphRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { memoryRouter } from './routes/memoryRoutes.js';
import { searchRouter } from './routes/searchRoutes.js';

export function createApp() {
  const app = express();

  const helmetFactory = (
    typeof helmet === 'function'
      ? helmet
      : (helmet as unknown as { default: () => express.RequestHandler }).default
  ) as () => express.RequestHandler;
  app.use(helmetFactory());
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'echovault-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/memories', memoryRouter);
  app.use('/api/v1/graph', graphRouter);
  app.use('/api/v1', searchRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

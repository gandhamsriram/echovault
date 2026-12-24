import { Router, type Request, type Response } from 'express';
import { env } from '../config/env.js';

export const graphRouter = Router();

// Kept below ai-service/vercel.json maxDuration (60s) for clean timeout handling.
const AI_GRAPH_TIMEOUT_MS = 55_000;

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout/i.test(err.message);
}

async function proxyGraphRequest(
  req: Request,
  res: Response,
  method: 'GET' | 'POST',
  targetPath: string,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing Bearer authentication token.' });
    return;
  }

  try {
    const upstream = await fetch(`${env.AI_SERVICE_URL}${targetPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: method === 'POST' ? JSON.stringify(req.body ?? {}) : undefined,
      signal: AbortSignal.timeout(AI_GRAPH_TIMEOUT_MS),
    });

    const data = await upstream.json().catch(() => ({ message: 'Unexpected AI service response.' }));
    res.status(upstream.status).json(data);
  } catch (err) {
    if (isTimeoutError(err)) {
      res.status(504).json({
        error: 'Gateway Timeout',
        message: 'Knowledge graph extraction timed out. You can safely retry.',
      });
      return;
    }
    res.status(502).json({
      error: 'Bad Gateway',
      message:
        err instanceof Error ? `AI service unreachable: ${err.message}` : 'AI service unreachable.',
    });
  }
}

graphRouter.post('/extract/:memoryId', (req: Request, res: Response) => {
  void proxyGraphRequest(
    req,
    res,
    'POST',
    `/api/v1/graph/extract/${encodeURIComponent(String(req.params.memoryId))}`,
  );
});

graphRouter.post('/extract-all', (req: Request, res: Response) => {
  void proxyGraphRequest(req, res, 'POST', '/api/v1/graph/extract-all');
});

graphRouter.get('/status/:memoryId', (req: Request, res: Response) => {
  void proxyGraphRequest(
    req,
    res,
    'GET',
    `/api/v1/graph/status/${encodeURIComponent(String(req.params.memoryId))}`,
  );
});

import { Router, type Request, type Response } from 'express';
import { env } from '../config/env.js';

export const searchRouter = Router();

async function proxyToAiService(req: Request, res: Response, targetPath: string): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing Bearer authentication token.' });
    return;
  }

  try {
    const upstream = await fetch(`${env.AI_SERVICE_URL}${targetPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify(req.body ?? {}),
      signal: AbortSignal.timeout(45_000),
    });

    const data = await upstream.json().catch(() => ({ message: 'Unexpected AI service response.' }));
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(502).json({
      error: 'Bad Gateway',
      message:
        err instanceof Error ? `AI service unreachable: ${err.message}` : 'AI service unreachable.',
    });
  }
}

searchRouter.post('/search', (req: Request, res: Response) => {
  void proxyToAiService(req, res, '/api/v1/search');
});

searchRouter.post('/rag/discover', (req: Request, res: Response) => {
  void proxyToAiService(req, res, '/api/v1/rag/discover');
});

searchRouter.post('/rag/ask', (req: Request, res: Response) => {
  void proxyToAiService(req, res, '/api/v1/rag/ask');
});

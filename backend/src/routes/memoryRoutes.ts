import { Router, type Request, type Response } from 'express';
import { env } from '../config/env.js';

export const memoryRouter = Router();

// Kept below ai-service/vercel.json maxDuration (60s) so the backend surfaces a clean 504
// before the serverless platform terminates the request.
const AI_PROCESS_TIMEOUT_MS = 55_000;
const AI_PREVIEW_TIMEOUT_MS = 55_000;

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout/i.test(err.message);
}

memoryRouter.post('/:memoryId/process', async (req: Request, res: Response): Promise<void> => {
  const { memoryId } = req.params;
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing Bearer authentication token.' });
    return;
  }

  try {
    const upstream = await fetch(
      `${env.AI_SERVICE_URL}/api/v1/memories/${encodeURIComponent(String(memoryId))}/process`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          force_retry: Boolean(req.body?.force_retry),
        }),
        signal: AbortSignal.timeout(AI_PROCESS_TIMEOUT_MS),
      },
    );

    const data = await upstream.json().catch(() => ({}));
    res.status(upstream.status).json(data);
  } catch (err) {
    if (isTimeoutError(err)) {
      res.status(504).json({
        error: 'Gateway Timeout',
        status: 'processing',
        message:
          'Document processing is taking longer than the allowed request window. Check Memory Vault status shortly or retry.',
      });
      return;
    }
    res.status(502).json({
      error: 'Bad Gateway',
      message:
        err instanceof Error
          ? `AI service unreachable: ${err.message}`
          : 'AI service unreachable.',
    });
  }
});

memoryRouter.get('/:memoryId/preview-pdf', async (req: Request, res: Response): Promise<void> => {
  const { memoryId } = req.params;
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing Bearer authentication token.' });
    return;
  }

  try {
    const upstream = await fetch(
      `${env.AI_SERVICE_URL}/api/v1/memories/${encodeURIComponent(String(memoryId))}/preview-pdf`,
      {
        method: 'GET',
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(AI_PREVIEW_TIMEOUT_MS),
      },
    );

    if (!upstream.ok) {
      const data = await upstream.json().catch(() => ({ message: 'Preview conversion failed.' }));
      res.status(upstream.status).json(data);
      return;
    }

    const arrayBuffer = await upstream.arrayBuffer();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, max-age=120');
    res.setHeader('Content-Disposition', 'inline; filename="preview.pdf"');
    res.status(200).send(Buffer.from(arrayBuffer));
  } catch (err) {
    if (isTimeoutError(err)) {
      res.status(504).json({
        error: 'Gateway Timeout',
        message: 'Preview generation timed out. You can still download the original file.',
      });
      return;
    }
    res.status(502).json({
      error: 'Bad Gateway',
      message:
        err instanceof Error
          ? `AI service unreachable: ${err.message}`
          : 'AI service unreachable.',
    });
  }
});

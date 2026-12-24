import { env } from '../config/env.js';

export interface DownstreamHealth {
  status: 'ok' | 'unavailable';
  service: string;
  version?: string;
  timestamp?: string;
  error?: string;
}

export async function checkAiServiceHealth(): Promise<DownstreamHealth> {
  const target = `${env.AI_SERVICE_URL}/health`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(target, {
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        return {
          status: 'unavailable',
          service: 'echovault-ai',
          error: `HTTP ${response.status}`,
        };
      }

      const payload = (await response.json()) as {
        status?: string;
        service?: string;
        version?: string;
        timestamp?: string;
      };

      return {
        status: payload.status === 'ok' ? 'ok' : 'unavailable',
        service: payload.service ?? 'echovault-ai',
        version: payload.version,
        timestamp: payload.timestamp,
      };
    } catch (err) {
      if (attempt === 1) {
        return {
          status: 'unavailable',
          service: 'echovault-ai',
          error: err instanceof Error ? err.message : 'AI service unreachable',
        };
      }
    }
  }

  return { status: 'unavailable', service: 'echovault-ai', error: 'AI service unreachable' };
}

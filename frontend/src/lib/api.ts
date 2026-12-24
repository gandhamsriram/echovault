export interface ServiceHealth {
  status: 'ok' | 'degraded' | 'unavailable';
  service: string;
  version?: string;
  timestamp?: string;
  error?: string;
}

export interface SystemHealthResponse {
  status: 'ok' | 'degraded';
  timestamp: string;
  services: {
    api: ServiceHealth;
    ai: ServiceHealth;
  };
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export async function fetchSystemHealth(): Promise<SystemHealthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/health/services`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`API responded with HTTP ${response.status}`);
  }

  return (await response.json()) as SystemHealthResponse;
}

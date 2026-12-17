import { getStoredApiKey, rejectApiKey } from '../auth/apiKey';
import { withBasePath } from '../lib/basePath';

interface ApiErrorBody {
  message?: string;
  errorCode?: string;
  issues?: Array<{ path: string; message: string }>;
}

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly details: ApiErrorBody) {
    super(details.message || `HTTP ${status}`);
  }
}

export interface RequestOptions {
  apiKey?: string;
}

export async function request<T>(
  path: string,
  init?: RequestInit,
  options: RequestOptions = {},
): Promise<T> {
  const apiKey = options.apiKey ?? getStoredApiKey();
  const response = await fetch(new URL(withBasePath(path), window.location.href), {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
      ...(apiKey !== null ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
  });

  if (!response.ok) {
    if (response.status === 401 && options.apiKey === undefined) {
      rejectApiKey();
    }
    const details = await response.json().catch(() => ({})) as ApiErrorBody;
    throw new ApiError(response.status, details);
  }

  return response.status === 204 ? undefined as T : await response.json() as T;
}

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

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(new URL(path, window.location.href), {
    ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
  });

  if (!response.ok) {
    const details = await response.json().catch(() => ({})) as ApiErrorBody;
    throw new ApiError(response.status, details);
  }

  return response.status === 204 ? undefined as T : await response.json() as T;
}

import { ApiError, request } from '../api/http';

export async function verifyApiKey(apiKey: string): Promise<boolean> {
  try {
    await request<unknown>('/api/v1/searches', undefined, { apiKey });
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return false;
    }
    throw error;
  }
}

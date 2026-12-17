import { useSyncExternalStore } from 'react';

export const API_KEY_STORAGE_NAME = 'collector-admin.api-key';
export const API_KEY_REJECTED_MESSAGE =
  'Ключ доступа больше не принимается. Введите его снова.';

type Listener = () => void;
const listeners = new Set<Listener>();
let rejected = false;

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeToApiKey(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStoredApiKey(): string | null {
  try {
    const value = window.localStorage.getItem(API_KEY_STORAGE_NAME);
    return value !== null && value.trim() !== '' ? value : null;
  } catch {
    return null;
  }
}

export function saveApiKey(apiKey: string): void {
  window.localStorage.setItem(API_KEY_STORAGE_NAME, apiKey);
  rejected = false;
  notify();
}

export function clearApiKey(): void {
  try {
    window.localStorage.removeItem(API_KEY_STORAGE_NAME);
  } catch {
    // The key cannot be read anyway when storage is unavailable.
  }
  rejected = false;
  notify();
}

export function rejectApiKey(): void {
  try {
    window.localStorage.removeItem(API_KEY_STORAGE_NAME);
  } catch {
    // The key cannot be read anyway when storage is unavailable.
  }
  rejected = true;
  notify();
}

export function isApiKeyRejected(): boolean {
  return rejected;
}

export function useStoredApiKey(): string | null {
  return useSyncExternalStore(subscribeToApiKey, getStoredApiKey, () => null);
}

export function useApiKeyRejected(): boolean {
  return useSyncExternalStore(subscribeToApiKey, isApiKeyRejected, () => false);
}

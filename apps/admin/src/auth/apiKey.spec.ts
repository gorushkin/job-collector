import { describe, expect, it } from 'vitest';
import {
  API_KEY_STORAGE_NAME,
  clearApiKey,
  getStoredApiKey,
  isApiKeyRejected,
  rejectApiKey,
  saveApiKey,
  subscribeToApiKey,
} from './apiKey';

describe('API key storage', () => {
  it('saves the key and reads it back from localStorage', () => {
    clearApiKey();
    saveApiKey('admin-key');

    expect(window.localStorage.getItem(API_KEY_STORAGE_NAME)).toBe('admin-key');
    expect(getStoredApiKey()).toBe('admin-key');
  });

  it('reads a key that was stored by a previous page load', () => {
    window.localStorage.setItem(API_KEY_STORAGE_NAME, 'persisted-key');

    expect(getStoredApiKey()).toBe('persisted-key');
  });

  it('clears the key and resets the rejection state', () => {
    saveApiKey('admin-key');
    rejectApiKey();

    expect(getStoredApiKey()).toBeNull();
    expect(isApiKeyRejected()).toBe(true);

    saveApiKey('new-key');
    expect(isApiKeyRejected()).toBe(false);

    clearApiKey();
    expect(getStoredApiKey()).toBeNull();
    expect(isApiKeyRejected()).toBe(false);
  });

  it('notifies subscribers after save, rejection and clear', () => {
    let notifications = 0;
    const unsubscribe = subscribeToApiKey(() => { notifications += 1; });

    saveApiKey('admin-key');
    rejectApiKey();
    clearApiKey();
    unsubscribe();

    expect(notifications).toBe(3);
  });
});

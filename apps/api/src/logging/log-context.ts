import { AsyncLocalStorage } from 'node:async_hooks';

export interface LogContext {
  requestId?: string;
  runId?: string;
  searchId?: string;
}

const storage = new AsyncLocalStorage<LogContext>();

export function currentLogContext(): LogContext {
  return storage.getStore() ?? {};
}

export function runWithLogContext<T>(context: LogContext, fn: () => T): T {
  return storage.run({ ...currentLogContext(), ...context }, fn);
}

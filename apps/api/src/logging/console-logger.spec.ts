import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCollectorLogger } from './console-logger.js';

function capture(stream: NodeJS.WriteStream): { chunks: string[]; restore: () => void } {
  const chunks: string[] = [];
  const spy = vi.spyOn(stream, 'write').mockImplementation(
    ((chunk: string | Uint8Array) => {
      chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
      return true;
    }) as typeof stream.write,
  );
  return { chunks, restore: () => spy.mockRestore() };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('collector console logger', () => {
  it('writes one-line JSON records and redacts sensitive params', () => {
    const stdout = capture(process.stdout);
    const logger = createCollectorLogger({ COLLECTOR_LOG_LEVEL: 'info' });

    logger.log('Hello', {
      requestId: 'request-1',
      apiKey: 'secret-key',
      authorization: 'Bearer secret-token',
      cookie: 'session=secret-cookie',
      nested: { password: 'secret-password' },
    });

    expect(stdout.chunks).toHaveLength(1);
    const line = stdout.chunks[0].trim();
    expect(line).not.toContain('\n');
    expect(line).not.toContain('secret-key');
    expect(line).not.toContain('secret-token');
    expect(line).not.toContain('secret-cookie');
    expect(line).not.toContain('secret-password');
    const record = JSON.parse(line) as Record<string, unknown>;
    expect(record).toMatchObject({
      level: 'log',
      message: 'Hello',
      requestId: 'request-1',
      apiKey: '[REDACTED]',
      authorization: '[REDACTED]',
      cookie: '[REDACTED]',
      nested: { password: '[REDACTED]' },
    });
  });

  it('keeps errors and stack traces in the same JSON record', () => {
    const stderr = capture(process.stderr);
    const logger = createCollectorLogger({ COLLECTOR_LOG_LEVEL: 'info' });

    logger.error('Request failed', new Error('boom'), { event: 'test.failed' });

    expect(stderr.chunks).toHaveLength(1);
    const record = JSON.parse(stderr.chunks[0]) as Record<string, unknown>;
    expect(record).toMatchObject({
      level: 'error',
      message: 'Request failed',
      event: 'test.failed',
    });
    expect(record.error).toMatchObject({ message: 'boom' });
    expect((record.error as { stack?: string }).stack).toContain('Error: boom');
  });

  it('respects COLLECTOR_LOG_LEVEL', () => {
    const stdout = capture(process.stdout);
    const logger = createCollectorLogger({ COLLECTOR_LOG_LEVEL: 'error' });

    logger.log('Hidden');

    expect(stdout.chunks).toHaveLength(0);
  });
});

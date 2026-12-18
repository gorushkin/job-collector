import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { CollectorConfigService } from '../config/collector-config.service.js';
import { ApiKeyGuard } from './api-key.guard.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

const ADMIN_API_KEY = 'guard-test-admin-key';
const guard = new ApiKeyGuard({
  config: { adminApiKey: ADMIN_API_KEY },
} as CollectorConfigService, new Reflector());

const defaultHandler = () => undefined;
const defaultController = class {};

function contextWith(authorization?: string): ExecutionContext {
  const request = Object.freeze({
    headers: Object.freeze(authorization === undefined ? {} : { authorization }),
  });
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => defaultHandler,
    getClass: () => defaultController,
  } as ExecutionContext;
}

function expectUnauthorized(context: ExecutionContext): void {
  try {
    guard.canActivate(context);
  } catch (error) {
    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getStatus()).toBe(401);
    expect((error as UnauthorizedException).getResponse()).toEqual({
      message: 'Unauthorized',
      errorCode: 'UNAUTHORIZED',
    });
    return;
  }
  throw new Error('Expected UnauthorizedException');
}

describe('ApiKeyGuard', () => {
  it('accepts the configured key in a Bearer header', () => {
    expect(guard.canActivate(contextWith(`Bearer ${ADMIN_API_KEY}`))).toBe(true);
    expect(guard.canActivate(contextWith(`bearer ${ADMIN_API_KEY}`))).toBe(true);
  });

  it('allows a route marked with the public decorator without a key', () => {
    const publicHandler = () => undefined;
    Reflect.defineMetadata(IS_PUBLIC_KEY, true, publicHandler);
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
      getHandler: () => publicHandler,
      getClass: () => defaultController,
    } as ExecutionContext;

    expect(guard.canActivate(context)).toBe(true);
  });

  it.each([
    undefined,
    '',
    ADMIN_API_KEY,
    `Basic ${ADMIN_API_KEY}`,
    'Bearer',
    'Bearer ',
    'Bearer wrong',
    `Bearer ${ADMIN_API_KEY}x`,
    `Bearer  ${ADMIN_API_KEY}`,
    `Bearer ${ADMIN_API_KEY} `,
  ])('rejects a missing, malformed or invalid header: %j', (authorization) => {
    expectUnauthorized(contextWith(authorization));
  });

  it('does not alter the request when rejecting', () => {
    const request = Object.freeze({
      headers: Object.freeze({ authorization: 'Bearer wrong' }),
      body: { text: 'TypeScript' },
    });
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => defaultHandler,
      getClass: () => defaultController,
    } as ExecutionContext;

    expectUnauthorized(context);
    expect(request.headers).toEqual({ authorization: 'Bearer wrong' });
    expect(request.body).toEqual({ text: 'TypeScript' });
  });
});

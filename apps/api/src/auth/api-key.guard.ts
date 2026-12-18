import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash, timingSafeEqual } from 'node:crypto';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

export const UNAUTHORIZED_ERROR_CODE = 'UNAUTHORIZED';

interface RequestWithAuthorization {
  headers: {
    authorization?: string | string[];
  };
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function readBearerToken(header: string | string[] | undefined): string | undefined {
  if (typeof header !== 'string') {
    return undefined;
  }
  const match = /^Bearer (.+)$/i.exec(header);
  return match?.[1];
}

function unauthorized(): UnauthorizedException {
  return new UnauthorizedException({
    message: 'Unauthorized',
    errorCode: UNAUTHORIZED_ERROR_CODE,
  });
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly expectedKeyDigest: Buffer;

  constructor(
    config: CollectorConfigService,
    private readonly reflector: Reflector,
  ) {
    this.expectedKeyDigest = digest(config.config.adminApiKey);
  }

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuthorization>();
    const token = readBearerToken(request.headers.authorization);
    if (token === undefined) {
      throw unauthorized();
    }

    const providedKeyDigest = digest(token);
    if (timingSafeEqual(providedKeyDigest, this.expectedKeyDigest)) {
      return true;
    }
    throw unauthorized();
  }
}

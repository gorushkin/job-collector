import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import express, { type RequestHandler } from 'express';

const EXCLUDED_FALLBACK_PREFIXES = ['/api', '/docs', '/docs-json', '/health'];

export interface AdminStaticConfig {
  distPath: string;
  indexPath: string;
}

export function readAdminDistPath(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const rawPath = env.ADMIN_DIST_PATH?.trim();
  return rawPath ? resolve(rawPath) : undefined;
}

export function readAdminStaticConfig(
  env: NodeJS.ProcessEnv = process.env,
): AdminStaticConfig | undefined {
  const distPath = readAdminDistPath(env);
  if (distPath === undefined) {
    return undefined;
  }

  const indexPath = join(distPath, 'index.html');
  if (!existsSync(indexPath)) {
    throw new Error(`ADMIN_DIST_PATH does not contain index.html: ${distPath}`);
  }

  return { distPath, indexPath };
}

function isExcludedFromFallback(pathname: string): boolean {
  return EXCLUDED_FALLBACK_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function registerAdminStatic(
  app: INestApplication,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const config = readAdminStaticConfig(env);
  if (config === undefined) {
    return;
  }

  app.use(express.static(config.distPath));

  const fallback: RequestHandler = (request, response, next) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      next();
      return;
    }
    if (extname(request.path) !== '' || isExcludedFromFallback(request.path)) {
      next();
      return;
    }

    response.sendFile(config.indexPath);
  };
  app.use(fallback);
}

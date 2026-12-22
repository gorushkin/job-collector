import 'reflect-metadata';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type INestApplication, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ApiKeyGuard } from '../auth/api-key.guard.js';
import { CollectorConfigService } from '../config/collector-config.service.js';
import { HealthController } from '../health/health.controller.js';
import { SearchesController } from '../searches/searches.controller.js';
import { SearchesService } from '../searches/searches.service.js';
import { configureSwagger } from '../swagger.js';
import { readAdminStaticConfig, registerAdminStatic } from './admin-static.js';

process.env.HH_CONNECTOR_BASE_URL = 'http://127.0.0.1:9';
process.env.HH_CONNECTOR_API_KEY = 'admin-static-test-connector-key';
process.env.ADMIN_API_KEY = 'admin-static-test-admin-key';
process.env.NATS_URL = 'nats://127.0.0.1:4222';

const INDEX_HTML = '<!doctype html><html><body><div id="root"></div></body></html>';
const ASSET_JS = 'console.log("collector admin");';
const MANIFEST_WEBMANIFEST = '{"name":"Collector Admin"}';
const FAVICON_ICO = 'test favicon';
const APPLE_TOUCH_ICON = 'test apple touch icon';
const ICON_192 = 'test icon 192';
const ICON_512 = 'test icon 512';
const ICON_MASKABLE_512 = 'test icon maskable 512';

class TestModule {}

Module({
  controllers: [SearchesController, HealthController],
  providers: [
    { provide: SearchesService, useValue: { list: () => [] } },
    CollectorConfigService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
})(TestModule);

const apps: INestApplication[] = [];
let distDir: string;
let emptyDistDir: string;

async function createApp(env: NodeJS.ProcessEnv): Promise<INestApplication> {
  const app = await NestFactory.create(TestModule, { logger: false });
  registerAdminStatic(app, env);
  configureSwagger(app, 'test');
  await app.init();
  apps.push(app);
  return app;
}

beforeAll(() => {
  distDir = mkdtempSync(join(tmpdir(), 'collector-admin-dist-'));
  emptyDistDir = mkdtempSync(join(tmpdir(), 'collector-admin-empty-'));
  mkdirSync(join(distDir, 'assets'));
  mkdirSync(join(distDir, 'icons'));
  writeFileSync(join(distDir, 'index.html'), INDEX_HTML);
  writeFileSync(join(distDir, 'assets', 'app.js'), ASSET_JS);
  writeFileSync(join(distDir, 'manifest.webmanifest'), MANIFEST_WEBMANIFEST);
  writeFileSync(join(distDir, 'favicon.ico'), FAVICON_ICO);
  writeFileSync(join(distDir, 'apple-touch-icon.png'), APPLE_TOUCH_ICON);
  writeFileSync(join(distDir, 'icons', 'icon-192.png'), ICON_192);
  writeFileSync(join(distDir, 'icons', 'icon-512.png'), ICON_512);
  writeFileSync(join(distDir, 'icons', 'icon-maskable-512.png'), ICON_MASKABLE_512);
});

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

afterAll(() => {
  rmSync(distDir, { recursive: true, force: true });
  rmSync(emptyDistDir, { recursive: true, force: true });
});

describe('Collector Admin static hosting', () => {
  it('serves index.html for the root and client routes', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });
    const server = app.getHttpServer();

    for (const path of ['/', '/searches', '/vacancies', '/search']) {
      const response = await request(server).get(path).expect(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.text).toBe(INDEX_HTML);
    }
  });

  it('serves existing assets for GET and HEAD', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });
    const server = app.getHttpServer();

    const response = await request(server).get('/assets/app.js').expect(200);
    expect(response.text).toBe(ASSET_JS);

    const head = await request(server).head('/assets/app.js').expect(200);
    expect(head.text).toBeUndefined();
  });

  it('serves the manifest and icons from the root without a key', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });
    const server = app.getHttpServer();

    const manifest = await request(server).get('/manifest.webmanifest').expect(200);
    expect(manifest.headers['content-type']).toContain('application/manifest+json');
    expect(manifest.text).toBe(MANIFEST_WEBMANIFEST);

    const favicon = await request(server).get('/favicon.ico').expect(200);
    expect(favicon.headers['content-type'])
      .toMatch(/^image\/(?:x-icon|vnd\.microsoft\.icon)/);
    expect(favicon.body).toEqual(Buffer.from(FAVICON_ICO));

    const pngIcons: [string, string][] = [
      ['/apple-touch-icon.png', APPLE_TOUCH_ICON],
      ['/icons/icon-192.png', ICON_192],
      ['/icons/icon-512.png', ICON_512],
      ['/icons/icon-maskable-512.png', ICON_MASKABLE_512],
    ];
    for (const [path, content] of pngIcons) {
      const response = await request(server).get(path).expect(200);
      expect(response.headers['content-type']).toContain('image/png');
      expect(response.body).toEqual(Buffer.from(content));
    }
  });

  it('returns the API JSON 404 for an unknown API path', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });

    const response = await request(app.getHttpServer())
      .get('/api/v1/unknown')
      .expect(404);

    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toMatchObject({
      message: 'Cannot GET /api/v1/unknown',
      statusCode: 404,
    });
  });

  it('returns 404 without index.html for a missing asset', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });

    for (const path of ['/assets/missing.js', '/icons/missing.png']) {
      const response = await request(app.getHttpServer()).get(path).expect(404);
      expect(response.text).not.toBe(INDEX_HTML);
    }
  });

  it('keeps the documentation routes outside production', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });
    const server = app.getHttpServer();

    await request(server).get('/docs').expect(200).expect('Content-Type', /text\/html/);
    await request(server).get('/docs-json').expect(200);
  });

  it('serves the UI without a key while keeping the API guarded', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });
    const server = app.getHttpServer();

    await request(server).get('/searches').expect(200);

    const unauthorized = await request(server).get('/api/v1/searches').expect(401);
    expect(unauthorized.body).toEqual({
      message: 'Unauthorized',
      errorCode: 'UNAUTHORIZED',
    });

    await request(server)
      .get('/api/v1/searches')
      .set('Authorization', `Bearer ${process.env.ADMIN_API_KEY}`)
      .expect(200, []);
  });

  it('starts without static hosting when ADMIN_DIST_PATH is not set', async () => {
    const app = await createApp({});
    const server = app.getHttpServer();

    await request(server).get('/').expect(404);
    await request(server)
      .get('/api/v1/searches')
      .set('Authorization', `Bearer ${process.env.ADMIN_API_KEY}`)
      .expect(200, []);
  });

  it('serves /health without a key instead of the Admin index', async () => {
    const app = await createApp({ ADMIN_DIST_PATH: distDir });
    const response = await request(app.getHttpServer()).get('/health').expect(200);

    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.text).not.toBe(INDEX_HTML);
  });
});

describe('Collector Admin static configuration', () => {
  it('is optional when ADMIN_DIST_PATH is missing or blank', () => {
    expect(readAdminStaticConfig({})).toBeUndefined();
    expect(readAdminStaticConfig({ ADMIN_DIST_PATH: '  ' })).toBeUndefined();
  });

  it('fails when the configured build does not contain index.html', () => {
    expect(() => readAdminStaticConfig({ ADMIN_DIST_PATH: emptyDistDir }))
      .toThrow(/index\.html/);
  });
});

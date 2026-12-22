import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const adminRoot = process.cwd();

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

interface WebAppManifest {
  id: string;
  name: string;
  short_name: string;
  lang: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
  prefer_related_applications?: boolean;
}

function publicFile(path: string): string {
  return join(adminRoot, 'public', path);
}

function readManifest(): WebAppManifest {
  return JSON.parse(
    readFileSync(publicFile('manifest.webmanifest'), 'utf8'),
  ) as WebAppManifest;
}

function readPngSize(path: string): { width: number; height: number } {
  const file = readFileSync(path);
  expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return {
    width: file.readUInt32BE(16),
    height: file.readUInt32BE(20),
  };
}

function readIcoSizes(path: string): string[] {
  const file = readFileSync(path);
  expect(file.readUInt16LE(0)).toBe(0);
  expect(file.readUInt16LE(2)).toBe(1);
  const count = file.readUInt16LE(4);
  return Array.from({ length: count }, (_, index) => {
    const offset = 6 + index * 16;
    const width = file[offset] === 0 ? 256 : file[offset];
    const height = file[offset + 1] === 0 ? 256 : file[offset + 1];
    return `${width}x${height}`;
  });
}

describe('Collector Admin web app manifest', () => {
  it('declares the required installation metadata', () => {
    const manifest = readManifest();

    expect(manifest).toMatchObject({
      id: '/',
      name: 'Job Collector',
      short_name: 'Collector',
      lang: 'ru',
      start_url: '/searches',
      scope: '/',
      display: 'standalone',
      theme_color: '#ffffff',
      background_color: '#ffffff',
    });
    expect(manifest.prefer_related_applications).not.toBe(true);
  });

  it('declares normal and maskable icons that exist', () => {
    const manifest = readManifest();
    const expectedIcons: ManifestIcon[] = [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ];

    for (const icon of expectedIcons) {
      expect(manifest.icons).toContainEqual(icon);
    }
    for (const icon of manifest.icons) {
      expect(existsSync(publicFile(icon.src.replace(/^\//, '')))).toBe(true);
    }
  });

  it('provides icons with the declared dimensions', () => {
    expect(readPngSize(publicFile('icons/icon-192.png')))
      .toEqual({ width: 192, height: 192 });
    expect(readPngSize(publicFile('icons/icon-512.png')))
      .toEqual({ width: 512, height: 512 });
    expect(readPngSize(publicFile('icons/icon-maskable-512.png')))
      .toEqual({ width: 512, height: 512 });
    expect(readPngSize(publicFile('apple-touch-icon.png')))
      .toEqual({ width: 180, height: 180 });
  });

  it('includes a multi-size favicon', () => {
    const sizes = readIcoSizes(publicFile('favicon.ico'));

    expect(new Set(sizes)).toEqual(new Set(['16x16', '32x32', '48x48']));
  });
});

describe('Collector Admin web app HTML metadata', () => {
  it('links the manifest, icons, theme color and iOS metadata', () => {
    const html = readFileSync(join(adminRoot, 'index.html'), 'utf8');
    const document = new DOMParser().parseFromString(html, 'text/html');
    const attribute = (selector: string, name: string) =>
      document.querySelector(selector)?.getAttribute(name);

    expect(document.documentElement.getAttribute('lang')).toBe('ru');
    expect(attribute('meta[name="viewport"]', 'content'))
      .toBe('width=device-width, initial-scale=1.0');
    expect(attribute('link[rel="manifest"]', 'href')).toBe('/manifest.webmanifest');
    expect(attribute('link[rel="icon"]', 'href')).toBe('/favicon.ico');
    expect(attribute('link[rel="apple-touch-icon"]', 'href')).toBe('/apple-touch-icon.png');
    expect(attribute('link[rel="apple-touch-icon"]', 'sizes')).toBe('180x180');
    expect(attribute('meta[name="theme-color"]', 'content')).toBe('#ffffff');
    expect(attribute('meta[name="apple-mobile-web-app-capable"]', 'content')).toBe('yes');
    expect(attribute('meta[name="apple-mobile-web-app-title"]', 'content'))
      .toBe('Job Collector');
    expect(document.title).toBe('Job Collector — Collector Admin');
  });
});

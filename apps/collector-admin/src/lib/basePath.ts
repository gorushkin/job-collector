export function normalizeBasePath(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function withBasePath(
  path: string,
  baseUrl: string = import.meta.env.BASE_URL,
): string {
  if (!path.startsWith('/')) {
    return path;
  }

  return `${baseUrl.replace(/\/+$/, '')}${path}`;
}

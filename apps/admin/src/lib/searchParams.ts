export type ParsedSearchParams = Record<string, string | string[]>;

function stripQuestionMark(search: string): string {
  return search.startsWith('?') ? search.slice(1) : search;
}

export function parseSearchParams(search: string): ParsedSearchParams {
  const params = new URLSearchParams(stripQuestionMark(search));
  const result: ParsedSearchParams = {};
  for (const [key, value] of params.entries()) {
    const previous = result[key];
    if (previous === undefined) {
      result[key] = value;
    } else if (Array.isArray(previous)) {
      previous.push(value);
    } else {
      result[key] = [previous, value];
    }
  }
  return result;
}

export function stringifySearchParams(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined || value === null) {
      continue;
    }
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (item === undefined || item === null) {
        continue;
      }
      if (typeof item === 'object') {
        params.append(key, JSON.stringify(item));
      } else {
        params.append(key, String(item));
      }
    }
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function parsePageNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1) {
    return value;
  }
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) {
      return parsed;
    }
  }
  return 1;
}

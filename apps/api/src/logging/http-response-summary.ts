function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function summarizeHttpResponse(body: unknown): Record<string, unknown> {
  if (Array.isArray(body)) {
    return { itemsCount: body.length };
  }
  if (!isRecord(body)) {
    return {};
  }

  const summary: Record<string, unknown> = {};

  if (Array.isArray(body.items)) {
    summary.itemsCount = body.items.length;
    for (const key of ['total', 'page', 'limit'] as const) {
      if (typeof body[key] === 'number') {
        summary[key] = body[key];
      }
    }
    if (body.hasNextPage === null || typeof body.hasNextPage === 'boolean') {
      summary.hasNextPage = body.hasNextPage;
    }
  }

  if (Array.isArray(body.entries)) {
    summary.entriesCount = body.entries.length;
    if (typeof body.mode === 'string') {
      summary.mode = body.mode;
    }
  }

  if (Array.isArray(body.windows)) {
    summary.windowsCount = body.windows.length;
  }

  if (Array.isArray(body.summary)) {
    summary.summaryCount = body.summary.length;
  }
  if (Array.isArray(body.history)) {
    summary.historyCount = body.history.length;
  }

  if (typeof body.errorCode === 'string') {
    summary.errorCode = body.errorCode;
  }

  if (typeof body.id === 'string') {
    if (
      typeof body.searchId === 'string'
      && typeof body.trigger === 'string'
      && typeof body.status === 'string'
    ) {
      summary.runId = body.id;
      summary.searchId = body.searchId;
      summary.runStatus = body.status;
    } else if (
      typeof body.enabled === 'boolean'
      && typeof body.intervalSeconds === 'number'
    ) {
      summary.searchId = body.id;
    }
  }

  return summary;
}

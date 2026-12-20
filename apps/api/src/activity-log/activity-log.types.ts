import type { LogMode } from '../config/collector-config.service.js';
import type { CollectionRunTrigger } from '../db/schema.js';

export type { LogMode };

export const ACTIVITY_LOG_EVENT_TYPES = [
  'search.created',
  'search.updated',
  'search.status_changed',
  'search.deleted',
  'run.finished',
  'search.mutation_rejected',
  'run.start_rejected',
] as const;

export type ActivityLogEventType = (typeof ACTIVITY_LOG_EVENT_TYPES)[number];

export const SEARCH_CHANGED_FIELDS = [
  'name',
  'description',
  'intervalSeconds',
  'filters',
] as const;

export type SearchChangedField = (typeof SEARCH_CHANGED_FIELDS)[number];

export type ActivityLogOperation = 'create' | 'update' | 'delete' | 'start_run';

export type TerminalRunStatus = 'success' | 'partial' | 'failed';

interface SearchIdentity {
  searchId: string;
  searchName: string;
}

export type ActivityLogEvent =
  | (SearchIdentity & { type: 'search.created' })
  | (SearchIdentity & {
    type: 'search.updated';
    changedFields: SearchChangedField[];
  })
  | (SearchIdentity & {
    type: 'search.status_changed';
    enabledBefore: boolean;
    enabledAfter: boolean;
  })
  | (SearchIdentity & { type: 'search.deleted' })
  | (SearchIdentity & {
    type: 'run.finished';
    trigger: CollectionRunTrigger;
    status: TerminalRunStatus;
    fetchedCount: number;
    insertedCount: number;
    updatedCount: number;
    unchangedCount: number;
    error: string | null;
  })
  | {
    type: 'search.mutation_rejected' | 'run.start_rejected';
    searchId: string | null;
    searchName: null;
    operation: ActivityLogOperation;
    httpStatus: number;
    errorCode: string | null;
  };

export type ActivityLogEntry = ActivityLogEvent & {
  id: number;
  occurredAt: string;
};

export interface ActivityLogSnapshot {
  mode: LogMode;
  maxEntries: number;
  entries: ActivityLogEntry[];
}

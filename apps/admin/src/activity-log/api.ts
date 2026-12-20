import { request } from '../api/http';

export type ActivityLogMode = 'basic' | 'full';
export type ActivityLogOperation = 'create' | 'update' | 'delete' | 'start_run';
export type SearchChangedField = 'name' | 'description' | 'intervalSeconds' | 'filters';
export type RunTrigger = 'manual' | 'scheduled';
export type TerminalRunStatus = 'success' | 'partial' | 'failed';

interface ActivityLogEntryBase {
  id: number;
  occurredAt: string;
  searchId: string | null;
  searchName: string | null;
}

export type ActivityLogEntry =
  | (ActivityLogEntryBase & { type: 'search.created' })
  | (ActivityLogEntryBase & {
    type: 'search.updated';
    changedFields: SearchChangedField[];
  })
  | (ActivityLogEntryBase & {
    type: 'search.status_changed';
    enabledBefore: boolean;
    enabledAfter: boolean;
  })
  | (ActivityLogEntryBase & { type: 'search.deleted' })
  | (ActivityLogEntryBase & {
    type: 'run.finished';
    trigger: RunTrigger;
    status: TerminalRunStatus;
    fetchedCount: number;
    insertedCount: number;
    updatedCount: number;
    unchangedCount: number;
    error: string | null;
  })
  | (ActivityLogEntryBase & {
    type: 'search.mutation_rejected' | 'run.start_rejected';
    operation: ActivityLogOperation;
    httpStatus: number;
    errorCode: string | null;
  });

export interface ActivityLogResponse {
  mode: ActivityLogMode;
  maxEntries: number;
  entries: ActivityLogEntry[];
}

export const getActivityLog = () => request<ActivityLogResponse>('/api/v1/logs');

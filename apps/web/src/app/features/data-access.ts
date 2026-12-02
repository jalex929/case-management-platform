/**
 * Feature data access: typed wrappers over the REST API. Components call these, never HttpClient.
 * Writes notify DemoSession.dataChanged() so the dashboard, queue and workspace refetch.
 */
import { inject, Injectable } from '@angular/core';
import type {
  ActivityPage,
  CaseDetail,
  CaseQueuePage,
  CaseSort,
  DashboardSummary,
  TaskCreate,
  TaskPage,
  TaskPatch,
  TaskWithMember,
} from 'contracts/web';
import { tap } from 'rxjs';
import { ApiClient, asAppError } from '../core/api';
import { DemoSession } from '../core/session';

export interface CaseQueueFilters {
  q?: string;
  status?: string;
  priority?: string;
  assignee?: string;
  overdue?: boolean;
  needsAttention?: boolean;
  sort?: CaseSort;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class CasesApi {
  private readonly api = inject(ApiClient);

  list(filters: CaseQueueFilters) {
    return this.api.get<CaseQueuePage>('/cases', { ...filters });
  }
  get(caseId: string) {
    return this.api.get<CaseDetail>(`/cases/${encodeURIComponent(caseId)}`);
  }
  activity(caseId: string, page = 1, pageSize = 25) {
    return this.api.get<ActivityPage>(`/cases/${encodeURIComponent(caseId)}/activity`, {
      page,
      pageSize,
    });
  }
}

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly api = inject(ApiClient);
  summary() {
    return this.api.get<DashboardSummary>('/dashboard/summary');
  }
}

export interface TaskFilters {
  caseId?: string;
  assignee?: string;
  status?: string;
  overdue?: boolean;
  upcoming?: boolean;
  sort?: 'dueDate' | '-dueDate';
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class TasksApi {
  private readonly api = inject(ApiClient);
  private readonly session = inject(DemoSession);

  list(filters: TaskFilters) {
    return this.api.get<TaskPage>('/tasks', { ...filters });
  }
  forCase(caseId: string) {
    return this.api.get<TaskPage>(`/cases/${encodeURIComponent(caseId)}/tasks`, { pageSize: 100 });
  }
  create(input: TaskCreate) {
    return this.api.post<TaskWithMember>('/tasks', input).pipe(
      asAppError(),
      tap(() => this.session.dataChanged()),
    );
  }
  update(id: string, patch: TaskPatch) {
    return this.api.patch<TaskWithMember>(`/tasks/${encodeURIComponent(id)}`, patch).pipe(
      asAppError(),
      tap(() => this.session.dataChanged()),
    );
  }
}

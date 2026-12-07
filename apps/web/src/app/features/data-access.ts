/**
 * Feature data access: typed wrappers over the REST API. Components call these, never HttpClient.
 * Writes notify DemoSession.dataChanged() so the dashboard, queue and workspace refetch.
 */
import { inject, Injectable } from '@angular/core';
import type {
  ActivityPage,
  CaseDetail,
  CasePatch,
  CaseQueuePage,
  CaseSummary,
  CaseSort,
  DashboardSummary,
  MemberHome,
  Note,
  NoteCreate,
  NotePage,
  NotePatch,
  NoteType,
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
  /** Team id, or 'mine' for the signed-in user's team. */
  team?: string;
  overdue?: boolean;
  needsAttention?: boolean;
  sort?: CaseSort;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class CasesApi {
  private readonly api = inject(ApiClient);
  private readonly session = inject(DemoSession);

  list(filters: CaseQueueFilters) {
    return this.api.get<CaseQueuePage>('/cases', { ...filters });
  }
  get(caseId: string) {
    return this.api.get<CaseDetail>(`/cases/${encodeURIComponent(caseId)}`);
  }
  /** Supervisor assign or rebalance. Sends the version it read; a stale one comes back as a conflict. */
  assign(caseId: string, patch: CasePatch) {
    return this.api.patch<CaseDetail>(`/cases/${encodeURIComponent(caseId)}`, patch).pipe(
      asAppError(),
      tap(() => this.session.dataChanged()),
    );
  }
  /** AI summary of the case's submitted notes. Read-only: nothing on the case changes. */
  summarize(caseId: string) {
    return this.api
      .post<CaseSummary>(`/cases/${encodeURIComponent(caseId)}/summary`, {}, 45_000) // the model can take a while
      .pipe(asAppError());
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

/** The member view: a signed-in member's own case. The only endpoint a member may call. */
@Injectable({ providedIn: 'root' })
export class MemberApi {
  private readonly api = inject(ApiClient);
  home() {
    return this.api.get<MemberHome>('/member/home');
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

@Injectable({ providedIn: 'root' })
export class NotesApi {
  private readonly api = inject(ApiClient);
  private readonly session = inject(DemoSession);

  forCase(caseId: string, types: NoteType[] = []) {
    return this.api.get<NotePage>(`/cases/${encodeURIComponent(caseId)}/notes`, {
      pageSize: 100,
      ...(types.length ? { type: types.join(',') } : {}),
    });
  }
  create(input: NoteCreate) {
    return this.api.post<Note>('/notes', input).pipe(
      asAppError(),
      tap(() => this.session.dataChanged()),
    );
  }
  update(id: string, patch: NotePatch) {
    return this.api.patch<Note>(`/notes/${encodeURIComponent(id)}`, patch).pipe(
      asAppError(),
      tap(() => this.session.dataChanged()),
    );
  }
  amend(id: string, body: string) {
    return this.api.post<Note>(`/notes/${encodeURIComponent(id)}/amendments`, { body }).pipe(
      asAppError(),
      tap(() => this.session.dataChanged()),
    );
  }
}

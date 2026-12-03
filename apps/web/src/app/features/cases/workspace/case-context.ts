import { computed, inject, Injectable, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../../core/api';
import { DemoSession } from '../../../core/session';
import { CasesApi } from '../../data-access';

/**
 * State for one open case, shared by the workspace header and its section routes. Provided by
 * MemberWorkspace, so each open case gets its own instance and sections never refetch the header.
 */
@Injectable()
export class CaseContext {
  private readonly api = inject(CasesApi);
  private readonly session = inject(DemoSession);

  readonly caseId = signal<string>('');

  readonly state = toSignal(
    toObservable(computed(() => ({ id: this.caseId(), v: this.session.dataVersion() }))).pipe(
      switchMap(({ id }) => toLoad(this.api.get(id))),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );
  readonly detail = computed(() => {
    const s = this.state();
    // Never show the previous case's data under a new case id.
    return s.data && s.data.id === this.caseId() ? s.data : undefined;
  });

  /** Writes are allowed for the assigned case manager or the team's supervisor (the API enforces this too). */
  readonly canWrite = computed(() => {
    const me = this.session.user();
    const c = this.detail();
    if (!me || !c || c.status === 'closed') return false;
    if (me.role === 'supervisor') return c.team.id === me.teamId;
    return me.role === 'case_manager' && c.assignee?.id === me.id;
  });

  readonly writeBlockedReason = computed(() => {
    const me = this.session.user();
    const c = this.detail();
    if (!me || !c) return '';
    if (c.status === 'closed') return 'This case is closed.';
    if (me.role === 'administrator')
      return 'As director you can view every case, but case work is changed by the team.';
    const supervisor = this.session.person(this.session.teamById(c.team.id)?.supervisorId);
    if (me.role === 'supervisor' && c.team.id !== me.teamId) {
      return `This case belongs to the ${c.team.name} team. Only its supervisor, ${supervisor?.displayName ?? 'the team supervisor'}, or the assigned case manager can change it.`;
    }
    if (me.role === 'case_manager' && c.assignee?.id !== me.id) {
      return `Only ${c.assignee?.displayName ?? 'the assigned case manager'} or their supervisor, ${supervisor?.displayName ?? 'the team supervisor'}, can change work on this case.`;
    }
    return '';
  });

  refresh() {
    this.session.dataChanged();
  }
}

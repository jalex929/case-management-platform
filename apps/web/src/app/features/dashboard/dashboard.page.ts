import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import type { CaseDetail, CaseQueueRow, DashboardScope, WorkloadRow } from 'contracts/web';
import { EMPTY, switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../core/api';
import { DemoSession } from '../../core/session';
import { Flag } from '../../design-system/badges';
import { MetricCard } from '../../design-system/metric-card';
import { Person } from '../../design-system/person';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../design-system/states';
import { DatePipe, RelativeDuePipe, TimestampPipe } from '../../shared/dates';
import { CasesApi, DashboardApi } from '../data-access';
import { openAssignCaseDialog } from './assign-case-dialog';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MetricCard,
    Person,
    PageHeader,
    Skeleton,
    EmptyState,
    ErrorState,
    Flag,
    DatePipe,
    RelativeDuePipe,
    TimestampPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly api = inject(DashboardApi);
  private readonly cases = inject(CasesApi);
  private readonly dialog = inject(MatDialog);
  private readonly announcer = inject(LiveAnnouncer);
  protected readonly session = inject(DemoSession);
  private readonly unassignedHeading = viewChild<ElementRef<HTMLElement>>('unassignedHeading');

  // Refetch when the user switches or any data changes (e.g. a task was created).
  protected readonly state = toSignal(
    toObservable(computed(() => [this.session.userId(), this.session.dataVersion()])).pipe(
      switchMap(() => toLoad(this.api.summary())),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );
  protected readonly data = computed(() => this.state().data);
  protected readonly firstName = computed(
    () => this.session.user()?.displayName.split(' ')[0] ?? '',
  );

  /** Known from the role before the data arrives, so labels don't flicker. */
  protected readonly scope = computed<DashboardScope>(() => {
    const role = this.session.user()?.role;
    return role === 'administrator' ? 'organization' : role === 'supervisor' ? 'team' : 'mine';
  });

  protected readonly subtitle = computed(() => {
    const date = this.session.today();
    const team = this.session.myTeam()?.name;
    switch (this.scope()) {
      case 'organization':
        return {
          lead: `The ${this.session.organization()?.name ?? 'department'} on`,
          date,
          tail: '.',
        };
      case 'team':
        return { lead: `The ${team ?? 'team'} team on`, date, tail: '.' };
      default:
        return {
          lead: 'Your workload for',
          date,
          tail: this.firstName() ? `, ${this.firstName()}.` : '.',
        };
    }
  });

  /** The queue's "Assigned to" value for this scope. */
  protected readonly scopeAssignee = computed(() =>
    this.scope() === 'mine' ? 'me' : this.scope() === 'team' ? 'team' : 'all',
  );

  protected readonly teammates = computed(() => {
    const me = this.session.user();
    return this.session
      .users()
      .filter((u) => u.role === 'case_manager' && u.teamId === me?.teamId && u.id !== me?.id);
  });

  /** Workload rows grouped by team (one group for a supervisor). */
  protected readonly workloadGroups = computed(() => {
    const rows = this.data()?.workload ?? [];
    return this.session
      .teams()
      .map((team) => ({ team, rows: rows.filter((r) => r.teamId === team.id) }))
      .filter((g) => g.rows.length);
  });

  /** Supervisor only: their team's active cases waiting for a case manager. */
  protected readonly unassigned = toSignal(
    toObservable(
      computed(() => [
        this.session.user()?.role,
        this.session.userId(),
        this.session.dataVersion(),
      ]),
    ).pipe(
      switchMap(([role]) =>
        role === 'supervisor'
          ? toLoad(
              this.cases.list({
                assignee: 'unassigned',
                team: 'mine',
                status: 'open,in_progress,on_hold',
                sort: 'nextFollowUp',
                pageSize: 25,
              }),
            )
          : EMPTY,
      ),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );

  /** Active cases per case manager, so the assign dialog shows the same numbers as the table. */
  private readonly activeCounts = computed(() =>
    Object.fromEntries((this.data()?.workload ?? []).map((r) => [r.user.id, r.activeCases])),
  );

  protected assign(c: CaseQueueRow) {
    const teamId = this.session.myTeam()?.id;
    if (!teamId) return;
    openAssignCaseDialog(this.dialog, { teamId, case: c, activeCounts: this.activeCounts() })
      .afterClosed()
      .subscribe((updated) => {
        if (!updated) return;
        this.announce(updated);
        // The row (and the button that opened the dialog) leaves the list: keep focus nearby.
        setTimeout(() => this.unassignedHeading()?.nativeElement.focus());
      });
  }

  protected rebalance(r: WorkloadRow) {
    openAssignCaseDialog(this.dialog, {
      teamId: r.teamId,
      from: { id: r.user.id, displayName: r.user.displayName },
      activeCounts: this.activeCounts(),
    })
      .afterClosed()
      .subscribe((updated) => updated && this.announce(updated));
  }

  private announce(c: CaseDetail) {
    const name = `${c.member.preferredName ?? c.member.firstName} ${c.member.lastName}`;
    void this.announcer.announce(
      `${name}, ${c.id}, is now assigned to ${c.assignee?.displayName ?? 'nobody'}. Dashboard updated.`,
      'polite',
    );
  }

  protected load(r: WorkloadRow) {
    return Math.min(100, Math.round((r.activeCases / Math.max(1, r.caseloadTarget)) * 100));
  }

  protected retry() {
    this.session.dataChanged();
  }
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type { DashboardScope, WorkloadRow } from 'contracts/web';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../core/api';
import { DemoSession } from '../../core/session';
import { Flag } from '../../design-system/badges';
import { MetricCard } from '../../design-system/metric-card';
import { Person } from '../../design-system/person';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../design-system/states';
import { DatePipe, RelativeDuePipe, TimestampPipe } from '../../shared/dates';
import { DashboardApi } from '../data-access';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    RouterLink,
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
  protected readonly session = inject(DemoSession);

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

  protected load(r: WorkloadRow) {
    return Math.min(100, Math.round((r.activeCases / Math.max(1, r.caseloadTarget)) * 100));
  }

  protected retry() {
    this.session.dataChanged();
  }
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../core/api';
import { DemoSession } from '../../core/session';
import { Flag } from '../../design-system/badges';
import { MetricCard } from '../../design-system/metric-card';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../design-system/states';
import { DatePipe, RelativeDuePipe, TimestampPipe } from '../../shared/dates';
import { DashboardApi } from '../data-access';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    RouterLink,
    MetricCard,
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

  protected retry() {
    this.session.dataChanged();
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { ActivatedRoute, Router, type Params } from '@angular/router';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad, type AppError } from '../../core/api';
import { DemoSession } from '../../core/session';
import { EmptyState, ErrorState, PageHeader, Skeleton } from '../../design-system/states';
import { TasksApi, type TaskFilters } from '../data-access';
import { TaskList } from './task-list';

const VIEWS = {
  open: {
    label: 'Open',
    filters: { status: 'open,in_progress' },
    empty: 'You have no open tasks.',
  },
  overdue: {
    label: 'Overdue',
    filters: { overdue: true },
    empty: 'Nothing is overdue. Nice work.',
  },
  upcoming: {
    label: 'Next 7 days',
    filters: { upcoming: true },
    empty: 'Nothing is due in the next 7 days.',
  },
  completed: {
    label: 'Completed',
    filters: { status: 'completed', sort: '-dueDate' },
    empty: 'No completed tasks yet.',
  },
} as const satisfies Record<string, { label: string; filters: TaskFilters; empty: string }>;
type View = keyof typeof VIEWS;

/** My tasks across all cases, in four views. The view lives in the URL (?view=overdue). */
@Component({
  selector: 'app-tasks-page',
  imports: [
    MatButtonToggleModule,
    MatPaginatorModule,
    PageHeader,
    TaskList,
    EmptyState,
    ErrorState,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ds-page-header
      heading="My tasks"
      subtitle="Follow-ups assigned to you across all of your cases."
    />

    <mat-button-toggle-group
      [value]="view()"
      (change)="setView($event.value)"
      aria-label="Task view"
      class="views"
    >
      @for (v of viewKeys; track v) {
        <mat-button-toggle [value]="v">{{ views[v].label }}</mat-button-toggle>
      }
    </mat-button-toggle-group>

    <p role="status" class="count">{{ summary() }}</p>

    @if (actionError(); as err) {
      <p role="alert" class="action-error">{{ err.message }}</p>
    }

    @if (state().status === 'error' && !state().data) {
      <ds-error-state [message]="$any(state()).error.message" (retry)="session.dataChanged()" />
    } @else if (!state().data) {
      <ds-skeleton [lines]="8" />
    } @else if (state().data!.total === 0) {
      <ds-empty-state icon="check-circle" [title]="views[view()].empty" />
    } @else {
      <app-task-list
        [tasks]="state().data!.items"
        [canWrite]="canWrite()"
        [showMember]="true"
        (failed)="actionError.set($event)"
      />
      <mat-paginator
        [length]="state().data!.total"
        [pageIndex]="page() - 1"
        [pageSize]="25"
        [hidePageSize]="true"
        (page)="onPage($event)"
        aria-label="Task pages"
      />
    }
  `,
  styles: `
    .views {
      margin-bottom: var(--space-3);
    }
    .count {
      font-weight: 600;
      margin: 0 0 var(--space-3);
    }
    .action-error {
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-sm);
      background: var(--status-danger-bg);
      color: var(--status-danger-fg);
    }
  `,
})
export class TasksPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(TasksApi);
  protected readonly session = inject(DemoSession);
  protected readonly views = VIEWS;
  protected readonly viewKeys = Object.keys(VIEWS) as View[];
  protected readonly actionError = signal<AppError | null>(null);

  private readonly params = toSignal(this.route.queryParams, { initialValue: {} as Params });
  protected readonly view = computed<View>(() => {
    const v = this.params()['view'];
    return typeof v === 'string' && v in VIEWS ? (v as View) : 'open';
  });
  protected readonly page = computed(() => Number(this.params()['page'] ?? 1) || 1);

  /** Supervisors see the same list; only the assigned case manager or a supervisor can change a task (API-enforced). */
  protected readonly canWrite = computed(() => this.session.user()?.role !== 'administrator');

  protected readonly state = toSignal(
    toObservable(
      computed(() => ({
        view: this.view(),
        page: this.page(),
        v: this.session.dataVersion(),
        u: this.session.userId(),
      })),
    ).pipe(
      switchMap(({ view, page }) =>
        toLoad(this.api.list({ assignee: 'me', ...VIEWS[view].filters, page, pageSize: 25 })),
      ),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );

  protected readonly summary = computed(() => {
    const s = this.state();
    if (!s.data) return 'Loading tasks…';
    return `${s.data.total} ${VIEWS[this.view()].label.toLowerCase()} task${s.data.total === 1 ? '' : 's'}`;
  });

  protected setView(view: View) {
    this.actionError.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'open' ? null : view, page: null },
    });
  }

  protected onPage(e: PageEvent) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: e.pageIndex + 1 },
      queryParamsHandling: 'merge',
    });
  }
}

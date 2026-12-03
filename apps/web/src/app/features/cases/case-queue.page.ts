import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, type Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink, type Params } from '@angular/router';
import { LABELS, type CaseSort } from 'contracts/web';
import { debounce, distinctUntilChanged, Subject, switchMap, timer } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../core/api';
import { DemoSession } from '../../core/session';
import { Flag, PriorityIndicator, StatusBadge } from '../../design-system/badges';
import { EmptyState, ErrorState, PageHeader } from '../../design-system/states';
import { DatePipe, RelativeDuePipe, TimestampPipe } from '../../shared/dates';
import { CasesApi, type CaseQueueFilters } from '../data-access';

const SORT_TO_COLUMN: Record<string, { active: string; direction: 'asc' | 'desc' }> = {
  nextFollowUp: { active: 'nextFollowUp', direction: 'asc' },
  '-nextFollowUp': { active: 'nextFollowUp', direction: 'desc' },
  lastActivity: { active: 'lastActivity', direction: 'asc' },
  '-lastActivity': { active: 'lastActivity', direction: 'desc' },
  memberName: { active: 'memberName', direction: 'asc' },
  '-memberName': { active: 'memberName', direction: 'desc' },
};

/**
 * The case queue. The URL is the single source of truth for search, filters, sort and page, so a
 * view can be bookmarked, shared, refreshed, and restored with the Back button.
 */
@Component({
  selector: 'app-case-queue-page',
  imports: [
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatButtonModule,
    PageHeader,
    EmptyState,
    ErrorState,
    StatusBadge,
    PriorityIndicator,
    Flag,
    DatePipe,
    RelativeDuePipe,
    TimestampPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './case-queue.page.html',
  styleUrl: './case-queue.page.scss',
})
export class CaseQueuePage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(CasesApi);
  protected readonly session = inject(DemoSession);
  protected readonly labels = LABELS;
  protected readonly columns = [
    'member',
    'caseId',
    'assignee',
    'status',
    'priority',
    'lastActivity',
    'nextFollowUp',
    'openTasks',
  ];
  protected readonly statusOptions = Object.entries(LABELS.caseStatus);
  protected readonly priorityOptions = Object.entries(LABELS.priority);
  /** Case managers grouped by team, for the "Assigned to" menu. */
  protected readonly teamGroups = computed(() =>
    this.session.teams().map((team) => ({
      team,
      users: this.session
        .users()
        .filter(
          (u) =>
            u.role === 'case_manager' && u.teamId === team.id && u.id !== this.session.userId(),
        ),
    })),
  );

  /** Where each role starts: a case manager on their cases, a supervisor on their team, the director on everything. */
  protected readonly defaultAssignee = computed(() => {
    const role = this.session.user()?.role;
    return role === 'administrator' ? 'all' : role === 'supervisor' ? 'team' : 'me';
  });

  private readonly params = toSignal(this.route.queryParams, { initialValue: {} as Params });

  /** URL -> filters. No assignee in the URL means the role's default (see defaultAssignee). */
  protected readonly filters = computed<
    Required<Pick<CaseQueueFilters, 'page' | 'pageSize' | 'sort'>> & CaseQueueFilters
  >(() => {
    const p = this.params();
    const str = (k: string) => (typeof p[k] === 'string' && p[k] ? (p[k] as string) : undefined);
    return {
      q: str('q'),
      status: str('status'),
      priority: str('priority'),
      assignee: str('assignee') ?? this.defaultAssignee(),
      overdue: p['overdue'] === 'true' || undefined,
      needsAttention: p['needsAttention'] === 'true' || undefined,
      sort: (str('sort') as CaseSort) ?? 'nextFollowUp',
      page: Number(str('page') ?? 1) || 1,
      pageSize: Number(str('pageSize') ?? 25) || 25,
    };
  });

  protected readonly state = toSignal(
    toObservable(
      computed(() => ({
        f: this.filters(),
        v: this.session.dataVersion(),
        u: this.session.userId(),
      })),
    ).pipe(
      switchMap(({ f }) => toLoad(this.api.list({ ...f, ...assigneeToApi(f.assignee) }))),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );
  protected readonly data = computed(() => this.state().data);
  protected readonly sortState = computed(
    () => SORT_TO_COLUMN[this.filters().sort] ?? SORT_TO_COLUMN['nextFollowUp']!,
  );
  protected readonly statusList = computed(() => this.filters().status?.split(',') ?? []);
  protected readonly priorityList = computed(() => this.filters().priority?.split(',') ?? []);
  protected readonly hasFilters = computed(() => {
    const f = this.filters();
    return !!(
      f.q ||
      f.status ||
      f.priority ||
      f.overdue ||
      f.needsAttention ||
      f.assignee !== this.defaultAssignee()
    );
  });

  /** Announced politely after each result change. */
  protected readonly resultSummary = computed(() => {
    const s = this.state();
    if (s.status === 'loading') return s.data ? 'Updating results…' : 'Loading cases…';
    if (s.status === 'error') return '';
    const { total, page, pageSize } = s.data;
    if (total === 0) return 'No matching cases';
    const start = (page - 1) * pageSize + 1;
    return `Showing ${start}–${Math.min(total, page * pageSize)} of ${total} matching case${total === 1 ? '' : 's'}`;
  });

  /** Stable rows: a refetch updates cells in place instead of rebuilding rows (keeps focus). */
  protected readonly trackCase = (_: number, row: { caseId: string }) => row.caseId;

  /**
   * Typing searches after a 300ms pause; Enter searches now. Both go through one stream so Enter
   * replaces the pending typed search (otherwise it could fire after the user has opened a case).
   */
  private readonly search$ = new Subject<{ q: string; now: boolean }>();

  constructor() {
    this.search$
      .pipe(
        debounce((s) => timer(s.now ? 0 : 300)),
        distinctUntilChanged((a, b) => a.q.trim() === b.q.trim()),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(({ q }) => this.update({ q: q.trim() || null }));
  }

  protected onSearchInput(value: string, now = false) {
    this.search$.next({ q: value, now });
  }

  protected update(changes: Params, resetPage = true) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...changes, ...(resetPage ? { page: null } : {}) },
      queryParamsHandling: 'merge',
      replaceUrl: 'q' in changes, // typing shouldn't flood the history
    });
  }

  protected setMulti(key: 'status' | 'priority', values: string[]) {
    this.update({ [key]: values.length ? values.join(',') : null });
  }

  protected onSort(sort: Sort) {
    const value = sort.direction ? (sort.direction === 'desc' ? '-' : '') + sort.active : null;
    this.update({ sort: value });
  }

  protected onPage(e: PageEvent) {
    this.update(
      {
        page: e.pageIndex + 1 === 1 ? null : e.pageIndex + 1,
        pageSize: e.pageSize === 25 ? null : e.pageSize,
      },
      false,
    );
  }

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  /** The Reset button disappears once nothing is filtered, so focus moves to the search box. */
  protected reset() {
    void this.router
      .navigate([], { relativeTo: this.route, queryParams: {} })
      .then(() => this.searchInput()?.nativeElement.focus());
  }

  protected retry() {
    this.session.dataChanged();
  }
}

/**
 * The menu's values, as API filters: 'me', 'team' (my team), 'team:<id>', 'all', 'unassigned' or a
 * user id.
 */
function assigneeToApi(value: string | undefined): { assignee?: string; team?: string } {
  if (!value || value === 'all') return { assignee: undefined };
  if (value === 'team') return { assignee: undefined, team: 'mine' };
  if (value.startsWith('team:')) return { assignee: undefined, team: value.slice(5) };
  return { assignee: value };
}

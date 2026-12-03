import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad, type AppError } from '../../../core/api';
import { DemoSession } from '../../../core/session';
import { Icon } from '../../../design-system/icon';
import { EmptyState, ErrorState, Skeleton } from '../../../design-system/states';
import { TasksApi } from '../../data-access';
import { openTaskDialog } from '../../tasks/task-dialog';
import { TaskList } from '../../tasks/task-list';
import { CaseContext } from './case-context';

@Component({
  selector: 'app-case-tasks',
  imports: [MatButtonModule, TaskList, EmptyState, ErrorState, Skeleton, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      <h2>Tasks</h2>
      @if (ctx.canWrite()) {
        <button mat-stroked-button type="button" (click)="create()">
          <ds-icon name="plus" [size]="16" /> Add task
        </button>
      }
    </div>

    @if (actionError(); as err) {
      <div role="alert" class="action-error">
        <ds-icon name="alert" [size]="18" />
        <span>{{ err.message }}</span>
        <button mat-button type="button" (click)="dismissError()">Dismiss</button>
      </div>
    }

    @if (state().status === 'error' && !state().data) {
      <ds-error-state [message]="$any(state()).error.message" (retry)="ctx.refresh()" />
    } @else if (!state().data) {
      <ds-skeleton [lines]="6" />
    } @else {
      <section aria-labelledby="open-h">
        <h3 id="open-h" class="group">Open ({{ open().length }})</h3>
        @if (open().length) {
          <app-task-list [tasks]="open()" [canWrite]="ctx.canWrite()" (failed)="onFailed($event)" />
        } @else {
          <ds-empty-state
            icon="check-circle"
            title="No open tasks"
            detail="Schedule a follow-up so this case doesn't fall through the cracks."
          >
            @if (ctx.canWrite()) {
              <button mat-flat-button type="button" (click)="create()">Schedule a follow-up</button>
            }
          </ds-empty-state>
        }
      </section>
      @if (closed().length) {
        <section aria-labelledby="closed-h">
          <h3 id="closed-h" class="group">Completed and cancelled ({{ closed().length }})</h3>
          <app-task-list
            [tasks]="closed()"
            [canWrite]="ctx.canWrite()"
            (failed)="onFailed($event)"
          />
        </section>
      }
    }
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: var(--space-3);
    }
    .group {
      margin: var(--space-5) 0 var(--space-3);
      color: var(--color-text-secondary);
    }
    .action-error {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      margin-bottom: var(--space-3);
      border-radius: var(--radius-sm);
      background: var(--status-danger-bg);
      color: var(--status-danger-fg);
    }
  `,
})
export class CaseTasks {
  protected readonly ctx = inject(CaseContext);
  private readonly api = inject(TasksApi);
  private readonly session = inject(DemoSession);
  private readonly dialog = inject(MatDialog);
  private readonly announcer = inject(LiveAnnouncer);
  protected readonly actionError = signal<AppError | null>(null);

  protected readonly state = toSignal(
    toObservable(computed(() => ({ id: this.ctx.caseId(), v: this.session.dataVersion() }))).pipe(
      switchMap(({ id }) => toLoad(this.api.forCase(id))),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );
  protected readonly open = computed(() =>
    (this.state().data?.items ?? []).filter(
      (t) => t.status === 'open' || t.status === 'in_progress',
    ),
  );
  protected readonly closed = computed(() =>
    (this.state().data?.items ?? [])
      .filter((t) => t.status === 'completed' || t.status === 'cancelled')
      .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt)),
  );

  protected create() {
    const c = this.ctx.detail();
    if (!c) return;
    const name = `${c.member.preferredName ?? c.member.firstName} ${c.member.lastName}`;
    openTaskDialog(this.dialog, { caseId: c.id, memberName: name, teamId: c.team.id })
      .afterClosed()
      .subscribe((task) => {
        if (task)
          void this.announcer.announce(
            `Follow-up created: ${task.title}, due ${task.dueDate}.`,
            'polite',
          );
      });
  }

  protected onFailed(err: AppError) {
    this.actionError.set(err);
    if (err.kind === 'conflict') this.ctx.refresh(); // load the latest so the user can retry
  }

  protected dismissError() {
    this.actionError.set(null);
  }
}
